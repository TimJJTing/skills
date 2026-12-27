import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { installation, project, read, save } from '../merge-prs/fixture.mjs'

const { skill, script, install, remove } = installation('order-prs')

before(() => {
  install()
  // merge-prs calls this skill, so agents must be able to start it.
  assert.doesNotMatch(read(join(skill, 'SKILL.md')), /disable-model-invocation/)
  assert.equal(existsSync(join(skill, 'agents/openai.yaml')), false)
})
after(remove)

function fixture(t, ...setup) {
  const f = project(t, ...setup)
  const marker = join(f.dir, 'called-gh')
  writeFileSync(join(f.dir, 'gh'), '#!/bin/sh\ntouch "$FIXTURE/called-gh"\nexit 1\n')
  const path = join(f.dir, 'pins.json')
  const pins = numbers => ({ repo: 'acme/demo', branch: 'main', target: f.git('rev-parse', 'main'),
    heads: Object.fromEntries(numbers.map(n => [n, f.git('rev-parse', 'topic-' + n)])) })
  const compare = (input, ...args) => {
    const refs = f.git('for-each-ref')
    save(path, input)
    const report = f.invoke(script, [path, ...args])
    assert.equal(f.git('for-each-ref'), refs)
    assert.equal(existsSync(marker), false, 'GitHub reads belong to the agent')
    return report
  }
  const run = (numbers, ...args) => compare(pins(numbers), '--method', 'merge', '--order', numbers.join(), ...args)
  const squash = (numbers, ...args) => compare(pins(numbers), '--method', 'squash', '--order', numbers.join(), ...args)
  // Replace the head of a PR with a commit that has the given parents and contents.
  const rewrite = (number, tree, ...parents) => {
    const head = f.git('commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'PR ' + number)
    f.git('update-ref', 'refs/pull/' + number + '/head', head)
    f.git('update-ref', 'refs/heads/topic-' + number, head)
    return head
  }
  return { ...f, pins, compare, run, squash, rewrite }
}

const outcomes = order => order.steps.map(s => [s.pr, s.status])

test('compares pinned revisions without gh or a stack plan', t => {
  const f = fixture(t)
  const pins = f.pins([41,42])
  const report = f.compare(pins, '--method', 'merge', '--order', '42,41')
  assert.equal(report.error, undefined)
  assert.deepEqual(report.pins, pins)
  assert.deepEqual(report.orders[0].steps.map(s => s.pr), [42,41])
  assert.equal(report.orders[0].stacking, undefined)
})

test('refuses changed target and PR revisions before comparing orders', t => {
  const f = fixture(t)
  const pins = f.pins([41,42])
  const compare = input => f.compare(input, '--method', 'merge', '--order', '41,42')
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
  const report = f.run([41,42,43], '--order', '41,43,42')
  assert.equal(report.error, undefined)
  assert.deepEqual(report.orders.map(o => o.order), [[41,42,43], [41,43,42]])
  assert.deepEqual(outcomes(report.orders[0]), [[41,'clean'], [42,'conflict'], [43,'clean']])
  assert.deepEqual(report.orders[0].steps[1].files, ['api'])
  assert.deepEqual(report.orders[0].steps[1].after, [41])
  assert.deepEqual(outcomes(report.orders[1]), [[41,'clean'], [43,'clean'], [42,'clean']])
  assert.deepEqual(report.pins, f.pins([41,42,43]))
})

test('lists the conflicts of every order tried when none is clean, and preserves the supplied order', t => {
  const f = fixture(t, { 41: { base: 'one' }, 42: { base: 'two' }, 43: { ui: 'three' } })
  assert.deepEqual(f.run([42,43,41]).orders.map(o => o.order), [[42,43,41]])
  const report = f.run([41,42,43], '--order', '42,41,43')
  assert.deepEqual(report.orders.map(outcomes), [
    [[41,'clean'], [42,'conflict'], [43,'clean']], [[42,'clean'], [41,'conflict'], [43,'clean']]])
  for (const { steps } of report.orders) assert.deepEqual(steps[1].files, ['base'])
})

test('uses the merge method, because squashing drops the shared history that keeps a merge clean', t => {
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' } }, { api: 'one\n' })
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41')
  assert.deepEqual(outcomes(f.run([41,42]).orders[0]), [[41,'clean'], [42,'clean']])
  assert.deepEqual(outcomes(f.squash([41,42]).orders[0]), [[41,'clean'], [42,'conflict']])
  // GitHub rebases the next PR of a stack, so only its own changes count.
  assert.deepEqual(outcomes(f.squash([41,42], '--stack', '41,42').orders[0]), [[41,'clean'], [42,'clean']])
  assert.match(f.compare(f.pins([41,42]), '--method', 'rebase', '--order', '41,42').error, /merge or squash/)
})

test('finds contained commits, flags orders that break them and exposes commits to match against unselected PRs', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 45: { e: 'e' } })
  f.rewrite(42, f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42'), 'topic-41', 'topic-42')
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41', 'topic-45')
  const report = f.run([42,41], '--order', '41,42')
  assert.deepEqual(report.dependencies, [{ pr: 42, needs: 41 }])
  assert.ok(report.commits[42].includes(f.git('rev-parse', 'topic-45')))
  assert.deepEqual(report.orders[0].breaks, [{ pr: 42, needs: 41 }])
  assert.deepEqual(outcomes(report.orders[0]), [[42,'clean'], [41,'empty']])
  assert.deepEqual(report.orders[1].breaks, [])
})

