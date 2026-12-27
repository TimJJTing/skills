import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { installation, project, read, save } from './fixture.mjs'

const { skill, script, install, remove } = installation('merge-prs')

before(() => {
  install()
  assert.match(read(join(skill, 'SKILL.md')), /disable-model-invocation: true/)
  assert.match(read(join(skill, 'agents/openai.yaml')), /allow_implicit_invocation: false/)
})
after(remove)

function fixture(t, ...setup) {
  const f = project(t, ...setup)
  const plan = { method: 'merge',
    intermediate: [{ argv: ['node', '-e', "if(process.env.GH_TOKEN || process.env.FIXTURE) process.exit(1)"] }],
    full: [{ argv: ['node', '-e', "require('fs').accessSync('base')"] }] }
  const run = (numbers, ...args) => {
    const planPath = join(f.dir, 'plan.json')
    const open = numbers.filter(n => !plan.landed?.[n] && !plan.closed?.includes(n))
    save(planPath, { pins: f.pins(open), ...plan })
    const target = f.git('rev-parse', 'main')
    const result = f.invoke(script, [...numbers, '--plan', planPath, ...args])
    assert.equal(f.git('rev-parse', 'main'), target)
    return result
  }
  return { ...f, plan, run }
}

function assessment(f, report, extra = {}) {
  const path = join(f.dir, 'review.json')
  save(path, { reviewId: report.reviewId, standards: 'Met', spec: 'Meets both PRs',
    interactions: 'Caller uses the new API', blockers: [], ...extra })
  return ['--review', path]
}

test('rehearses agent pins without the GitHub CLI and leaves the remote untouched', t => {
  const f = fixture(t)
  const ids = [41,42]
  const trial = f.run(ids)
  assert.equal(trial.error, undefined)
  assert.deepEqual(trial.steps.map(s => s.pr), ids)
  assert.equal(f.git('rev-parse', 'main'), f.base)
  assert.equal(trial.next, undefined)
})

test('a reviewed plan records one pending PR for the agent without making a request', t => {
  const f = fixture(t)
  const ids = [41,42]
  const review = assessment(f, f.run(ids))
  const first = f.run(ids, ...review, '--record')
  assert.equal(first.error, undefined)
  assert.equal(first.next.pr, 41)
  assert.equal(first.next.head, f.git('rev-parse', 'topic-41'))
  assert.equal(f.git('rev-parse', 'main'), f.base)
  assert.match(f.run(ids, ...review, '--record').error, /--resume/)
  const pending = f.run(ids, '--resume')
  assert.deepEqual(pending.uncertain, [41])
  assert.equal(pending.next, undefined)
  assert.equal(f.run(ids, '--resume', ...assessment(f, pending), '--record').next, undefined)
})

test('tag-based version checks can read the target history in isolated checkouts', t => {
  const f = fixture(t)
  f.git('tag', 'v1.0.0', f.base)
  f.plan.full = [{ argv: ['git', 'describe', '--tags', '--match', 'v1.*'] }]
  assert.equal(f.run([41]).checks[0].status, 'passed')
})

test('a terminal hangup cancels checks and releases the execution lock', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node','-e',"process.kill(process.ppid, 'SIGHUP'); setTimeout(()=>{}, 1200)"] }]
  const report = f.run([41], '--record')
  assert.match(report.error, /cancelled/i)
  const root = f.git('rev-parse', '--path-format=absolute', '--git-common-dir')
  assert.equal(existsSync(join(root, 'merge-prs.json.lock')), false)
})

test('a passing check cannot leave background children in its process group', async t => {
  const f = fixture(t)
  const marker = join(f.dir, 'orphan')
  const child = "setTimeout(()=>require('fs').writeFileSync(process.argv[1], 'alive'), 400)"
  const parent = "require('child_process').spawn(process.execPath, ['-e', ...process.argv.slice(1)], {stdio:'ignore'}).unref()"
  f.plan.full = [{ argv: ['node', '-e', parent, child, marker] }]
  assert.equal(f.run([41]).checks[0].status, 'passed')
  await new Promise(resolve => setTimeout(resolve, 700))
  assert.equal(existsSync(marker), false)
})

