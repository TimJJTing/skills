import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { installation, project, read } from '../merge-prs/fixture.mjs'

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
  const refs = () => f.git('for-each-ref')
  const run = (numbers, ...args) => {
    const [before, github] = [refs(), f.github()]
    const report = f.invoke(script, [...numbers, ...args])
    assert.equal(refs(), before)
    assert.deepEqual(f.github(), github)
    return report
  }
  // Replace the head of a PR with a commit that has the given parents and contents.
  const rewrite = (number, tree, ...parents) => {
    const head = f.git('commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'PR ' + number)
    f.git('update-ref', 'refs/pull/' + number + '/head', head)
    f.git('update-ref', 'refs/heads/topic-' + number, head)
    f.change(s => { s.prs[number].headRefOid = head })
    return head
  }
  return { ...f, run, rewrite }
}

const outcomes = order => order.steps.map(s => [s.pr, s.status])
const needs = (report, source) => report.dependencies.filter(d => d.source === source).map(d => [d.pr, d.needs])

test('compares candidate orders and names the conflicting files where only one order works', t => {
  // #42 and #43 both turn "one" into "three", but #43 starts from the "two" that #41 adds.
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' }, 43: { api: 'three\n' } }, { api: 'one\n' })
  f.rewrite(43, f.git('rev-parse', 'topic-43^{tree}'), 'topic-41')
  const report = f.run([41,42,43], '--order', '41,42,43', '--order', '41,43,42')
  assert.equal(report.error, undefined)
  assert.deepEqual(report.orders.map(o => o.order), [[41,42,43], [41,43,42]])
  assert.deepEqual(outcomes(report.orders[0]), [[41,'clean'], [42,'conflict'], [43,'clean']])
  assert.deepEqual(report.orders[0].steps[1].files, ['api'])
  assert.deepEqual(report.orders[0].steps[1].after, [41])
  assert.deepEqual(outcomes(report.orders[1]), [[41,'clean'], [43,'clean'], [42,'clean']])
  assert.deepEqual(report.pins, { repo: 'acme/demo', branch: 'main', target: f.base,
    heads: Object.fromEntries([41,42,43].map(n => [n, f.github().prs[n].headRefOid])) })
  assert.deepEqual(report.prs.map(p => [p.number, p.files]), [[41,['api']], [42,['api']], [43,['api']]])
})

test('lists the conflicts of every order tried when none is clean, and tries the typed order by default', t => {
  const f = fixture(t, { 41: { base: 'one' }, 42: { base: 'two' }, 43: { ui: 'three' } })
  assert.deepEqual(f.run([42,43,41]).orders.map(o => o.order), [[42,43,41]])
  const report = f.run([41,42,43], '--order', '41,42,43', '--order', '42,41,43')
  assert.deepEqual(report.orders.map(outcomes), [
    [[41,'clean'], [42,'conflict'], [43,'clean']], [[42,'clean'], [41,'conflict'], [43,'clean']]])
  for (const { steps } of report.orders) assert.deepEqual(steps[1].files, ['base'])
})

test('uses the merge method, because squashing drops the shared history that keeps a merge clean', t => {
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' } }, { api: 'one\n' })
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41')
  assert.deepEqual(outcomes(f.run([41,42]).orders[0]), [[41,'clean'], [42,'clean']])
  assert.deepEqual(outcomes(f.run([41,42], '--method', 'squash').orders[0]), [[41,'clean'], [42,'conflict']])
  // GitHub rebases the next PR of a stack, so only its own changes count.
  f.change(s => { s.prs[42].baseRefName = 'topic-41' })
  assert.deepEqual(outcomes(f.run([41,42], '--method', 'squash').orders[0]), [[41,'clean'], [42,'clean']])
  assert.match(f.run([41,42], '--method', 'rebase').error, /merge or squash/)
})

