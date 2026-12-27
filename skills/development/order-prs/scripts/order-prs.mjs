import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { parseArgs } from 'node:util'

const report = { orders: [] }
const local = {
  PATH: process.env.PATH.split(delimiter).filter(isAbsolute).join(delimiter),
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1',
  GIT_TEMPLATE_DIR: '', GIT_TERMINAL_PROMPT: '0',
}
// Only the fetch needs authentication. Its refs must stay in the temporary repository.
const remote = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_NAMESPACE','GIT_QUARANTINE_PATH']) delete remote[key]

function run(cwd, args, env = local) {
  const { status, stdout, stderr, error } = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args],
    { cwd, env, encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024 })
  if (error) throw error
  if (args[0] === 'merge-tree' && (status === 0 || status === 1)) {
    const [tree, ...files] = stdout.split('\0').filter(Boolean)
    return status ? { files } : { tree }
  }
  if (status !== 0) throw Error(`git ${args[0]} failed: ${stderr.trim().slice(-1000)}`)
  return stdout.trim()
}

function inputs() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    method: { type: 'string' }, order: { type: 'string', multiple: true },
    stack: { type: 'string', multiple: true }, 'plan-stack': { type: 'boolean' },
  } })
  assert(positionals.length === 1, 'Supply the pins file')
  const source = readFileSync(positionals[0], 'utf8')
  const pins = JSON.parse(source)
  const selected = Object.keys(pins.heads)
  // JSON.parse keeps only the last duplicate. Count member separators outside strings in the two pin objects.
  const members = source.match(/"(?:[^"\\]|\\.)*"|:/g).filter(token => token === ':')
  assert(members.length === Object.keys(pins).length + selected.length, 'Duplicate or invalid pin keys')
  assert(selected.length >= 2 && selected.every(n => /^[1-9]\d*$/.test(n) && Number.isSafeInteger(Number(n))),
    'Select at least two distinct numeric PRs')
  const numbers = selected.map(Number)
  assert(['merge','squash'].includes(values.method), 'Choose the merge or squash method')
  const parse = list => list.split(',').map(Number)
  const orders = (values.order || []).map(parse)
  assert(orders.length && orders.every(o => o.length === numbers.length && numbers.every(n => o.includes(n))),
    'List every selected PR once in each --order')
  assert(!values['plan-stack'] || orders.length === 1, 'Plan a stack for one order')
  const below = new Map()
  for (const stack of (values.stack || []).map(parse)) {
    assert(stack.length > 1, 'List each stack from bottom to top')
    stack.forEach((pr, i) => {
      assert(numbers.includes(pr) && !below.has(pr), 'Use distinct selected PRs in stacks')
      below.set(pr, stack[i - 1])
    })
  }
  return { pins, numbers, orders, below, method: values.method, plan: values['plan-stack'] }
}