test('removes read-only directories that a check leaves without touching what they link to', t => {
  const f = fixture(t, { 41: { api: 'v1' } })
  const outside = join(f.dir, 'outside')
  mkdirSync(outside)
  writeFileSync(join(outside, 'kept'), 'kept')
  chmodSync(outside, 0o555)
  const leave = `const fs = require('fs'), dir = process.env.HOME + '/go/pkg/mod'
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(dir + '/module', '')
    fs.symlinkSync(process.argv[1], dir + '/link')
    fs.chmodSync(dir, 0o555)
    fs.chmodSync(process.env.HOME + '/go', 0o555)`
  f.plan.full = [{ argv: ['node', '-e', leave, outside] }]
  try {
    const trial = f.run([41])
    assert.deepEqual(trial.cleanup, [])
    assert.equal(f.run([41], ...assessment(f, trial)).verified, true)
    assert.equal(lstatSync(outside).mode & 0o777, 0o555)
    assert.equal(read(join(outside, 'kept')), 'kept')
  } finally { chmodSync(outside, 0o755) }
})

for (const ending of ['timeout', 'exit']) {
  test('a detached process that keeps the output open cannot delay a check after its ' + ending, t => {
    const f = fixture(t)
    const [marker, pid] = ['late', 'pid'].map(name => join(f.dir, name))
    t.after(() => { try { process.kill(Number(read(pid))) } catch {} })
    const child = "setTimeout(()=>require('fs').writeFileSync(process.argv[1], 'done'), 8000)"
    const parent = `const c = require('child_process').spawn(process.execPath, ['-e', process.argv[1], process.argv[2]],
      { detached: true, stdio: 'inherit' })
      require('fs').writeFileSync(process.argv[3], String(c.pid))
      console.log('check output')
      c.unref()
      ${ending === 'timeout' ? 'setInterval(()=>{}, 1000)' : 'process.exitCode = 3'}`
    f.plan.full = [{ argv: ['node', '-e', parent, child, marker, pid], timeout: ending === 'timeout' ? 1 : 60 }]
    const report = f.run([41])
    // The runner must return while the detached process is still waiting.
    assert.equal(existsSync(marker), false)
    const [check] = report.checks
    assert.equal(check.status, 'failed')
    assert.equal(check.reason, ending === 'timeout' ? 'timeout' : 'exit 3')
    assert.match(check.output, /check output/)
    assert.match(report.warnings.join(), /#41.*detached process/)
  })
}

test('the catalog lists every skill and each Development skill once', () => {
  const output = execFileSync('npx', ['skills','add','.','--list'], { encoding: 'utf8' })
    .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
  const count = readdirSync('skills', { recursive: true }).filter(p => p.endsWith('/SKILL.md')).length
  assert.ok(output.includes('Found ' + count + ' skills'))
  const lines = output.split(/\r?\n/).map(line => line.replace(/^[│\s]+/, ''))
  for (const name of ['merge-prs', 'order-prs']) {
    assert.equal(lines.filter(line => line === name).length, 1, name)
    const group = lines.slice(0, lines.indexOf(name)).filter(line => /^[A-Z]\w+$/.test(line))
    assert.equal(group.at(-1), 'Development')
  }
})

test('orders prerequisites, checks each state and preserves the original checkout without writes', t => {
  const f = fixture(t)
  f.plan.dependencies = [{ pr: 42, needs: 41, reason: 'caller needs API' }]
  const report = f.run([42, 41])
  assert.deepEqual(report.order, [41, 42], JSON.stringify(report))
  assert.match(JSON.stringify(report.dependencies), /caller needs API/)
  assert.equal(report.target, f.base)
  assert.equal(report.heads['42'], f.git('rev-parse', 'topic-42'))
  assert.deepEqual(report.steps.map(s => s.status), ['clean', 'clean'])
  assert.deepEqual(report.checks.map(c => [c.pr, c.phase, c.status]),
    [[41, 'intermediate', 'passed'], [42, 'full', 'passed']])
  assert.ok(report.reviewId)
  assert.equal(report.verified, false)
})

test('reports conflicts, blocked dependents and later independent trials', t => {
  const f = fixture(t, { 41: { base: 'one' }, 42: { base: 'two' }, 43: { ui: '3' }, 44: { docs: '4' } })
  f.plan.dependencies = [{ pr: 43, needs: 42, reason: 'uses #42' }]
  const report = f.run([41, 42, 43, 44])
  assert.deepEqual(report.steps.map(s => s.status), ['clean', 'conflict', 'blocked', 'clean'], JSON.stringify(report))
  assert.deepEqual(report.steps[1].files, ['base'])
  assert.deepEqual(report.steps[1].after, [41])
  assert.deepEqual(report.steps[2].by, [42])
  assert.ok(report.gaps.some(s => s.includes('Partial')))
  assert.equal(report.checks.length, 2)
  const blocked = f.run([41,42,43,44], ...assessment(f, report), '--record')
  assert.equal(blocked.verified, false)
})

test('keeps failed intermediate evidence when a later PR repairs it and can try an alternative', t => {
  const f = fixture(t)
  f.plan.intermediate = [{ argv: ['node', '-e', "require('fs').accessSync('api')"] }]
  const bad = f.run([42, 41])
  assert.deepEqual(bad.checks.map(c => c.status), ['failed', 'passed'])
  assert.equal(bad.verified, false)
  assert.equal(f.run([42,41], ...assessment(f, bad), '--record').verified, false)
  f.plan.priority = [41, 42]
  f.plan.reason = 'API before caller'
  const good = f.run([42, 41])
  assert.deepEqual(good.checks.map(c => c.status), ['passed', 'passed'])
  assert.notEqual(bad.reviewId, good.reviewId)
})

test('reports missing evidence, invalid selections and dependency cycles without writes', t => {
  const f = fixture(t)
  f.plan.full = []
  assert.match(f.run([41]).gaps.join(), /full/)
  f.plan.dependencies = [{ pr: 41, needs: 42, reason: 'first' }]
  assert.match(f.run([41]).error, /prerequisite/)
  f.plan.dependencies.push({ pr: 42, needs: 41, reason: 'second' })
  assert.match(f.run([41,42]).error, /cycle/)
  assert.match(f.run([41,41]).error, /distinct/)

})

test('reviews a clean combined diff and binds the review to the actual plan', t => {
  const f = fixture(t)
  const bundle = join(f.dir, 'review.bundle')
  const result = f.run([41,42], '--bundle', bundle)
  assert.ok(existsSync(bundle), JSON.stringify(result))
  f.git('clone', '-q', '-b', 'combined', bundle, join(f.dir, 'review'))
  assert.equal(read(join(f.dir, 'review/caller')), 'v1')
  const args = assessment(f, result)
  const verified = f.run([41,42], ...args)
  assert.equal(verified.verified, true, JSON.stringify(verified))
  f.plan.method = 'squash'
  assert.match(f.run([41,42], ...args, '--record').error, /stale/i)
})

test('--quick-review accepts a check against the PR descriptions and reports what it leaves out', t => {
  const f = fixture(t)
  const ids = [41,42]
  const trial = f.run(ids, '--quick-review')
  const quick = { standards: undefined, interactions: undefined }
  assert.match(f.run(ids, ...assessment(f, trial, quick), '--record').error, /combined review/)
  assert.match(f.run(ids, '--quick-review', ...assessment(f, trial, { ...quick, spec: ' ' }), '--record').error, /description/)
  const blocked = f.run(ids, '--quick-review', ...assessment(f, trial, { ...quick, blockers: ['#42 lacks the caller'] }), '--record')
  assert.equal(blocked.verified, false)
  const result = f.run(ids, '--quick-review', ...assessment(f, trial, quick), '--record')
  assert.equal(result.next.pr, 41, JSON.stringify(result))
  assert.deepEqual(result.notReviewed, ['standards', 'interactions'])
})

test('combined failures and unconfirmed coverage reductions prevent execution', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node', '-e', "const fs=require('fs');if(fs.existsSync('api') && fs.existsSync('caller'))process.exit(1)"] }]
  const failed = f.run([41,42])
  assert.equal(failed.checks.at(-1).status, 'failed')
  assert.equal(f.run([41,42], ...assessment(f, failed), '--record').verified, false)
  f.plan.full = f.plan.intermediate
  const passed = f.run([41,42])
  const reduced = f.run([41,42], ...assessment(f, passed, { coverage: { reason: 'missing' } }), '--record')
  assert.equal(reduced.verified, false)
  const explained = f.run([41,42], ...assessment(f, passed, { coverage: { reason: 'PR removes obsolete feature', justified: true } }))
  assert.equal(explained.verified, true)
})