test('finds contained commits, flags orders that break them and reports unselected prerequisites', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 45: { e: 'e' } })
  f.rewrite(42, f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42'), 'topic-41', 'topic-42')
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41', 'topic-45')
  const report = f.run([42,41], '--order', '42,41', '--order', '41,42')
  assert.deepEqual(needs(report, 'commits'), [[42,41], [42,45]])
  assert.deepEqual(report.missing, [45])
  assert.deepEqual(report.orders[0].breaks, [{ pr: 42, needs: 41 }])
  assert.deepEqual(outcomes(report.orders[0]), [[42,'clean'], [41,'empty']])
  assert.deepEqual(report.orders[1].breaks, [])
})

test('reads dependencies from linked and unlinked stacks, including unselected PRs', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 44: { d: 'd' } })
  f.change(s => { s.prs[42].baseRefName = 'topic-41'; s.prs[43].baseRefName = 'topic-42' })
  const unlinked = f.run([43,44,41])
  assert.equal(unlinked.error, undefined)
  assert.deepEqual(needs(unlinked, 'target'), [[43,42], [43,41]])
  assert.deepEqual(unlinked.missing, [42])
  assert.equal(unlinked.pins.branch, 'main')
  f.change(s => { s.stacks = [{ number: 7, baseRefName: 'main', prs: [41,42,43] }] })
  const linked = f.run([43,44,41])
  assert.deepEqual(needs(linked, 'stack'), [[43,42], [43,41]])
  assert.equal(linked.stacks[0].linked, 7)
})

test('reads stated dependencies from PRs and linked issues without trusting them as facts', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 45: { e: 'e' } })
  f.change(s => {
    s.prs[41].issues = [{ number: 9, body: 'Adds the API.' }]
    s.prs[42].body = '<!-- Depends on #43 -->\nCalls the API. Depends on #41 and https://github.com/acme/demo/pull/45.\nNo longer depends on #43. Needs other/repo#43.'
    s.prs[43].issues = [{ number: 10, body: 'Blocked by #9.\r\nRequires #77.' },
      { number: 11, body: 'Depends on #42.', repository: { nameWithOwner: 'other/repo' } }]
  })
  const report = f.run([41,42,43])
  assert.deepEqual(needs(report, 'text'), [[42,41], [42,45], [43,41]])
  assert.deepEqual(report.missing, [45])
  assert.ok(report.statements.some(s => s.pr === 43 && s.source === 'issue #10' && /#77/.test(s.text)))
  assert.ok(report.statements.some(s => s.pr === 42 && s.source === 'PR' && /No longer/.test(s.text)))
})

test('lists every target change and rebase that stacking each order would need', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  f.rewrite(42, f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42'), 'topic-41')
  const [built, cascade] = f.run([41,42,43], '--order', '41,42,43', '--order', '43,41,42').orders
  const [head42, head43] = [42,43].map(n => f.git('rev-parse', 'topic-' + n))
  assert.deepEqual(built.stacking, { possible: true, changes: [
    { pr: 42, branch: 'topic-42', head: head42, from: 'main', to: 'topic-41', rebase: false },
    { pr: 43, branch: 'topic-43', head: head43, from: 'main', to: 'topic-42', rebase: true, commits: [head43],
      tree: f.git('merge-tree', '--write-tree', 'topic-42', 'topic-43') }] })
  assert.deepEqual(cascade.stacking.changes.map(c => [c.pr, c.to, c.rebase]), [[41,'topic-43',true], [42,'topic-41',true]])
  f.change(s => { s.prs[43].fork = 'contributor/demo' })
  const { possible, reason } = f.run([41,42,43]).orders[0].stacking
  assert.equal(possible, false)
  assert.match(reason, /fork.*#43/)
})

test('refuses to stack over PRs that are missing from the selection', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 50: { e: 'e' } })
  f.change(s => { s.stacks = [{ number: 7, baseRefName: 'main', prs: [41,42,50] }] })
  const linked = f.run([41,42,43]).orders[0].stacking
  assert.equal(linked.possible, false)
  assert.match(linked.reason, /#50/)
  f.change(s => { s.stacks = [{ number: 7, baseRefName: 'main', prs: [41,42] }, { number: 8, baseRefName: 'main', prs: [43,50] }] })
  assert.match(f.run([41,42,43,50]).orders[0].stacking.reason || '', /two linked stacks/)
})

