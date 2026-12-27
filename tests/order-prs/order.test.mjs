import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { installation, read } from '../merge-prs/fixture.mjs'

const { skill, install, remove } = installation('order-prs')
const script = join(skill, 'scripts/order-prs.mjs')

before(() => {
  install()
  // merge-prs calls this skill, so agents must be able to start it.
  assert.doesNotMatch(read(join(skill, 'SKILL.md')), /disable-model-invocation/)
  assert.equal(existsSync(join(skill, 'agents/openai.yaml')), false)
})
after(remove)

function project(t, changes = { 41: { api: 'v1' }, 42: { caller: 'v1' } }, initial = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'batch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const cwd = join(dir, 'project')
  mkdirSync(cwd)
  const env = { HOME: dir, PATH: dir + ':' + process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', FIXTURE: dir, TMPDIR: dir }
  const gitEnv = { ...env }
  const git = (...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Fixture')
  git('config', 'user.email', 'test@example.com')
  git('config', '--global', 'url.' + cwd + '.insteadOf', 'https://github.com/acme/demo.git')
  git('remote', 'add', 'origin', 'https://github.com/acme/demo.git')
  writeFileSync(join(cwd, 'base'), 'initial')
  for (const [file, content] of Object.entries(initial)) writeFileSync(join(cwd, file), content)
  git('add', '.')
  git('commit', '-qm', 'base')
  const base = git('rev-parse', 'HEAD')
  for (const [number, files] of Object.entries(changes)) {
    git('switch', '-qC', 'topic-' + number, base)
    for (const [file, content] of Object.entries(files)) writeFileSync(join(cwd, file), content)
    git('add', '.')
    git('commit', '-qm', 'PR ' + number)
    const headRefOid = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/pull/' + number + '/head', headRefOid)
  }
  git('switch', '-qc', 'local', base)
  writeFileSync(join(cwd, 'base'), 'staged')
  git('add', 'base')
  writeFileSync(join(cwd, 'base'), 'dirty')
  writeFileSync(join(cwd, 'mine'), 'untracked')
  const status = () => [git('status', '--porcelain'), git('worktree', 'list'), git('show', ':base'), read(join(cwd, 'base'))]
  const original = status()
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\ntouch "$FIXTURE/called-gh"\nexit 1\n', { mode: 0o755 })
  const pins = numbers => ({ repo: 'acme/demo', branch: 'main', target: git('rev-parse', 'main'),
    heads: Object.fromEntries(numbers.map(n => [n, git('rev-parse', 'refs/pull/' + n + '/head')])) })
  const invoke = (script, args) => {
    const result = spawnSync(process.execPath, [script, ...args.map(String)], { cwd, env, encoding: 'utf8', timeout: 60000 })
    assert.equal(existsSync(join(dir, 'called-gh')), false, 'The agent owns GitHub requests')
    assert.deepEqual(readdirSync(dir).filter(name => name.startsWith('order-prs-')), [])
    assert.ok(result.stdout, String(result.error || result.stderr))
    const report = JSON.parse(result.stdout)
    assert.deepEqual(status(), original)
    return report
  }
  return { dir, invoke, git, pins, base, env }
}

function fixture(t, ...setup) {
  const f = project(t, ...setup)
  const compare = ({ repo, branch, target, heads }, method, ...args) => {
    const refs = f.git('for-each-ref')
    const pins = Object.entries(heads).map(([pr, head]) => pr + '=' + head)
    const report = f.invoke(script, [method, repo, branch, target, ...pins, ...args])
    assert.equal(f.git('for-each-ref'), refs)
    return report
  }
  const trial = (method, numbers, ...args) => compare(f.pins(numbers), method, '--order', numbers.join(), ...args)
  // Replace the head of a PR with a commit that has the given parents and contents.
  const rewrite = (number, tree, ...parents) => {
    const head = f.git('commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'PR ' + number)
    f.git('update-ref', 'refs/pull/' + number + '/head', head)
    f.git('update-ref', 'refs/heads/topic-' + number, head)
    return head
  }
  return { ...f, compare, trial, rewrite }
}

test('compares pinned revisions without a plan file or a dump of commit IDs', t => {
  const f = fixture(t)
  const { repo, branch, target, heads } = f.pins([41,42])
  const report = f.invoke(script, ['merge', repo, branch, target, '41=' + heads[41], '42=' + heads[42],
    '--order', '42,41', '--order', '41,42'])
  assert.equal(report.error, undefined)
  assert.deepEqual(report.orders.map(o => o.order), [[42,41],[41,42]])
  assert.doesNotMatch(JSON.stringify(report), /[0-9a-f]{40}/)
})

test('refuses changed target and PR revisions before comparing orders', t => {
  const f = fixture(t)
  const pins = f.pins([41,42])
  const compare = input => f.compare(input, 'merge', '--order', '41,42')
  for (const [input, reason] of [
    [{ ...pins, target: pins.heads[42] }, /target.*changed/i],
    [{ ...pins, heads: { ...pins.heads, 42: f.base } }, /#42.*changed/i],
    [{ ...pins, repo: 'acme/other' }, /origin/i],
    [{ ...pins, branch: 'main:refs/heads/extra' }, /branch/i],
  ]) {
    const report = compare(input)
    assert.match(report.error, reason)
    assert.deepEqual(report.orders, [])
  }
})

test('compares candidate orders and names the conflicting files where only one order works', t => {
  // #42 and #43 both turn "one" into "three", but #43 starts from the "two" that #41 adds.
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' }, 43: { api: 'three\n' } }, { api: 'one\n' })
  f.rewrite(43, f.git('rev-parse', 'topic-43^{tree}'), 'topic-41')
  const report = f.trial('merge', [41,42,43], '--order', '41,43,42')
  assert.equal(report.error, undefined)
  assert.deepEqual(report.orders.map(o => o.order), [[41,42,43], [41,43,42]])
  assert.deepEqual(report.orders[0].conflicts, [{ pr: 42, files: ['api'] }])
  assert.deepEqual(report.orders[1].conflicts, [])
})

test('keeps exact conflict paths in both orders and continues independent trials', t => {
  const f = fixture(t, { 41: { ' leading.txt': 'one' }, 42: { ' leading.txt': 'two' }, 43: { ui: 'three' }, 44: { ui: 'four' } })
  const report = f.trial('merge', [41,42,43,44], '--order', '42,41,43,44')
  assert.deepEqual(report.orders.map(o => o.conflicts), [
    [{ pr: 42, files: [' leading.txt'] }, { pr: 44, files: ['ui'] }],
    [{ pr: 41, files: [' leading.txt'] }, { pr: 44, files: ['ui'] }]])
})

test('uses the merge method, because squashing drops the shared history that keeps a merge clean', t => {
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' } }, { api: 'one\n' })
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41')
  assert.deepEqual(f.trial('merge', [41,42]).orders[0].conflicts, [])
  assert.deepEqual(f.trial('squash', [41,42]).orders[0].conflicts, [{ pr: 42, files: ['api'] }])
  // GitHub rebases the next PR of a stack, so only its own changes count.
  assert.deepEqual(f.trial('squash', [41,42], '--stack', '41,42').orders[0].conflicts, [])
  assert.match(f.compare(f.pins([41,42]), 'rebase', '--order', '41,42').error, /merge or squash/)
})

test('reports contained heads and steps made empty by an earlier PR', t => {
  const f = fixture(t)
  f.rewrite(42, f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42'), 'topic-41')
  const report = f.trial('merge', [42,41], '--order', '41,42')
  assert.deepEqual(report.dependencies, [{ pr: 42, needs: 41 }])
  assert.deepEqual(report.orders.map(o => o.empty), [[41], []])
})

test('two PRs at the same head leave an empty step without a dependency cycle', t => {
  const f = fixture(t)
  f.git('update-ref', 'refs/pull/42/head', 'topic-41')
  const report = f.trial('merge', [41,42])
  assert.deepEqual(report.dependencies, [])
  assert.deepEqual(report.orders[0].empty, [42])
})

test('identifies an empty squash for independent PRs making the same change', t => {
  const f = fixture(t, { 41: { api: 'same' }, 42: { api: 'same' } })
  assert.deepEqual(f.trial('squash', [41,42]).orders[0].empty, [42])
})

test('squash trials and shared commits account for a PR that moved on after another built on it', t => {
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' }, 43: { api: 'four\n' } }, { api: 'one\n' })
  const first = f.git('rev-parse', 'topic-41')
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), first)
  f.rewrite(41, f.git('rev-parse', 'topic-43^{tree}'), first)
  const report = f.trial('merge', [42,41])
  assert.deepEqual(report.shared, [[41,42]])
  assert.deepEqual(f.trial('squash', [41,42], '--stack', '41,42').orders[0].conflicts, [{ pr: 42, files: ['api'] }])
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41')
  assert.deepEqual(f.trial('merge', [41,42]).shared, [])
})

test('rejects repeated PR numbers before comparing', t => {
  const f = fixture(t)
  const { repo, branch, target, heads } = f.pins([41,42])
  const result = f.invoke(script, ['merge', repo, branch, target, '41=' + heads[41], '41=' + heads[42], '--order', '41,42'])
  assert.match(result.error, /distinct/i)
  assert.deepEqual(result.orders, [])
})

test('rejects invalid selections, incomplete orders and ambiguous stack plans', t => {
  const f = fixture(t)
  assert.match(f.trial('merge', [41]).error, /at least two/)
  const duplicate = f.pins([41])
  duplicate.heads['041'] = duplicate.heads[41]
  assert.match(f.compare(duplicate, 'merge', '--order', '41,41').error, /distinct/)
  for (const order of ['41', '41,41', '41,42,43', '41,43']) {
    const report = f.trial('merge', [41,42], '--order', order)
    assert.match(report.error, /every selected PR once/)
    assert.deepEqual(report.orders, [])
  }
  assert.match(f.trial('merge', [41,42], '--stack', '41,43').error, /stack/i)
  f.git('update-ref', 'refs/heads/main', 'topic-41')
  assert.match(f.trial('merge', [41,42]).error, /#41.*already/i)
})

test('cancelling after fetch removes the temporary repository', t => {
  const f = fixture(t)
  // The fixture prepends its directory to PATH. Forward to Git, then interrupt the helper.
  writeFileSync(join(f.dir, 'git'), `#!/bin/sh
PATH=\${PATH#*:} git "$@" || exit $?
if test -f FETCH_HEAD; then
  kill -TERM "$PPID"
  exec sleep 1
fi
`, { mode: 0o755 })
  const report = f.trial('merge', [41,42])
  assert.match(report.error, /abort|cancel/i)
  assert.deepEqual(report.orders, [])
})

test('never uses an inherited Git directory', t => {
  const f = fixture(t)
  f.env.GIT_DIR = join(f.dir, 'elsewhere.git')
  assert.equal(f.trial('merge', [41,42]).error, undefined)
  assert.equal(existsSync(f.env.GIT_DIR), false)
})