test('rejects a stale suggested order even for Git trials without checks', t => {
  const f = fixture(t)
  const ids = [41,42]
  f.plan.pins = f.pins(ids)
  f.plan.priority = [42,41]
  f.plan.reason = 'earlier suggestion'
  delete f.plan.intermediate
  delete f.plan.full
  const next = f.git('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'later work')
  f.git('update-ref', 'refs/heads/main', next)
  const result = f.run(ids)
  assert.match(result.error, /stale/i)
  assert.deepEqual(result.steps, [])
  assert.deepEqual(result.checks, [])
})

test('cancelling a check cleans up the trial without writing', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node','-e',"process.kill(process.ppid, 'SIGTERM'); setTimeout(()=>{}, 4000)"] }]
  const result = f.run([41], '--record')
  assert.match(result.error, /cancelled/i)
  assert.deepEqual(result.steps.map(s => s.pr), [41])
})

test('keeps inherited Git paths out of the temporary checkout', t => {
  const f = fixture(t)
  f.env.GIT_INDEX_FILE = join(f.dir, 'unrelated-index')
  const report = f.run([41])
  assert.equal(report.error, undefined)
  assert.equal(existsSync(f.env.GIT_INDEX_FILE), false)
})

test('requires confirmation of an alternative order', t => {
  const f = fixture(t)
  f.plan.priority = [42,41]
  f.plan.reason = 'trial'
  const result = f.run([41,42])
  assert.match(f.run([41,42], ...assessment(f, result), '--record').error, /confirm/i)
})