function compare(dir, { pins, numbers, orders, below, method, plan }) {
  const { repo, branch, target, heads } = pins
  const git = (...args) => run(dir, args)
  const url = run('.', ['remote', 'get-url', 'origin'])
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)
  assert(match && match[1].toLowerCase() === repo.toLowerCase() && !repo.split('/').some(s => ['.', '..'].includes(s)),
    'Use the checkout whose GitHub origin matches the pins')
  assert(typeof branch === 'string' && branch && !branch.includes(':'), 'Invalid target branch')
  git('init', '--bare', '--quiet')
  git('check-ref-format', 'refs/heads/' + branch)
  run(dir, ['fetch', '--quiet', '--no-tags', '--no-recurse-submodules', url, `refs/heads/${branch}:refs/heads/target`,
    ...numbers.map(n => `refs/pull/${n}/head:refs/heads/pr-${n}`)], remote)
  assert(git('rev-parse', 'refs/heads/target') === target, 'Target changed. Inspect again.')
  for (const n of numbers) assert(git('rev-parse', 'refs/heads/pr-' + n) === heads[n], `#${n} changed. Inspect again.`)

  const history = (...args) => git('rev-list', ...args).split('\n').filter(Boolean)
  const commits = Object.fromEntries(numbers.map(n => [n, history(heads[n], '^' + target)]))
  const revisions = new Map(numbers.map(n => [n, new Set(commits[n])]))
  const contains = (pr, other) => revisions.get(pr).has(heads[other])
  const dependencies = [], shared = []
  for (const pr of numbers) {
    assert(commits[pr].length, `#${pr} is already in ${branch}`)
    for (const needs of numbers) {
      if (pr === needs) continue
      if (contains(pr, needs) && heads[pr] !== heads[needs]) dependencies.push({ pr, needs })
      if (pr >= needs || contains(pr, needs) || contains(needs, pr)) continue
      const known = numbers.filter(n => contains(pr, n) && contains(needs, n))
      const both = commits[pr].filter(c => revisions.get(needs).has(c) && !known.some(n => revisions.get(n).has(c)))
      if (both.length) shared.push({ prs: [pr, needs], commits: both })
    }
  }
  Object.assign(report, { pins, method, commits, dependencies, shared })

  const merge = (tip, head, base) => git('merge-tree', '--write-tree', '--name-only', '--no-messages', '-z',
    ...(base ? ['--merge-base=' + base] : []), tip, head)
  const commit = (tree, ...parents) => git('-c', 'user.name=Order trial', '-c', 'user.email=order@example.invalid',
    'commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'Trial')

  function trial(order) {
    let tip = target
    const landed = []
    return order.map(pr => {
      const head = heads[pr]
      const step = { pr, after: [...landed] }
      if (method === 'merge' && landed.some(n => contains(n, pr))) return { ...step, status: 'empty' }
      // GitHub rebases the next member of a stack after a squash.
      const parent = below.get(pr)
      const base = method === 'squash' && landed.includes(parent) ? git('merge-base', heads[parent], head) : undefined
      const { tree, files } = merge(tip, head, base)
      if (files) return { ...step, status: 'conflict', files }
      landed.push(pr)
      if (method === 'squash' && tree === git('rev-parse', tip + '^{tree}')) return { ...step, status: 'empty' }
      tip = commit(tree, tip, ...(method === 'merge' ? [head] : []))
      return { ...step, status: 'clean' }
    })
  }

  function stacking(order) {
    // Replaying a newer branch may require updating the lowest branch first.
    const rebase = order.some((pr, i) => i && !contains(pr, order[i - 1]))
    let moved = rebase && order.some(pr => {
      const base = git('merge-base', target, heads[pr])
      return git('merge-base', heads[order[0]], base) !== base
    })
    const changes = []
    let tip = target
    for (const [i, pr] of order.entries()) {
      moved ||= i > 0 && !contains(pr, order[i - 1])
      if (!moved) { tip = heads[pr]; continue }
      const { tree, files } = merge(tip, heads[pr])
      if (files) return { possible: false, reason: `Rebasing #${pr} conflicts in ${files.join(', ')}` }
      if (tree === git('rev-parse', tip + '^{tree}')) return { possible: false, reason: `Rebasing #${pr} would leave it empty` }
      const lower = order.slice(0, i).map(n => '^' + heads[n])
      const patches = history('--reverse', '--topo-order', '--no-merges', '--parents', heads[pr], '^' + target, ...lower)
      // Clean tips can hide a conflict mid-replay or a fix made only in a merge commit.
      let replay = tip
      const commits = []
      for (const line of patches) {
        const [sha, parent] = line.split(' ')
        commits.push(sha)
        // A root commit adds its files to an empty tree.
        const patch = merge(replay, sha, parent || git('mktree'))
        if (patch.files) return { possible: false, reason: `Replaying #${pr} at ${sha} conflicts in ${patch.files.join(', ')}` }
        replay = commit(patch.tree, replay)
      }
      if (git('rev-parse', replay + '^{tree}') !== tree) {
        return { possible: false, reason: `Replaying #${pr} would produce a different tree. Check merge commits for edits.` }
      }
      changes.push({ pr, commits, tree })
      tip = commit(tree, tip, heads[pr])
    }
    return { possible: true, changes }
  }

  report.orders = orders.map(order => ({
    order, breaks: dependencies.filter(d => order.indexOf(d.needs) > order.indexOf(d.pr)),
    steps: trial(order), stacking: plan ? stacking(order) : undefined,
  }))
}

// Let the active Git command stop before removing its repository.
for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, () => {})
const dir = mkdtempSync(join(tmpdir(), 'order-prs-'))
try { compare(dir, inputs()) }
catch (error) { report.error = error.message; process.exitCode = 1 }
finally { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) }
console.log(JSON.stringify(report, null, 2))