test('plans only the branches that need rebuilding for the chosen stack', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  f.rewrite(42, f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42'), 'topic-41')
  const plan = order => f.run(order, '--plan-stack').orders[0].stacking
  assert.deepEqual(plan([41,42,43]).changes, [
    { pr: 43, commits: [f.git('rev-parse', 'topic-43')], tree: f.git('merge-tree', '--write-tree', 'topic-42', 'topic-43') }])
  assert.deepEqual(plan([43,41,42]).changes.map(c => c.pr), [41,42])
})

test('leaves the order usable when rebasing would empty a branch', t => {
  const f = fixture(t, { 41: { api: 'same' }, 42: { api: 'same' } })
  const order = f.run([41,42], '--plan-stack').orders[0]
  assert.equal(order.steps[0].status, 'clean')
  assert.equal(order.stacking.possible, false)
  assert.match(order.stacking.reason, /#42.*empty/i)
})

test('the listed commits rebuild each branch on the one below, even from different starting points', t => {
  const f = fixture(t, { 41: { a: 'a', d: 'd' }, 42: { b: 'b' }, 43: { c: 'c' }, 44: { d: 'd' } })
  // The newer target already has the first patch of #41 (d), but #41 still adds a.
  // #42 starts on that target. #43 merged the target after its own commit.
  const commit = (tree, ...parents) => f.git('commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'work')
  const file = name => f.git('rev-parse', 'topic-' + name + '^{tree}')
  const main = f.git('commit-tree', file(44), '-p', 'main', '-m', 'newer target')
  f.rewrite(42, f.git('merge-tree', '--write-tree', main, 'topic-42'), main)
  f.rewrite(43, f.git('merge-tree', '--write-tree', main, 'topic-43'), 'topic-43', main)
  f.rewrite(41, file(41), commit(file(44), 'main'))
  f.git('update-ref', 'refs/heads/main', main)
  const report = f.run([41,42,43], '--plan-stack')
  const { changes, possible, reason } = report.orders[0].stacking
  assert.equal(possible, true, reason)
  assert.deepEqual(changes.map(c => c.pr), [41,42,43])
  // The maintainer approves these commits, so commits from the target must not appear.
  assert.deepEqual(changes.map(c => c.commits.length), [2,1,1])
  assert.deepEqual(changes[1].commits, [report.pins.heads[42]])
  // Follow references/stacking.md in a separate clone.
  const clone = join(f.dir, 'stack')
  f.git('clone', '-q', '.', clone)
  const git = (...args) => f.git('-C', clone, '-c', 'user.name=F', '-c', 'user.email=f@example.com', ...args)
  let below = report.pins.target
  for (const { pr, commits, tree } of changes) {
    const branch = 'topic-' + pr
    git('switch', '-q', '-C', branch, below)
    git('cherry-pick', '--allow-empty', '--empty=drop', ...commits)
    git('merge-base', '--is-ancestor', below, 'HEAD')
    assert.equal(git('rev-parse', 'HEAD^{tree}'), tree)
    below = branch
  }
  assert.equal(git('ls-tree', '--name-only', 'HEAD'), 'a\nb\nbase\nc\nd')
  assert.equal(git('rev-list', '--count', report.pins.target + '..HEAD'), '3')
  assert.equal(git('rev-list', '--count', '--merges', 'HEAD'), '0')
})

test('plans a replay when a merged history includes a root commit', t => {
  const f = fixture(t)
  const tree = f.git('rev-parse', 'topic-42^{tree}')
  const root = f.git('commit-tree', tree, '-m', 'import')
  f.rewrite(42, tree, 'main', root)
  const report = f.run([41,42], '--plan-stack')
  assert.equal(report.error, undefined)
  const order = report.orders[0]
  assert.deepEqual(outcomes(order), [[41,'clean'], [42,'clean']])
  assert.deepEqual(order.stacking.changes, [
    { pr: 42, commits: [root], tree: f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42') }])
})

test('rejects a conflicting replay even when the branch tips merge cleanly', t => {
  const f = fixture(t, { 41: { base: 'left' }, 42: { feature: 'done' }, 43: { base: 'right' } })
  // #42 changes base, then restores it. The first commit conflicts with #41.
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-43')
  const order = f.run([41,42], '--plan-stack').orders[0]
  assert.deepEqual(outcomes(order), [[41,'clean'], [42,'clean']])
  assert.equal(order.stacking.possible, false)
  assert.match(order.stacking.reason, /#42.*conflicts.*base/)
})

test('refuses a rebase that conflicts or loses edits that only a merge commit holds', t => {
  const f = fixture(t, { 41: { base: 'one' }, 42: { base: 'two' }, 43: { c: 'c' }, 44: { fix: 'only in the merge' } })
  const conflict = f.run([41,42,43], '--plan-stack').orders[0].stacking
  assert.equal(conflict.possible, false)
  assert.match(conflict.reason, /#42.*conflicts.*base/)
  // The merge commit of #43 adds a file that none of its other commits has.
  const main = f.git('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'newer target')
  f.rewrite(43, f.git('merge-tree', '--write-tree', 'topic-43', 'topic-44'), 'topic-43', main)
  f.git('update-ref', 'refs/heads/main', main)
  const order = f.run([41,43], '--plan-stack').orders[0]
  assert.deepEqual(outcomes(order), [[41,'clean'], [43,'clean']])
  assert.equal(order.stacking.possible, false)
  assert.match(order.stacking.reason, /#43.*tree/i)
})

test('squash trials and shared commits account for a PR that moved on after another built on it', t => {
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' }, 43: { api: 'four\n' } }, { api: 'one\n' })
  const first = f.git('rev-parse', 'topic-41')
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), first)
  f.rewrite(41, f.git('rev-parse', 'topic-43^{tree}'), first)
  const report = f.run([42,41])
  assert.deepEqual(report.shared, [{ prs: [41,42], commits: [first] }])
  assert.deepEqual(outcomes(f.squash([41,42], '--stack', '41,42').orders[0]), [[41,'clean'], [42,'conflict']])
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41')
  assert.deepEqual(f.run([41,42]).shared, [])
})

test('rejects repeated PR keys before parsing can silently replace a head', t => {
  const f = fixture(t)
  const path = join(f.dir, 'pins.json')
  const pins = JSON.stringify(f.pins([41,42]))
  writeFileSync(path, pins.replace('"heads":{', '"heads":{"41":"' + f.base + '",'))
  const result = f.invoke(script, [path, '--method', 'merge', '--order', '41,42'])
  assert.match(result.error, /duplicate|distinct/i)
  assert.deepEqual(result.orders, [])
})

test('rejects invalid selections, incomplete orders and ambiguous stack plans', t => {
  const f = fixture(t)
  assert.match(f.run([41]).error, /at least two/)
  const duplicate = f.pins([41])
  duplicate.heads['041'] = duplicate.heads[41]
  assert.match(f.compare(duplicate, '--method', 'merge', '--order', '41,41').error, /distinct/)
  for (const order of ['41', '41,41', '41,42,43', '41,43']) {
    const report = f.run([41,42], '--order', order)
    assert.match(report.error, /every selected PR once/)
    assert.deepEqual(report.orders, [])
  }
  assert.match(f.run([41,42], '--stack', '41,43').error, /stack/i)
  assert.match(f.run([41,42], '--plan-stack', '--order', '42,41').error, /one order/)
  f.git('update-ref', 'refs/heads/main', 'topic-41')
  assert.match(f.run([41,42]).error, /#41.*already/i)
})

test('never uses an inherited Git directory', t => {
  const f = fixture(t)
  f.env.GIT_DIR = join(f.dir, 'elsewhere.git')
  assert.equal(f.run([41,42]).error, undefined)
  assert.equal(existsSync(f.env.GIT_DIR), false)
})