test('the listed commits rebuild each branch on the one below, even from different starting points', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  // #42 starts from a newer target than #41. #43 merged the target after its own commit.
  const main = f.git('commit-tree', f.git('merge-tree', '--write-tree', 'main', 'topic-41'), '-p', 'main', '-m', 'newer target')
  const commit = (tree, ...parents) => f.git('commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', 'work')
  const file = name => f.git('rev-parse', 'topic-' + name + '^{tree}')
  f.rewrite(42, f.git('merge-tree', '--write-tree', main, 'topic-42'), main)
  f.rewrite(43, f.git('merge-tree', '--write-tree', main, 'topic-43'), 'topic-43', main)
  f.rewrite(41, file(41), commit(f.git('rev-parse', 'main^{tree}'), 'main'))
  f.git('update-ref', 'refs/heads/main', main)
  const report = f.run([41,42,43])
  const { changes } = report.orders[0].stacking
  assert.deepEqual(changes.map(c => [c.pr, c.to, c.rebase]), [[41,'main',true], [42,'topic-41',true], [43,'topic-42',true]])
  // The maintainer approves these commits, so commits from the target must not appear.
  assert.deepEqual(changes.map(c => c.commits.length), [2,1,1])
  assert.deepEqual(changes[1].commits, [report.pins.heads[42]])
  // Follow references/stacking.md in a separate clone.
  const clone = join(f.dir, 'stack')
  f.git('clone', '-q', '.', clone)
  const git = (...args) => f.git('-C', clone, '-c', 'user.name=F', '-c', 'user.email=f@example.com', ...args)
  let below = report.pins.target
  for (const { branch, commits, tree } of changes) {
    git('switch', '-q', '-C', branch, below)
    git('cherry-pick', '--allow-empty', '--empty=drop', ...commits)
    git('merge-base', '--is-ancestor', below, 'HEAD')
    assert.equal(git('rev-parse', 'HEAD^{tree}'), tree)
    below = branch
  }
  assert.equal(git('ls-tree', '--name-only', 'HEAD'), 'a\nb\nbase\nc')
  assert.equal(git('rev-list', '--count', '--merges', 'HEAD'), '0')
})