test('a malformed priority cannot omit a selected PR', t => {
  const f = fixture(t, { 1: { a: '1' }, 11: { b: '2' } })
  f.plan.priority = '11'
  f.plan.reason = 'invalid input'
  f.plan.method = 'squash'
  f.plan.dependencies = [{ pr: 1, needs: 11, reason: 'depends on #11' }]
  assert.match(f.run([1,11]).error, /priority/i)
})

test('local Git ignores caller filters during Git trials and checks', t => {
  const f = fixture(t, { 41: { '.gitattributes': 'payload filter=fixture\n', payload: 'new' } })
  const marker = join(f.dir, 'filter-ran')
  f.git('config', '--global', 'filter.fixture.smudge', `touch "${marker}" && cat`)
  const { intermediate, full } = f.plan
  for (const checks of [{ intermediate: undefined, full: undefined }, { intermediate, full }]) {
    Object.assign(f.plan, checks)
    const report = f.run([41])
    assert.equal(report.steps[0].status, 'clean')
    assert.equal(existsSync(marker), false)
    assert.deepEqual(report.checks.map(c => c.status), checks.full ? ['passed'] : [])
    if (!checks.full) assert.match(report.gaps.join(), /No full checks/)
  }
})

function callerNeedsApi(f, source) {
  if (source === 'declared') {
    f.plan.dependencies ??= []
    f.plan.dependencies.push({ pr: 42, needs: 41, reason: 'caller needs API' })
    return
  }
  const tree = f.git('merge-tree', '--write-tree', 'topic-41', 'topic-42')
  const head = f.git('commit-tree', tree, '-p', 'topic-41', '-m', 'contains #41')
  f.git('update-ref', 'refs/pull/42/head', head)
}

for (const source of ['declared', 'inferred']) {
  test('requires confirmation when ' + source + ' prerequisites change the effective order', t => {
    const f = fixture(t)
    callerNeedsApi(f, source)
    const ids = [42,41]
    const result = f.run(ids)
    assert.deepEqual(result.order, [41,42])
    const blocked = f.run(ids, ...assessment(f, result), '--record')
    assert.match(blocked.error, /confirm/i)
    const args = assessment(f, result, { orderConfirmed: true })
    assert.equal(f.run(ids, ...args, '--record').next.pr, 41)
  })
}

