import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { parseArgs } from 'node:util'

// Let the current Git command close before removing its repository.
let activeGit
let cancelled = false
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => { cancelled = true; activeGit?.kill() })
}
const dir = mkdtempSync(join(tmpdir(), 'order-prs-'))
const local = {
  PATH: process.env.PATH.split(delimiter).filter(isAbsolute).join(delimiter),
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1', GIT_TEMPLATE_DIR: '',
  GIT_AUTHOR_NAME: 'Trial', GIT_COMMITTER_NAME: 'Trial',
  GIT_AUTHOR_EMAIL: 'trial@example.invalid', GIT_COMMITTER_EMAIL: 'trial@example.invalid',
}
// Only fetch needs authentication. Keep inherited Git paths out of the scratch repository.
const remote = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_NAMESPACE','GIT_QUARANTINE_PATH']) delete remote[key]

async function git(command, ...args) {
  const { error, stdout, stderr } = await new Promise(resolve => {
    activeGit = execFile('git', ['-c', 'core.hooksPath=/dev/null', command, ...args],
      { cwd: command === 'remote' ? '.' : dir, env: command === 'fetch' ? remote : local,
        encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024 },
      (error, stdout, stderr) => resolve({ error, stdout, stderr }))
    activeGit.stdin?.end()
  })
  if (cancelled) throw Error('Comparison cancelled')
  if (command === 'merge-tree' && (!error || error.code === 1)) {
    const [tree, ...files] = stdout.split('\0').filter(Boolean)
    return error ? { files } : { tree }
  }
  if (error) throw Error(stderr.trim().slice(-1000) || error.message)
  return stdout.trim()
}

function inputs() {
  const list = { type: 'string', multiple: true, default: [] }
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { order: list, stack: list } })
  const [method, repo, branch, target, ...pins] = positionals
  assert(['merge', 'squash'].includes(method), 'Choose merge or squash')
  const heads = new Map()
  for (const pin of pins) {
    const [, number, sha] = /^(\d+)=([a-f0-9]{40})$/.exec(pin) || []
    const n = Number(number)
    assert(Number.isSafeInteger(n) && n > 0 && String(n) === number && !heads.has(n), 'Supply distinct PR=SHA pairs')
    heads.set(n, sha)
  }
  const prs = [...heads.keys()]
  assert(prs.length >= 2, 'Select at least two PRs')
  const parse = value => value.split(',').map(Number)
  const orders = values.order.map(parse)
  assert(orders.length && orders.every(o => o.length === prs.length && prs.every(n => o.includes(n))),
    'List every selected PR once per order')
  const below = new Map()
  for (const stack of values.stack.map(parse)) {
    assert(stack.length > 1, 'List stack members from bottom to top')
    for (const [i, pr] of stack.entries()) {
      assert(heads.has(pr) && !below.has(pr), 'Use distinct selected PRs in stacks')
      below.set(pr, stack[i - 1])
    }
  }

  return { method, repo, branch, target, heads, prs, orders, below }
}

async function compare({ method, repo, branch, target, heads, prs, orders, below }) {
  const url = await git('remote', 'get-url', 'origin')
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)
  assert(match && match[1].toLowerCase() === repo.toLowerCase() && !repo.split('/').some(s => ['.', '..'].includes(s)),
    'Use the matching GitHub origin')
  await git('init', '--bare', '--quiet')
  assert(branch && !branch.includes(':'), 'Invalid branch')
  await git('check-ref-format', 'refs/heads/' + branch)
  await git('fetch', '--quiet', '--no-tags', '--no-recurse-submodules', url, 'refs/heads/' + branch + ':refs/heads/target',
    ...prs.map(n => 'refs/pull/' + n + '/head:refs/heads/pr-' + n))
  assert(await git('rev-parse', 'refs/heads/target') === target, 'Target changed. Inspect again.')
  for (const [pr, head] of heads) assert(await git('rev-parse', 'refs/heads/pr-' + pr) === head, '#' + pr + ' changed. Inspect again.')

  const dependencies = [], shared = []
  const history = new Map()
  for (const [pr, head] of heads) {
    const commits = new Set((await git('rev-list', head, '^' + target)).split('\n').filter(Boolean))
    assert(commits.size, '#' + pr + ' is already in ' + branch)
    for (const [other, sha] of heads) {
      if (sha !== head && commits.has(sha)) dependencies.push({ pr, needs: other })
    }
    for (const [other, prior] of history) {
      if (!commits.has(heads.get(other)) && !prior.has(head) && !commits.isDisjointFrom(prior)) shared.push([other, pr])
    }
    history.set(pr, commits)
  }

  const squash = method === 'squash'
  const results = []
  for (const order of orders) {
    let tip = target
    const landed = [], conflicts = [], empty = []
    for (const pr of order) {
      const head = heads.get(pr)
      const parent = below.get(pr)
      // GitHub rebases the next member of a stack after a squash.
      const base = squash && landed.includes(parent)
        ? ['--merge-base=' + await git('merge-base', heads.get(parent), head)] : []
      const { tree, files } = await git('merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', ...base, tip, head)
      if (files) conflicts.push({ pr, files })
      else if (squash ? tree === await git('rev-parse', tip + '^{tree}') : landed.some(n => history.get(n).has(head))) empty.push(pr)
      else {
        tip = await git('commit-tree', tree, '-p', tip, ...(squash ? [] : ['-p', head]), '-m', 'Trial')
        landed.push(pr)
      }
    }
    results.push({ order, conflicts, empty })
  }
  return { dependencies, shared, orders: results }
}

try { console.log(JSON.stringify(await compare(inputs()))) }
catch (error) { console.log(JSON.stringify({ error: error.message, orders: [] })); process.exitCode = 1 }
finally { rmSync(dir, { recursive: true, force: true }) }
