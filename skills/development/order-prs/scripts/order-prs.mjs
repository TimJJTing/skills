import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { contains, fetch, git, lines, mergeTrees, requireThat } from './commands.mjs'
import { origin, openPulls, readPull } from './github.mjs'
import { findStacks, list } from './stacks.mjs'
import { findDependencies } from './dependencies.mjs'

const report = { prs: [], stacks: [], dependencies: [], missing: [], statements: [], shared: [], warnings: [], orders: [] }
// Let the running Git command stop, then clean up in finally.
for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, () => {})

function selected() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    order: { type: 'string', multiple: true }, method: { type: 'string', default: 'merge' },
  } })
  const numbers = positionals.map(Number)
  requireThat(numbers.every((n, i) => Number.isSafeInteger(n) && n > 0 && String(n) === positionals[i]) &&
    new Set(numbers).size === numbers.length, 'Select distinct numeric PRs')
  requireThat(numbers.length > 1, 'Select at least two PRs')
  requireThat(['merge', 'squash'].includes(values.method), 'Choose the merge or squash method')
  const orders = (values.order || [numbers.join()]).map(order => order.split(',').map(Number))
  requireThat(orders.every(order => order.length === numbers.length && numbers.every(n => order.includes(n))),
    'List every selected PR once in each --order')
  return { numbers, orders, method: values.method }
}

function inspect(repo, numbers) {
  const problems = []
  const prs = []
  for (const number of numbers) {
    try {
      const pr = readPull(repo, number)
      if (pr.state === 'OPEN') prs.push(pr)
      else problems.push(`#${number} is not open`)
    } catch (error) { problems.push(`#${number} unavailable. ${error.message}`) }
  }
  report.stacks = findStacks(repo, prs, numbers, report)
  for (const pr of prs) pr.target = report.stacks.find(s => s.prs.includes(pr.number))?.target || pr.baseRefName
  for (const pr of prs) {
    if (pr.target !== prs[0].target) problems.push(`#${pr.number} has the target ${pr.target} instead of ${prs[0].target}`)
  }
  requireThat(!problems.length, problems.join('. '))
  return prs
}