test('empty squash keeps earlier outcomes and continues independent trials', t => {
  const f = fixture(t, { 41: { a: 'one' }, 42: { a: 'one' }, 43: { b: 'two' }, 44: { c: 'three' } })
  const ids = [41,42,43,44]
  f.plan.method = 'squash'
  f.plan.dependencies = [{ pr: 43, needs: 42, reason: 'uses #42' }]
  const trial = f.run(ids)
  assert.deepEqual(trial.steps.map(s => [s.pr, s.status]),
    [[41,'clean'], [42,'empty'], [43,'blocked'], [44,'clean']])
  assert.match(trial.steps[1].reason, /no changes/i)
  assert.deepEqual(trial.steps[2].by, [42])
  assert.deepEqual(trial.checks.map(c => c.pr), [41,44])
  const result = f.run(ids, ...assessment(f, trial), '--record')
  assert.equal(result.verified, false)
})

test('enforces a reviewer blocker derived from conflicting routes in the installed bundle', t => {
  const f = fixture(t, { 41: { 'routes.json': '["/v2"]' }, 42: { 'client.json': '{"get":"/v1"}' } },
    { 'routes.json': '["/v1","/v2"]' })
  const ids = [41,42]
  const bundle = join(f.dir, 'review.bundle')
  const trial = f.run(ids, '--bundle', bundle)
  assert.ok(trial.checks.every(c => c.status === 'passed'))
  const dir = join(f.dir, 'review')
  f.git('clone', '-q', '-b', 'combined', bundle, dir)
  const routes = rev => JSON.parse(f.git('-C', dir, 'show', rev + ':routes.json'))
  const { get } = JSON.parse(read(join(dir, 'client.json')))
  assert.ok(routes(trial.target).includes(get))
  assert.ok(!routes(trial.heads[41]).includes(get))
  assert.ok(routes(trial.heads[42]).includes(get))
  const blockers = routes('HEAD').includes(get) ? [] :
    [`#41 routes.json removes ${get}, which #42 client.json still requests`]
  const args = assessment(f, trial, { spec: 'Both PRs work individually', interactions: blockers.join(), blockers })
  const blocked = f.run(ids, ...args, '--record')
  assert.equal(blocked.verified, false)
  assert.match(blocked.review.interactions, /#41 routes.json removes \/v1.*#42 client.json/)
  assert.deepEqual(blocked.review.blockers, blockers)
})

test('interrupted initial record publication leaves no partial record or remote write', t => {
  const f = fixture(t)
  const args = assessment(f, f.run([41]))
  const inject = join(f.dir, 'interrupt.cjs')
  writeFileSync(inject, `
    const fs = require('node:fs')
    const write = fs.writeFileSync
    fs.writeFileSync = (path, data, ...args) => {
      if (String(path).includes('merge-prs.json') && String(data).includes('"attempts"')) {
        write(path, '{', ...args)
        throw Error('interrupted publication')
      }
      return write(path, data, ...args)
    }
    require('node:module').syncBuiltinESMExports()
  `)
  f.env.NODE_OPTIONS = '--require=' + inject
  const result = f.run([41], ...args, '--record')
  assert.match(result.error, /interrupted publication/)
  const common = f.git('rev-parse', '--path-format=absolute', '--git-common-dir')
  assert.deepEqual(readdirSync(common).filter(name => name.startsWith('merge-prs.json')), [])
  delete f.env.NODE_OPTIONS
  writeFileSync(join(common, 'merge-prs.json.tmp'), '{')
  assert.equal(f.run([41], ...args, '--record').next.pr, 41)
  assert.equal(existsSync(join(common, 'merge-prs.json.tmp')), false)
})

test('--in-order records exactly the typed order without an order confirmation', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  const ids = [43,41,42]
  f.plan.dependencies = [{ pr: 42, needs: 41, reason: 'requires a' }]
  const trial = f.run(ids, '--in-order')
  assert.deepEqual(trial.order, ids, JSON.stringify(trial))
  const result = f.run(ids, '--in-order', ...assessment(f, trial), '--record')
  assert.equal(result.next.pr, 43)
  assert.deepEqual(JSON.parse(read(result.record)).order, ids)
})

for (const source of ['declared', 'inferred']) {
  test('--in-order keeps the typed order and blocks merging when a prerequisite is ' + source + ' too late', t => {
    const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 44: { d: 'd' } })
    f.plan.dependencies = [{ pr: 43, needs: 42, reason: 'uses #42' }]
    callerNeedsApi(f, source)
    const ids = [42,43,41,44]
    const trial = f.run(ids, '--in-order')
    assert.deepEqual(trial.order, ids, JSON.stringify(trial))
    assert.deepEqual(trial.steps.map(s => [s.pr, s.status]),
      [[42,'blocked'], [43,'blocked'], [41,'clean'], [44,'clean']])
    assert.deepEqual(trial.steps[0].by, [41])
    assert.match(trial.gaps.join(), /#42 needs #41/)
    const blocked = f.run(ids, '--in-order', ...assessment(f, trial, { orderConfirmed: true }), '--record')
    assert.equal(blocked.verified, false)
  })
}