test('only adds PRs on top of a linked stack that has no landed PRs', t => {
  const f = fixture(t, { 40: { z: 'z' }, 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  f.change(s => { s.stacks = [{ number: 7, baseRefName: 'main', prs: [41,42] }]; s.prs[42].baseRefName = 'topic-41' })
  const orders = ['43,41,42', '41,43,42', '42,41,43', '41,42,43'].flatMap(o => ['--order', o])
  const plans = f.run([41,42,43], ...orders).orders.map(o => o.stacking)
  assert.deepEqual(plans.map(p => p.possible), [false, false, false, true])
  assert.match(plans[0].reason, /on top.*#41, #42/)
  f.change(s => { s.prs[40].state = 'MERGED'; s.stacks[0].prs = [40,41,42] })
  const landed = f.run([41,42,43]).orders[0].stacking
  assert.equal(landed.possible, false)
  assert.match(landed.reason, /landed.*#40/)
  // One open PR no longer counts as a stack for merging, but GitHub still keeps the landed one in it.
  f.change(s => { s.stacks[0].prs = [40,41]; s.prs[42].baseRefName = 'main' })
  assert.match(f.run([41,42]).orders[0].stacking.reason || '', /landed.*#40/)
})

test('refuses a rebase that conflicts and exposes edits that only a merge commit holds', t => {
  const f = fixture(t, { 41: { base: 'one' }, 42: { base: 'two' }, 43: { c: 'c' }, 44: { fix: 'only in the merge' } })
  const conflict = f.run([41,42,43]).orders[0].stacking
  assert.equal(conflict.possible, false)
  assert.match(conflict.reason, /#42.*conflicts.*base/)
  // The merge commit of #43 adds a file that none of its other commits has.
  const main = f.git('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'newer target')
  f.rewrite(43, f.git('merge-tree', '--write-tree', 'topic-43', 'topic-44'), 'topic-43', main)
  f.git('update-ref', 'refs/heads/main', main)
  const change = f.run([41,43]).orders[0].stacking.changes.find(c => c.pr === 43)
  assert.equal(change.commits.length, 1)
  const expected = f.git('merge-tree', '--write-tree', 'topic-41', 'topic-43')
  assert.equal(change.tree, expected)
  assert.match(f.git('ls-tree', '--name-only', expected), /fix/)
  assert.doesNotMatch(f.git('ls-tree', '--name-only', change.commits[0]), /fix/)
})

test('squash trials and shared commits account for a PR that moved on after another built on it', t => {
  const f = fixture(t, { 41: { api: 'two\n' }, 42: { api: 'three\n' }, 43: { api: 'four\n' } }, { api: 'one\n' })
  const first = f.git('rev-parse', 'topic-41')
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), first)
  f.rewrite(41, f.git('rev-parse', 'topic-43^{tree}'), first)
  const report = f.run([42,41])
  assert.deepEqual(report.shared, [{ prs: [42,41], commits: [first] }])
  f.change(s => { s.prs[42].baseRefName = 'topic-41' })
  assert.deepEqual(outcomes(f.run([41,42], '--method', 'squash').orders[0]), [[41,'clean'], [42,'conflict']])
  f.rewrite(42, f.git('rev-parse', 'topic-42^{tree}'), 'topic-41')
  assert.deepEqual(f.run([41,42]).shared, [])
})

test('reads dependency lists and other common wording', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 44: { d: 'd' } })
  f.change(s => {
    s.prs[42].body = '## Notes\nDepends on:\n\n- #41\n* [ ] #43\n\nFixes a bug like #44.\n- #44'
    s.prs[43].body = 'Prerequisite: #41'
    s.prs[44].body = 'Please merge #42 first.'
  })
  assert.deepEqual(needs(f.run([41,42,43,44]), 'text'), [[42,41], [42,43], [43,41], [44,42]])
  f.change(s => {
    s.prs[42].body = '## Dependencies\n- #41\n\n## Notes\n- #44'
    s.prs[43].body = 'Depends on:\n#41\nSee #44.'
    s.prs[44].body = 'Land this first, then #41.'
  })
  assert.deepEqual(needs(f.run([41,42,43,44]), 'text'), [[42,41], [43,41]])
})

test('explains every invalid selection or order before trying one', t => {
  const f = fixture(t)
  f.change(s => { s.prs[41].state = 'CLOSED' })
  const closed = f.run([41,42,99])
  assert.match(closed.error, /#41.*open.*#99/)
  assert.deepEqual(closed.orders, [])
  f.change(s => { s.prs[41].state = 'OPEN'; s.prs[42].isDraft = true })
  assert.equal(f.run([41,42]).prs[1].draft, true)
  assert.match(f.run([41]).error, /at least two/)
  assert.match(f.run([41,41]).error, /distinct/)
  assert.match(f.run([41,42], '--order', '41').error, /every selected PR/)
  assert.match(f.run([41,42], '--order', '41,43').error, /every selected PR/)
  f.git('branch', 'release', 'main')
  f.change(s => { s.prs[42].baseRefName = 'release' })
  assert.match(f.run([41,42]).error, /#42.*target/)
})

test('never uses an inherited Git directory', t => {
  const f = fixture(t)
  f.env.GIT_DIR = join(f.dir, 'elsewhere.git')
  assert.equal(f.run([41,42]).error, undefined)
  assert.equal(existsSync(f.env.GIT_DIR), false)
})

test('keeps the code that both skills copy identical, because each installs on its own', () => {
  const scripts = name => file => read(`skills/development/${name}/scripts/${file}.mjs`)
  const [order, merge] = [scripts('order-prs'), scripts('merge-prs')]
  assert.equal(order('stacks'), merge('stacks'))
  const part = (source, start, end) => {
    assert.ok(source.includes(start), start)
    return source.slice(source.indexOf(start)).split(end)[0]
  }
  for (const [file, start, end] of [['github', 'export function origin(', '\n}'], ['github', 'export function openPulls(', '\n}'],
    ['github', 'export function isProtected(', '\n}'], ['commands', 'const localEnv = {', '\n}']]) {
    assert.equal(part(order(file), start, end), part(merge(file), start, end), start)
  }
})