const commit = (local, tree, ...parents) => git(local, '-c', 'user.name=Order trial', '-c', 'user.email=order@example.invalid',
  '-c', 'commit.gpgSign=false', 'commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'Trial')

function tryOrder(local, order, method, target, heads) {
  const steps = []
  const landed = []
  let tip = target
  for (const pr of order) {
    const head = heads[pr]
    if (contains(local, tip, head)) {
      steps.push({ pr, status: 'empty', after: [...landed] })
      continue
    }
    const stack = report.stacks.find(s => s.prs.includes(pr))
    const below = stack?.prs[stack.prs.indexOf(pr) - 1]
    // After a squash GitHub rebases the next PR of a stack, which leaves only its own changes.
    const base = method === 'squash' && landed.includes(below) ? git(local, 'merge-base', heads[below], head) : undefined
    const { tree, files } = mergeTrees(local, tip, head, base)
    if (files) {
      steps.push({ pr, status: 'conflict', files, after: [...landed] })
      continue
    }
    const empty = method === 'squash' && tree === git(local, 'rev-parse', tip + '^{tree}')
    steps.push({ pr, status: empty ? 'empty' : 'clean', after: [...landed] })
    landed.push(pr)
    if (empty) continue
    tip = commit(local, tree, tip, ...(method === 'merge' ? [head] : []))
  }
  return steps
}

// Plan the stack without changing anything. references/stacking.md applies these changes after approval.
function stacking(local, order, prs, target, branch) {
  const refuse = reason => ({ possible: false, reason })
  const forks = prs.filter(pr => pr.isCrossRepository).map(pr => pr.number)
  if (forks.length) return refuse(`GitHub cannot stack PRs from a fork: ${list(forks)}`)
  const unselected = report.stacks.flatMap(s => s.unselected)
  if (unselected.length) return refuse(`Select every PR of the existing stack first. Missing: ${list(unselected)}`)
  // Read GitHub's own list, because report.stacks leaves out landed PRs and gh stack link does not.
  const linked = [...new Map(prs.filter(pr => pr.stack).map(pr => [pr.stack.number, pr.stack])).values()]
  if (linked.length > 1) return refuse('GitHub cannot combine two linked stacks')
  if (linked.length) {
    const entries = linked[0].entries.nodes.toSorted((a, b) => a.position - b.position).map(e => e.pullRequest)
    const landed = entries.filter(e => e.state !== 'OPEN').map(e => e.number)
    if (landed.length) return refuse(`The linked stack has landed or closed PRs: ${list(landed)}. Finish it before you stack more PRs`)
    const members = entries.map(e => e.number)
    if (members.some((n, i) => n !== order[i])) return refuse(`New PRs can only go on top of the linked stack ${list(members)}`)
  }

  const sorted = order.map(n => prs.find(pr => pr.number === n))
  const has = (pr, commit) => contains(local, pr.headRefOid, commit)
  const rebase = sorted.some((pr, i) => i && !has(pr, sorted[i - 1].headRefOid))
  // Replayed commits may rely on target changes that the lowest branch does not have yet.
  let moved = rebase && prs.some(pr => !has(sorted[0], git(local, 'merge-base', target, pr.headRefOid)))
  const changes = []
  // Predict each rebuilt branch, so the replayed commits can be checked before they are pushed.
  let tip = target
  for (const [i, pr] of sorted.entries()) {
    const below = sorted[i - 1]
    const to = below?.headRefName || branch
    // A rebase gives a branch new commits, so everything above it needs one too.
    moved ||= Boolean(below) && !has(pr, below.headRefOid)
    const change = { pr: pr.number, branch: pr.headRefName, head: pr.headRefOid, from: pr.baseRefName, to, rebase: moved }
    if (moved) {
      const { tree, files } = mergeTrees(local, tip, pr.headRefOid)
      if (files) return refuse(`Rebasing #${pr.number} onto ${to} conflicts in ${files.join(', ')}`)
      const lower = sorted.slice(0, i).map(p => '^' + p.headRefOid)
      change.commits = lines(git(local, 'rev-list', '--reverse', '--topo-order', '--no-merges', pr.headRefOid, '^' + target, ...lower))
      change.tree = tree
      tip = commit(local, tree, tip, pr.headRefOid)
    } else tip = pr.headRefOid
    if (moved || pr.baseRefName !== to) changes.push(change)
  }
  return { possible: true, changes }
}

function main() {
  const { numbers, orders, method } = selected()
  const { repo, url } = origin()
  const local = mkdtempSync(join(tmpdir(), 'order-prs-'))
  try {
    const prs = inspect(repo, numbers)
    const branch = prs[0].target
    const heads = Object.fromEntries(prs.map(pr => [pr.number, pr.headRefOid]))
    git(local, 'init', '--bare', '--quiet')
    fetch(local, '--no-recurse-submodules', url, `+refs/heads/${branch}:refs/heads/target`,
      ...numbers.map(n => `+refs/pull/${n}/head:refs/heads/pr-${n}`))
    const target = git(local, 'rev-parse', 'refs/heads/target')
    const changed = numbers.filter(n => git(local, 'rev-parse', 'refs/heads/pr-' + n) !== heads[n])
    requireThat(!changed.length, `Run again. New commits arrived for ${list(changed)}`)
    const landed = numbers.filter(n => contains(local, target, heads[n]))
    requireThat(!landed.length, `Already in ${branch}: ${list(landed)}`)
    Object.assign(report, { method, pins: { repo, branch, target, heads } },
      findDependencies(local, repo, prs, openPulls(repo), report.stacks, target))
    report.prs = prs.map(pr => ({ number: pr.number, title: pr.title, draft: pr.isDraft, fork: pr.isCrossRepository,
      files: git(local, 'diff', '--name-only', '-z', `${target}...${pr.headRefOid}`).split('\0').filter(Boolean) }))
    report.orders = orders.map(order => ({ order,
      breaks: report.dependencies.filter(d => order.indexOf(d.needs) > order.indexOf(d.pr))
        .filter((d, i, all) => all.findIndex(a => a.pr === d.pr && a.needs === d.needs) === i)
        .map(({ pr, needs }) => ({ pr, needs })),
      steps: tryOrder(local, order, method, target, heads), stacking: stacking(local, order, prs, target, branch) }))
  } finally { rmSync(local, { recursive: true, force: true, maxRetries: 3 }) }
}

try { main() }
catch (error) { report.error = error.message }
console.log(JSON.stringify(report, null, 2))
if (report.error) process.exitCode = 1