test('--in-order reports a dependency cycle, which no order can satisfy', t => {
  const f = fixture(t)
  f.plan.dependencies = [{ pr: 41, needs: 42, reason: 'schema' }, { pr: 42, needs: 41, reason: 'caller' }]
  const result = f.run([41,42], '--in-order', '--record')
  assert.match(result.error, /cycle among PRs 41, 42/)
})

test('--in-order refuses an alternative order from the plan', t => {
  const f = fixture(t)
  f.plan.priority = [42,41]
  f.plan.reason = 'trial'
  const result = f.run([41,42], '--in-order')
  assert.match(result.error, /--in-order.*priority/)
  assert.deepEqual(result.steps, [])
})

test('rejects mismatched agent pins and invalid methods before running project code', t => {
  const f = fixture(t)
  const ids = [41,42]
  const pins = f.pins(ids)
  for (const [override, reason] of [
    [{ repo: 'some/other' }, /origin/i],
    [{ heads: { 41: pins.heads[41] } }, /selection/i],
    [{ heads: { ...pins.heads, 42: f.base } }, /stale|changed/i],
    [{ branch: 'main:other' }, /branch/i],
  ]) {
    f.plan.pins = { ...pins, ...override }
    const report = f.run(ids)
    assert.match(report.error, reason)
    assert.deepEqual(report.checks, [])
  }
  f.plan.pins = pins
  f.plan.method = 'rebase'
  assert.match(f.run(ids).error, /method/i)
  assert.match(f.run(ids, '--merge').error, /unknown option/i)
})

test('binds the review to approval evidence supplied by the agent', t => {
  const f = fixture(t)
  f.plan.approvals = { 41: ['alice@' + f.git('rev-parse', 'topic-41')] }
  const review = assessment(f, f.run([41]))
  f.plan.approvals = { 41: [] }
  assert.match(f.run([41], ...review, '--record').error, /stale/i)
})

test('requires confirmation for a suggestion that matches the typed order', t => {
  const f = fixture(t)
  f.plan.priority = [41,42]
  f.plan.reason = 'Independent'
  const report = f.run([41,42])
  assert.match(f.run([41,42], ...assessment(f, report), '--record').error, /confirm/i)
  assert.equal(f.run([41,42], ...assessment(f, report, { orderConfirmed: true }), '--record').next.pr, 41)
})

// Stand in for the agent and GitHub. Only this fixture advances the target.
function land(f, pr, tree = f.git('merge-tree', '--write-tree', 'main', 'topic-' + pr)) {
  const parents = f.plan.method === 'merge' ? ['-p', 'topic-' + pr] : []
  const oid = f.git('commit-tree', tree, '-p', 'main', ...parents, '-m', 'land')
  f.git('update-ref', 'refs/heads/main', oid)
  f.plan.landed ??= {}
  f.plan.landed[pr] = oid
  return oid
}

function record(f, ids, ...flags) {
  const trial = f.run(ids, ...flags)
  const result = f.run(ids, ...flags, ...assessment(f, trial), '--record')
  assert.equal(result.error, undefined, JSON.stringify(result))
  return result
}

for (const method of ['merge', 'squash']) {
  test('checks each ' + method + ' against Git history and rehearses the saved remainder', t => {
    const f = fixture(t)
    const ids = [42,41]
    f.plan.method = method
    const first = record(f, ids, '--in-order')
    assert.equal(first.next.pr, 42)
    const oid = land(f, 42)
    const second = record(f, ids, '--resume')
    assert.deepEqual(second.confirmed, [42])
    assert.deepEqual(second.order, [41])
    assert.equal(second.sameTrees, true)
    assert.equal(second.next.base, oid)
    assert.equal(second.next.tree, first.steps[1].tree)
    assert.equal(second.checks[0].status, 'passed')
    land(f, 41)
    const done = f.run(ids, '--resume')
    assert.deepEqual(done.confirmed, ids)
    assert.equal(done.next, undefined)
    assert.equal(existsSync(first.record), false)
  })
}

test('a history-dependent failure after the first landing prevents another attempt', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node', '-e',
    "const log=require('node:child_process').execFileSync('git',['log','--format=%s'],{encoding:'utf8'}); if(log.includes('land')) process.exit(1)"] }]
  const ids = [41,42]
  record(f, ids)
  land(f,41)
  const trial = f.run(ids, '--resume')
  assert.deepEqual(trial.confirmed, [41])
  assert.equal(trial.checks.at(-1).status, 'failed')
  const result = f.run(ids, '--resume', ...assessment(f, trial), '--record')
  assert.equal(result.next, undefined)
  assert.equal(existsSync(result.record), true)
})

test('keeps a removed landing uncertain and handles explicit abandonment separately', t => {
  const f = fixture(t)
  const first = record(f,[41])
  land(f,41)
  f.git('update-ref', 'refs/heads/main', f.base)
  const result = f.run([41], '--resume')
  assert.match(result.error, /uncertain|cannot confirm/i)
  assert.deepEqual(result.confirmed, [])
  assert.deepEqual(result.uncertain, [41])
  assert.equal(existsSync(first.record), true)
  const discarded = f.run([41], '--discard')
  assert.deepEqual(discarded.confirmed, [])
  assert.deepEqual(discarded.uncertain, [41])
  assert.equal(existsSync(first.record), false)
})

test('an invalid recovery plan cannot remove the execution record', t => {
  const f = fixture(t)
  const first = record(f,[41])
  land(f,41)
  // GitHub confirmed #41 but the plan still lists it as open.
  f.plan.pins = f.pins([41])
  assert.match(f.run([41], '--resume').error, /selection/i)
  assert.equal(existsSync(first.record), true)
  delete f.plan.pins
  assert.deepEqual(f.run([41], '--resume').confirmed, [41])
})

test('warns on target advance after the final matching merge', t => {
  const f = fixture(t)
  const first = record(f,[41])
  land(f,41)
  f.git('update-ref', 'refs/heads/main', f.git('commit-tree','main^{tree}','-p','main','-m','advance'))
  const final = f.run([41], '--resume')
  assert.deepEqual(final.confirmed,[41])
  assert.match(final.warnings.join(), /target advanced/i)
  assert.equal(existsSync(first.record), false)
})

test('distinguishes a confirmed mismatch from an uncertain landing', t => {
  const f = fixture(t)
  record(f,[41,42])
  land(f,41,'main^{tree}')
  const resumed = f.run([41,42], '--resume')
  assert.deepEqual(resumed.confirmed,[41])
  assert.deepEqual(resumed.uncertain,[])
  assert.match(resumed.mismatches.join(), /#41/)
  assert.equal(resumed.next, undefined)
})

test('accounts for closures and outside merges without expanding the original order', t => {
  const f = fixture(t,{41:{a:'a'},42:{b:'b'},43:{c:'c'},44:{d:'d'}})
  const ids = [41,42,43,44]
  record(f,ids)
  land(f,41)
  land(f,43)
  f.plan.closed = [44]
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.confirmed,[41,43])
  assert.deepEqual(resumed.landedOutsideRun,[43])
  assert.deepEqual(resumed.closed,[44])
  assert.deepEqual(resumed.order,[42])
  assert.match(f.run([42], '--resume').error,/original/i)
})

test('a definitive refusal needs a new review and an unknown response stays unresolved', t => {
  const f = fixture(t)
  const args = assessment(f, f.run([41]))
  const first = f.run([41], ...args, '--record')
  f.plan.rejected = { pr: 41, status: 500, reviewId: first.next.reviewId }
  assert.match(f.run([41], '--resume').error, /rejection|uncertain/i)
  f.plan.rejected.status = 409
  assert.match(f.run([41], '--resume', ...args, '--record').error, /stale/i)
  assert.equal(record(f,[41],'--resume').next.pr,41)
})

test('a concurrent invocation cannot change a locked execution record', t => {
  const f = fixture(t)
  const { record: path } = record(f,[41])
  writeFileSync(path + '.lock', 'another process')
  assert.match(f.run([41], '--discard').error,/active execution/i)
  assert.equal(existsSync(path), true)
})
