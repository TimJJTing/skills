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
  const { dir, git, github } = f
  const plan = { method: 'merge',
    intermediate: [{ argv: ['node', '-e', "if(process.env.GH_TOKEN || process.env.FIXTURE) process.exit(1)"] }],
    full: [{ argv: ['node', '-e', "require('fs').accessSync('base')"] }] }
  const run = (numbers, ...args) => {
    const planPath = join(dir, 'plan.json')
    const open = numbers.filter(n => github().prs[n]?.state === 'OPEN')
    const pins = { repo: 'acme/demo', branch: 'main', target: git('rev-parse', 'main'),
      heads: Object.fromEntries(open.map(n => [n, github().prs[n].headRefOid])) }
    save(planPath, { pins, ...plan })
    return f.invoke(script, [...numbers, '--plan', planPath, ...args])
  }
  return { ...f, plan, run }
}

test('individual approvals are bound across invocations and checked again before each merge', t => {
  const f = fixture(t)
  const ids = [41,42]
  const approvals = ['alice','bob'].map(login => ({ author: { login }, state: 'APPROVED',
    commit: { oid: f.github().prs[42].headRefOid } }))
  f.change(s => { s.prs[42].approvals = approvals })
  const review = assessment(f, f.run(ids))
  f.change(s => { s.prs[42].approvals.pop() })
  const stale = f.run(ids, ...review, '--merge')
  assert.match(stale.error || '', /stale|approval/i)
  assert.deepEqual(f.github().writes, [])
  f.change(s => { s.prs[42].approvals = approvals; s.fault = 'dismissed' })
  const stopped = f.run(ids, ...review, '--merge')
  assert.deepEqual(stopped.confirmed, [41])
  assert.match(stopped.error, /approval.*bob/i)
  assert.equal(f.github().writes.length, 1)
})

test('required job states distinguish same-name skips, neutral jobs and mixed failures', t => {
  const f = fixture(t)
  f.change(s => {
    s.protection = { requiresStatusChecks: true }
    s.prs[41].statusCheckRollup = [
      { name: 'test', conclusion: 'SKIPPED', description: 'No docs' },
      { name: 'lint', conclusion: 'NEUTRAL' }]
    s.required = [
      { name: 'test', state: 'SUCCESS', bucket: 'pass', description: 'Unit tests passed' },
      { name: 'lint', state: 'NEUTRAL', bucket: 'skipping' }]
  })
  const trial = f.run([41])
  assert.deepEqual(trial.ci.map(c => [c.name,c.state,c.reason]),
    [['test','SKIPPED','No docs'], ['lint','NEUTRAL','Reason unknown']])
  assert.ok(!trial.gaps.some(g => g.includes('skipped')))
  f.change(s => {
    s.required = [{ name: 'smoke', bucket: 'fail', state: 'FAILURE' },
      { name: 'browser', state: 'SKIPPED', bucket: 'skipping' }]
  })
  const blocked = f.run([41], ...assessment(f, trial), '--merge')
  assert.match(blocked.gaps.join(), /browser/)
  assert.match(blocked.ineligible.join(), /required checks/)
  assert.deepEqual(f.github().writes, [])
})

test('stale approval of a CI exception cannot hide a failure in the eligibility report', t => {
  const f = fixture(t)
  failedCI(f, { context: 'build', state: 'FAILURE', createdAt: '2026-04-01T10:00:00Z' })
  const trial = f.run([41])
  const review = confirmExternalCI(f, trial, 'Quota limit')
  f.plan.method = 'squash'
  const stale = f.run([41], ...review, '--merge')
  assert.match(stale.error, /stale/i)
  assert.match(stale.ineligible.join(), /build/)
  assert.ok(trial.ci[0].id)
  f.plan.method = 'merge'
  assert.deepEqual(f.run([41], ...review).ineligible, [])
  assert.deepEqual(f.github().writes, [])
})

test('ruleset checks with unknown strictness block the batch before any merge', t => {
  const f = fixture(t)
  const ids = [41,42]
  f.change(s => {
    s.rules = [{ type: 'required_status_checks' }]
    s.required = [{ name: 'test', bucket: 'pass', state: 'SUCCESS' }]
  })
  const trial = f.run(ids)
  const result = f.run(ids, ...assessment(f, trial), '--merge')
  assert.deepEqual(f.github().writes, [])
  assert.match(result.error, /cannot verify strict/i)
  f.change(s => { s.rules[0].parameters = { strict_required_status_checks_policy: false } })
  assert.deepEqual(f.run(ids).ineligible, [])
})

test('classic protection fallback preserves checks and blocks unknown strictness before the first write', t => {
  const f = fixture(t)
  const ids = [41,42]
  const review = assessment(f, f.run(ids))
  f.change(s => { s.protected = true })
  assert.match(f.run(ids, ...review, '--merge').error || '', /protection/i)
  f.change(s => {
    s.viewerRule = { requiresLinearHistory: true, requiredStatusCheckContexts: ['test'] }
    s.required = [{ name: 'test', bucket: 'pass', state: 'SUCCESS' }]
  })
  assert.deepEqual(f.run(ids, '--inspect').methods, ['squash'])
  f.plan.method = 'squash'
  const trial = f.run(ids)
  assert.match(f.run(ids, ...assessment(f, trial), '--merge').error, /strict|up-to-date/i)
  f.change(s => { s.required = [{ name: 'test', bucket: 'skipping', state: 'SKIPPED' }] })
  assert.match(f.run([41]).gaps.join(), /test was skipped/)
  assert.deepEqual(f.github().writes, [])
})

test('a definite rejection returns the PR to the sequence and requires a fresh review', t => {
  const f = fixture(t)
  const ids = [41,42]
  const review = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'rejected' })
  const result = f.run(ids, ...review, '--merge')
  assert.deepEqual(result.uncertain, [])
  assert.deepEqual(result.remaining, ids)
  assert.match(result.error, /405/)
  f.change(s => { s.fault = null })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.order, ids)
  assert.match(f.run(ids, '--resume', ...review, '--merge').error, /stale/i)
  assert.equal(f.github().writes.length, 1)
  assert.deepEqual(f.run(ids, '--resume', ...assessment(f, resumed), '--merge').confirmed, ids)
})

test('a pending record surfaces before checks and an unresolved attempt allows only rehearsal', t => {
  const f = fixture(t)
  const ids = [41,42]
  const review = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'offline' })
  const attempt = f.run(ids, ...review, '--merge')
  for (const args of [[], ['--inspect']]) {
    const report = f.run(ids, ...args)
    assert.equal(report.record, attempt.record)
    assert.match(report.error, /--resume/)
    assert.deepEqual(report.checks, [])
  }
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.uncertain, [41])
  assert.deepEqual(resumed.steps.map(s => s.pr), ids)
  assert.match(resumed.gaps.join(), /uncertain/i)
  assert.match(f.run(ids, '--resume', ...assessment(f, resumed), '--merge').error, /uncertain/i)
  assert.equal(f.github().writes.length, 1)
})

test('resume reconciles externally merged and closed PRs beyond the attempted prefix', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 44: { d: 'd' } })
  const ids = [41,42,43,44]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'lost' })
  const first = f.run(ids, ...args, '--merge')
  const tree = f.git('merge-tree', '--write-tree', 'main', 'topic-43')
  const oid = f.git('commit-tree', tree, '-p', 'main', '-p', 'topic-43', '-m', 'landed elsewhere')
  f.git('update-ref', 'refs/heads/main', oid)
  f.change(s => {
    Object.assign(s.prs[43], { state: 'MERGED', mergeCommit: { oid } })
    s.prs[44].state = 'CLOSED'
    s.fault = null
  })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.landedOutsideRun, [43])
  assert.deepEqual(resumed.closed, [44])
  assert.deepEqual(resumed.order, [42])
  assert.deepEqual(resumed.confirmed, [41,43])
  const final = f.run(ids, '--resume', ...assessment(f, resumed), '--merge')
  assert.deepEqual(final.confirmed, [41,42,43])
  assert.deepEqual(f.github().writes.map(w => w.number), [41,42])
  assert.equal(existsSync(first.record), false)
})

test('target advance after the last matching merge is reported without a stranded record', t => {
  const f = fixture(t)
  const args = assessment(f, f.run([41]))
  f.change(s => { s.fault = 'drift' })
  const final = f.run([41], ...args, '--merge')
  assert.deepEqual(final.confirmed, [41])
  assert.equal(final.error, undefined)
  assert.match(final.warnings.join(), /target/i)
  assert.deepEqual(final.remaining, [])
  assert.equal(existsSync(final.record), false)
})

test('resume warns when the target advanced after the last lost response', t => {
  const f = fixture(t)
  const args = assessment(f, f.run([41]))
  f.change(s => { s.fault = 'lost' })
  assert.deepEqual(f.run([41], ...args, '--merge').uncertain, [41])
  const next = f.git('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'later work')
  f.git('update-ref', 'refs/heads/main', next)
  const resumed = f.run([41], '--resume', '--inspect')
  assert.deepEqual(resumed.confirmed, [41])
  assert.match(resumed.warnings.join(), /target advanced/i)
  assert.equal(existsSync(resumed.record), false)
  assert.equal(f.github().writes.length, 1)
})

test('delayed confirmation and transient UNKNOWN trigger read retries without repeating a write', t => {
  const f = fixture(t)
  const ids = [41,42]
  const review = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'lag' })
  const final = f.run(ids, ...review, '--merge')
  assert.deepEqual(final.confirmed, ids)
  assert.equal(f.github().recomputed, true)
  assert.deepEqual(f.github().writes.map(w => w.number), ids)
})

test('persistent UNKNOWN still blocks every later write', t => {
  const f = fixture(t)
  const ids = [41,42]
  const review = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'unknown' })
  const stopped = f.run(ids, ...review, '--merge')
  assert.match(stopped.error, /UNKNOWN/)
  assert.deepEqual(stopped.confirmed, [41])
  assert.equal(f.github().writes.length, 1)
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
  const report = f.run([41], '--merge')
  assert.match(report.error, /cancelled/i)
  const root = f.git('rev-parse', '--path-format=absolute', '--git-common-dir')
  assert.equal(existsSync(join(root, 'merge-prs.json.lock')), false)
  assert.deepEqual(f.github().writes, [])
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

test('reports every invalid selection and missing prerequisite in one pass', t => {
  const f = fixture(t)
  f.change(s => {
    s.prs[41].isDraft = true
    s.prs[42].state = 'CLOSED'
  })
  f.plan.dependencies = [{ pr: 41, needs: 45, reason: 'schema' }, { pr: 42, needs: 46, reason: 'docs' }]
  for (const mode of ['--inspect', '--merge']) {
    const result = f.run([41,42,99], mode)
    for (const id of [41,42,99,45,46]) assert.ok(result.error.includes('#' + id), result.error)
    assertStopped(f, result)
  }
})

test('orders prerequisites, checks each state and preserves the original checkout without writes', t => {
  const f = fixture(t)
  f.plan.dependencies = [{ pr: 42, needs: 41, reason: 'caller needs API' }]
  const report = f.run([42, 41])
  assert.deepEqual(report.order, [41, 42], JSON.stringify(report))
  assert.match(JSON.stringify(report.dependencies), /caller needs API/)
  assert.equal(report.target, f.base)
  assert.equal(report.heads['42'], f.github().prs[42].headRefOid)
  assert.deepEqual(report.steps.map(s => s.status), ['clean', 'clean'])
  assert.deepEqual(report.checks.map(c => [c.pr, c.phase, c.status]),
    [[41, 'intermediate', 'passed'], [42, 'full', 'passed']])
  assert.ok(report.reviewId)
  assert.equal(report.verified, false)
  assert.deepEqual(f.github().writes, [])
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
  const blocked = f.run([41,42,43,44], ...assessment(f, report), '--merge')
  assert.equal(blocked.verified, false)
  assert.deepEqual(f.github().writes, [])
})

test('keeps failed intermediate evidence when a later PR repairs it and can try an alternative', t => {
  const f = fixture(t)
  f.plan.intermediate = [{ argv: ['node', '-e', "require('fs').accessSync('api')"] }]
  const bad = f.run([42, 41])
  assert.deepEqual(bad.checks.map(c => c.status), ['failed', 'passed'])
  assert.equal(bad.verified, false)
  assert.equal(f.run([42,41], ...assessment(f, bad), '--merge').verified, false)
  assert.deepEqual(f.github().writes, [])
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
  f.change(s => { s.prs[42].isDraft = true })
  assert.match(f.run([42]).error, /draft/)
  f.change(s => { s.prs[42].isDraft = false; s.prs[42].baseRefName = 'release' })
  assert.match(f.run([41,42]).error, /target/)
  assert.deepEqual(f.github().writes, [])
})

function assessment(f, report, extra = {}) {
  const path = join(f.dir, 'review.json')
  save(path, { reviewId: report.reviewId, standards: 'Met', spec: 'Meets both PRs',
    interactions: 'Caller uses the new API', blockers: [], ...extra })
  return ['--review', path]
}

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
  assert.match(f.run([41,42], ...args, '--merge').error, /stale/i)
  assert.deepEqual(f.github().writes, [])
})

test('--quick-review accepts a check against the PR descriptions and reports what it leaves out', t => {
  const f = fixture(t)
  const ids = [41,42]
  const trial = f.run(ids, '--quick-review')
  const quick = { standards: undefined, interactions: undefined }
  assert.match(f.run(ids, ...assessment(f, trial, quick), '--merge').error, /combined review/)
  assert.match(f.run(ids, '--quick-review', ...assessment(f, trial, { ...quick, spec: ' ' }), '--merge').error, /description/)
  const blocked = f.run(ids, '--quick-review', ...assessment(f, trial, { ...quick, blockers: ['#42 lacks the caller'] }), '--merge')
  assert.equal(blocked.verified, false)
  assert.deepEqual(f.github().writes, [])
  const result = f.run(ids, '--quick-review', ...assessment(f, trial, quick), '--merge')
  assert.deepEqual(result.confirmed, ids, JSON.stringify(result))
  assert.deepEqual(result.notReviewed, ['standards', 'interactions'])
})

test('combined failures and unconfirmed coverage reductions prevent execution', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node', '-e', "const fs=require('fs');if(fs.existsSync('api') && fs.existsSync('caller'))process.exit(1)"] }]
  const failed = f.run([41,42])
  assert.equal(failed.checks.at(-1).status, 'failed')
  assert.equal(f.run([41,42], ...assessment(f, failed), '--merge').verified, false)
  f.plan.full = f.plan.intermediate
  const passed = f.run([41,42])
  const reduced = f.run([41,42], ...assessment(f, passed, { coverage: { reason: 'missing' } }), '--merge')
  assert.equal(reduced.verified, false)
  const explained = f.run([41,42], ...assessment(f, passed, { coverage: { reason: 'PR removes obsolete feature', justified: true } }))
  assert.equal(explained.verified, true)
  assert.deepEqual(f.github().writes, [])
})

for (const method of ['merge','squash']) {
  test('executes a verified batch sequentially with ' + method, t => {
    const f = fixture(t)
    f.plan.method = method
    f.plan.full[0].inputs = 'tree'
    const numbers = [41,42]
    const args = assessment(f, f.run(numbers))
    const result = f.run(numbers, ...args, '--merge')
    assert.deepEqual(result.confirmed, numbers, JSON.stringify(result))
    const { writes, prs } = f.github()
    assert.deepEqual(writes.map(w => w.number), numbers)
    assert.equal(writes[1].previousConfirmed, 41)
    assert.equal(writes[1].base, prs[41].mergeCommit.oid)
    assert.equal(writes[1].sha, prs[42].headRefOid)
    assert.equal(writes[1].method, method)
    assert.equal(result.checks.at(-1).reused, true)
    assert.equal(result.revalidations[0].passed, true)
    assert.equal(existsSync(result.record), false)
  })
}

test('refuses predictable partial execution, including strict protection, indirect merges and queues', t => {
  const f = fixture(t)
  const ids = [41,42]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.protection = { requiresStatusChecks: true, requiresStrictStatusChecks: true } })
  assert.match(JSON.stringify(f.run(ids, ...args, '--merge')), /strict/i)
  f.change(s => { s.protection = null; s.rules = [{ type: 'merge_queue' }] })
  assert.match(JSON.stringify(f.run(ids, ...args, '--merge')), /queue/i)
  f.change(s => { s.rules = []; s.prs[45] = { ...s.prs[41], number: 45 } })
  assert.match(JSON.stringify(f.run(ids, ...args, '--merge')), /indirect.*45/i)
  assert.deepEqual(f.github().writes, [])
})

for (const fault of ['drift','revoked','push','offline']) {
  test('stops writes after ' + fault, t => {
    const f = fixture(t)
    const ids = [41,42]
    const args = assessment(f, f.run(ids))
    f.change(s => { s.fault = fault })
    const result = f.run(ids, ...args, '--merge')
    assert.equal(f.github().writes.length, 1, JSON.stringify(result))
    assert.ok(existsSync(result.record))
    const saved = JSON.parse(read(result.record))
    assert.equal(saved.target, f.base)
    assert.equal(saved.heads[42], result.heads[42])
    if (fault === 'offline') {
      assert.deepEqual(result.uncertain, [41])
      assert.deepEqual(result.remaining, [42])
      const retry = f.run(ids, '--resume', ...args, '--merge')
      assert.deepEqual(retry.uncertain, [41])
      assert.equal(f.github().writes.length, 1)
    } else {
      assert.deepEqual(result.confirmed, [41])
      assert.deepEqual(result.remaining, [42])
    }
  })
}

test('reconciles lost responses and requires a fresh review and authorization on resume', t => {
  const f = fixture(t)
  const ids = [41,42]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'lost' })
  const result = f.run(ids, ...args, '--merge')
  assert.deepEqual(result.uncertain, [41], JSON.stringify(result))
  f.change(s => { s.fault = null })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.confirmed, [41])
  assert.deepEqual(resumed.order, [42])
  assert.equal(f.github().writes.length, 1)
  assert.match(f.run(ids, ...args, '--resume', '--merge').error, /stale/i)
  const final = f.run(ids, '--resume', ...assessment(f, resumed), '--merge')
  assert.deepEqual(final.confirmed, ids)
  assert.equal(existsSync(result.record), false)
  assert.deepEqual(f.github().writes.map(w => w.number), ids)
})

function failedCI(f, check) {
  f.change(s => {
    s.prs[41].mergeStateStatus = 'UNSTABLE'
    s.prs[41].statusCheckRollup = [check]
  })
}

function confirmExternalCI(f, report, reason) {
  return assessment(f, report, { externalCI: [{ id: report.ci[0].id, reason, confirmed: true }] })
}

test('external CI needs evidence and confirmation, and never overrides a required failure', t => {
  const f = fixture(t)
  const ids = [41]
  failedCI(f, { name: 'linux', status: 'COMPLETED', conclusion: 'FAILURE',
    detailsUrl: 'https://ci.example/1', completedAt: '2026-01-01T00:00:00Z' })
  const result = f.run(ids)
  assert.equal(result.ci.length, 1)
  assert.ok(result.ci[0].id)
  f.run(ids, ...assessment(f, result), '--merge')
  assert.deepEqual(f.github().writes, [])
  const args = confirmExternalCI(f, result, 'Quota exhausted')
  f.change(s => { s.prs[41].mergeStateStatus = 'BLOCKED' })
  f.run(ids, ...args, '--merge')
  assert.deepEqual(f.github().writes, [])
  f.change(s => { s.prs[41].mergeStateStatus = 'UNSTABLE' })
  assert.deepEqual(f.run(ids, ...args, '--merge').confirmed, ids)
})

test('inspects before running code and rejects stale inputs before checks', t => {
  const f = fixture(t)
  const snapshot = f.run([41], '--inspect')
  assert.deepEqual(snapshot.checks, [])
  assert.equal(snapshot.pins.target, f.base)
  f.plan.pins = { ...snapshot.pins, target: '0'.repeat(40) }
  const result = f.run([41])
  assert.match(result.error, /stale/i)
  assert.deepEqual(result.checks, [])
})

test('rejects a stale suggested order even for Git trials without checks', t => {
  const f = fixture(t)
  const ids = [41,42]
  f.plan.pins = f.run(ids, '--inspect').pins
  f.plan.priority = [42,41]
  f.plan.reason = 'earlier suggestion'
  delete f.plan.intermediate
  delete f.plan.full
  const next = f.git('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'later work')
  f.git('update-ref', 'refs/heads/main', next)
  const result = f.run(ids)
  assert.match(result.error, /stale/i)
  assertStopped(f, result)
})

test('cancelling a check cleans up the trial without writing', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node','-e',"process.kill(process.ppid, 'SIGTERM'); setTimeout(()=>{}, 4000)"] }]
  const result = f.run([41], '--merge')
  assert.match(result.error, /cancelled/i)
  assert.deepEqual(result.steps.map(s => s.pr), [41])
  assert.deepEqual(f.github().writes, [])
})

test('declines inherited Git paths before modifying a checkout', t => {
  const f = fixture(t)
  f.env.GIT_INDEX_FILE = join(f.dir, 'unrelated-index')
  const report = f.run([41])
  assert.match(report.error, /GIT_INDEX_FILE/)
  assert.equal(existsSync(f.env.GIT_INDEX_FILE), false)
})

test('requires confirmation of an alternative order', t => {
  const f = fixture(t)
  f.plan.priority = [42,41]
  f.plan.reason = 'trial'
  const result = f.run([41,42])
  assert.match(f.run([41,42], ...assessment(f, result), '--merge').error, /confirm/i)
  assert.deepEqual(f.github().writes, [])
})

test('supports repos with no review rule and rejects missing verification', t => {
  const f = fixture(t)
  f.change(s => { s.prs[41].reviewDecision = '' })
  const first = f.run([41], '--merge')
  assert.deepEqual(f.github().writes, [])
  assert.equal(first.verified, false)
  const approved = f.run([41], ...assessment(f, first), '--merge')
  assert.deepEqual(approved.confirmed, [41], JSON.stringify(approved))
})

test('revalidation catches a history-dependent failure after a successful first merge', t => {
  const f = fixture(t)
  f.plan.full = [{ argv: ['node', '-e',
    "const log=require('node:child_process').execFileSync('git',['log','--format=%s'],{encoding:'utf8'}); if(log.includes('land')) process.exit(1)"] }]
  const ids = [41,42]
  const reviewed = f.run(ids)
  const result = f.run(ids, ...assessment(f, reviewed), '--merge')
  assert.deepEqual(result.confirmed, [41], JSON.stringify(result))
  assert.equal(result.revalidations[0].passed, false)
  assert.equal(result.verified, false)
  assert.deepEqual(result.remaining, [42])
  assert.equal(f.github().writes.length, 1)
  assert.equal(existsSync(result.record), true)
  f.run(ids, '--discard')
  assert.equal(existsSync(result.record), false)
})

test('declines a required CI failure despite external evidence', t => {
  const f = fixture(t)
  const ids = [41]
  f.change(s => {
    s.protection = { requiresStatusChecks: true }
    s.required = [{ name: 'linux', bucket: 'fail' }]
  })
  failedCI(f, { name: 'linux', conclusion: 'FAILURE',
    detailsUrl: 'https://ci.example/2', completedAt: '2026-01-01T00:00:00Z' })
  const report = f.run(ids)
  const args = confirmExternalCI(f, report, 'Quota exhausted')
  const blocked = f.run(ids, ...args, '--merge')
  assert.match(blocked.error, /required checks/i)
  f.change(s => { s.required = [] })
  assert.match(f.run(ids, ...args, '--merge').error, /required checks/i)
  assert.deepEqual(f.github().writes, [])
  f.change(s => { s.required = [{ name: 'unit', bucket: 'pass' }] })
  assert.deepEqual(f.run(ids, ...args, '--merge').confirmed, ids)
})

test('a later CI failure cannot inherit consent for a previous quota failure', t => {
  const f = fixture(t)
  failedCI(f, { context: 'build', state: 'FAILURE',
    targetUrl: 'https://ci.example', startedAt: '2026-01-01T00:00:00Z' })
  const report = f.run([41])
  const args = confirmExternalCI(f, report, 'quota')
  f.change(s => { s.prs[41].statusCheckRollup[0].startedAt = '2026-01-01T01:00:00Z' })
  const next = f.run([41], ...args, '--merge')
  assert.notEqual(next.ci[0].id, report.ci[0].id)
  assert.deepEqual(f.github().writes, [])
})

test('a malformed priority cannot omit a selected PR', t => {
  const f = fixture(t, { 1: { a: '1' }, 11: { b: '2' } })
  f.plan.priority = '11'
  f.plan.reason = 'invalid input'
  f.plan.method = 'squash'
  f.plan.dependencies = [{ pr: 1, needs: 11, reason: 'depends on #11' }]
  assert.match(f.run([1,11]).error, /priority/i)
})

test('recovery reports an earlier merge removed from the remote target as uncertain', t => {
  const f = fixture(t)
  const ids = [41,42]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'revoked' })
  assert.deepEqual(f.run(ids, ...args, '--merge').confirmed, [41])
  f.git('update-ref', 'refs/heads/main', f.base)
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.confirmed, [])
  assert.deepEqual(resumed.uncertain, [41])
  assert.deepEqual(resumed.remaining, [42])
  assert.equal(f.github().writes.length, 1)
})

test('prevents a second invocation from recovering an active merge', t => {
  const f = fixture(t)
  const ids = [41,42]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.concurrent = script })
  const result = f.run(ids, ...args, '--merge')
  assert.match(f.github().second.error, /active execution/i)
  assert.deepEqual(result.confirmed, ids)
  assert.deepEqual(f.github().writes.map(w => w.number), ids)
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

test('stops if an approval disappears between review and execution without a review rule', t => {
  const f = fixture(t)
  const args = assessment(f, f.run([41]))
  f.change(s => { s.prs[41].reviewDecision = '' })
  const result = f.run([41], ...args, '--merge')
  assert.deepEqual(f.github().writes, [])
  assert.match(result.error, /stale|approval/i)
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
  f.change(s => { s.prs[42].headRefOid = head })
}

for (const source of ['declared', 'inferred']) {
  test('requires confirmation when ' + source + ' prerequisites change the effective order', t => {
    const f = fixture(t)
    callerNeedsApi(f, source)
    const ids = [42,41]
    const result = f.run(ids)
    assert.deepEqual(result.order, [41,42])
    const blocked = f.run(ids, ...assessment(f, result), '--merge')
    assert.deepEqual(f.github().writes, [])
    assert.match(blocked.error, /confirm/i)
    const args = assessment(f, result, { orderConfirmed: true })
    assert.deepEqual(f.run(ids, ...args, '--merge').confirmed, [41,42])
  })
}

test('uses the saved sequence on resume after an approved reorder', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  const ids = [41,43,42]
  f.plan.dependencies = [{ pr: 43, needs: 42, reason: 'requires b' }]
  const args = assessment(f, f.run(ids), { orderConfirmed: true })
  f.change(s => { s.fault = 'lost' })
  assert.deepEqual(f.run(ids, ...args, '--merge').uncertain, [41])
  f.change(s => { s.fault = null })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.order, [42,43])
  const final = f.run(ids, '--resume', ...assessment(f, resumed), '--merge')
  assert.deepEqual(final.confirmed, [41,42,43])
})

test('refreshes rules, reviews and CI evidence after local checks', t => {
  const f = fixture(t)
  const state = f.github()
  state.prs[41].reviewDecision = 'CHANGES_REQUESTED'
  state.prs[41].statusCheckRollup = [{ name: 'build', conclusion: 'FAILURE' }]
  state.rules = [{ type: 'merge_queue' }]
  f.plan.full = [{ argv: ['node', '-e', "require('fs').writeFileSync(process.argv[1], process.argv[2])",
    join(f.dir, 'github.json'), JSON.stringify(state)] }]
  const result = f.run([41])
  assert.equal(result.reviews[41], 'CHANGES_REQUESTED')
  assert.equal(result.ci[0].name, 'build')
  assert.match(result.ineligible.join(), /queue/)
  assert.match(result.ineligible.join(), /approval/)
  assert.deepEqual(f.github().writes, [])
})

test('the same head on an unrelated target does not cause an indirect merge', t => {
  const f = fixture(t)
  f.change(s => { s.prs[99] = { ...s.prs[41], number: 99, baseRefName: 'release' } })
  const args = assessment(f, f.run([41]))
  assert.deepEqual(f.run([41], ...args, '--merge').confirmed, [41])
  assert.equal(f.github().prs[99].state, 'OPEN')
})

test('reports skipped jobs separately from GitHub eligibility and blocks missing mandatory coverage', t => {
  const f = fixture(t)
  f.change(s => { s.prs[41].statusCheckRollup = [
    { name: 'browser', conclusion: 'SKIPPED', description: 'No runner available' },
    { name: 'lint', conclusion: 'SKIPPED' }] })
  const trial = f.run([41])
  assert.deepEqual(trial.ci.map(c => [c.name, c.state, c.reason]),
    [['browser', 'SKIPPED', 'No runner available'], ['lint', 'SKIPPED', 'Reason unknown']])
  const args = assessment(f, trial)
  const optional = f.run([41], ...args)
  assert.deepEqual(optional.ineligible, [])
  assert.equal(optional.verified, true)
  f.change(s => {
    s.protection = { requiresStatusChecks: true }
    s.required = [{ name: 'browser', bucket: 'skipping' }]
  })
  const mandatory = f.run([41], ...args, '--merge')
  assert.deepEqual(mandatory.ineligible, [])
  assert.equal(mandatory.verified, false)
  assert.match(mandatory.gaps.join(), /browser/)
  assert.deepEqual(f.github().writes, [])
})

test('preflight retains the reason when a required job becomes skipped just before a write', t => {
  const f = fixture(t)
  const args = assessment(f, f.run([41]))
  f.change(s => {
    s.protection = { requiresStatusChecks: true }
    s.required = [{ name: 'browser', bucket: 'pass' }]
    s.skipBeforeWrite = 'browser'
  })
  const result = f.run([41], ...args, '--merge')
  assert.deepEqual(f.github().writes, [])
  assert.equal(result.verified, false)
  assert.deepEqual(result.ineligible, [])
  assert.match(result.gaps.join(), /browser/)
  assert.equal(result.ci[0].reason, 'Runner unavailable')
})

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
  const result = f.run(ids, ...assessment(f, trial), '--merge')
  assert.equal(result.verified, false)
  assert.deepEqual(f.github().writes, [])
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
  const blocked = f.run(ids, ...args, '--merge')
  assert.equal(blocked.verified, false)
  assert.match(blocked.review.interactions, /#41 routes.json removes \/v1.*#42 client.json/)
  assert.deepEqual(blocked.review.blockers, blockers)
  assert.deepEqual(f.github().writes, [])
})

test('reports a concurrent landing as confirmed and stops for a fresh rehearsal', t => {
  const f = fixture(t)
  const ids = [41,42]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'before-merge' })
  const result = f.run(ids, ...args, '--merge')
  assert.deepEqual(result.confirmed, [41])
  assert.match(result.error, /drift|unexpected/i)
  assert.deepEqual(result.remaining, [42])
  f.change(s => { s.fault = null })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.confirmed, [41])
  assert.deepEqual(resumed.order, [42])
  assert.match(resumed.mismatches.join(), /#41/)
  assert.equal(f.github().writes.length, 1)
  assert.deepEqual(f.run(ids, '--resume', ...assessment(f, resumed), '--merge').confirmed, ids)
})

test('discard does not claim old confirmations as current', t => {
  const f = fixture(t)
  const ids = [41,42]
  const args = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'revoked' })
  const result = f.run(ids, ...args, '--merge')
  assert.deepEqual(result.confirmed, [41])
  f.git('update-ref', 'refs/heads/main', f.base)
  const discarded = f.run(ids, '--discard')
  assert.equal(discarded.discarded, true)
  assert.deepEqual(discarded.confirmed, [])
  assert.deepEqual(discarded.uncertain, [41])
  assert.equal(existsSync(result.record), false)
  assert.equal(f.github().writes.length, 1)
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
  const result = f.run([41], ...args, '--merge')
  assert.match(result.error, /interrupted publication/)
  assert.deepEqual(f.github().writes, [])
  const common = f.git('rev-parse', '--path-format=absolute', '--git-common-dir')
  assert.deepEqual(readdirSync(common).filter(name => name.startsWith('merge-prs.json')), [])
  delete f.env.NODE_OPTIONS
  writeFileSync(join(common, 'merge-prs.json.tmp'), '{')
  assert.deepEqual(f.run([41], ...args, '--merge').confirmed, [41])
  assert.equal(existsSync(join(common, 'merge-prs.json.tmp')), false)
})

test('--in-order merges exactly the typed order without an order confirmation', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  const ids = [43,41,42]
  f.plan.dependencies = [{ pr: 42, needs: 41, reason: 'requires a' }]
  const trial = f.run(ids, '--in-order')
  assert.deepEqual(trial.order, ids, JSON.stringify(trial))
  const result = f.run(ids, '--in-order', ...assessment(f, trial), '--merge')
  assert.deepEqual(result.confirmed, ids, JSON.stringify(result))
  assert.deepEqual(f.github().writes.map(w => w.number), ids)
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
    const blocked = f.run(ids, '--in-order', ...assessment(f, trial, { orderConfirmed: true }), '--merge')
    assert.equal(blocked.verified, false)
    assert.deepEqual(f.github().writes, [])
  })
}

test('--in-order reports a dependency cycle, which no order can satisfy', t => {
  const f = fixture(t)
  f.plan.dependencies = [{ pr: 41, needs: 42, reason: 'schema' }, { pr: 42, needs: 41, reason: 'caller' }]
  const result = f.run([41,42], '--in-order', '--merge')
  assert.match(result.error, /cycle among PRs 41, 42/)
  assert.deepEqual(f.github().writes, [])
})

test('--in-order refuses an alternative order from the plan', t => {
  const f = fixture(t)
  f.plan.priority = [42,41]
  f.plan.reason = 'trial'
  const result = f.run([41,42], '--in-order')
  assert.match(result.error, /--in-order.*priority/)
  assert.deepEqual(result.steps, [])
})

test('resume keeps a fixed order without the flag and explains when it no longer works', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  const ids = [43,42,41]
  const args = assessment(f, f.run(ids, '--in-order'))
  f.change(s => { s.fault = 'lost' })
  assert.deepEqual(f.run(ids, '--in-order', ...args, '--merge').uncertain, [43])
  f.change(s => { s.fault = null })
  f.plan.dependencies = [{ pr: 42, needs: 41, reason: 'now requires a' }]
  const broken = f.run(ids, '--resume')
  assert.deepEqual(broken.order, [42,41], JSON.stringify(broken))
  assert.match(broken.gaps.join(), /#42 needs #41.*abandon/i)
  assert.match(f.run(ids, '--resume', ...assessment(f, broken), '--merge').error, /verification/i)
  assert.equal(f.github().writes.length, 1)
  f.plan.dependencies = []
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.order, [42,41])
  assert.deepEqual(f.run(ids, '--resume', ...assessment(f, resumed), '--merge').confirmed, ids)
})

function stackOn(f, upper, lower) {
  f.change(s => { s.prs[upper].baseRefName = 'topic-' + lower })
}

function assertStopped(f, result) {
  assert.deepEqual(result.steps, [])
  assert.deepEqual(result.checks, [])
  assert.deepEqual(f.github().writes, [])
}

test('stops at a linked stack, names unselected PRs and separates the rest of the batch', t => {
  const f = fixture(t, { 40: { z: 'z' }, 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' }, 44: { d: 'd' } })
  stackOn(f, 42, 41)
  stackOn(f, 43, 42)
  f.change(s => { s.stacks = [{ number: 7, baseRefName: 'main', prs: [41,42,43] }] })
  for (const args of [['--inspect'], [], ['--in-order', '--merge']]) {
    const result = f.run([44,42,40], ...args)
    assert.deepEqual(result.stacks, [{ prs: [41,42,43], target: 'main', linked: 7, unselected: [41,43] }], JSON.stringify(result))
    assert.deepEqual(result.outsideStacks, [44,40])
    assert.match(result.error, /#41 \(not selected\), #42, #43 \(not selected\)/)
    assert.match(result.error, /gh stack merge 42/)
    assert.match(result.error, /rerun with #44, #40/i)
    assert.doesNotMatch(result.error, /stack link|incompatible/)
    assertStopped(f, result)
  }
})

test('reports a cycle of target branches without suggesting stack commands', t => {
  const f = fixture(t)
  stackOn(f, 41, 42)
  stackOn(f, 42, 41)
  const result = f.run([41,42], '--inspect')
  assert.match(result.error, /cycle/i)
  assert.match(result.error, /#41/)
  assert.match(result.error, /#42/)
  assert.doesNotMatch(result.error, /gh stack/)
  assertStopped(f, result)
})

test('recognizes an unlinked stack from the target branches and asks to link it first', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  stackOn(f, 42, 41)
  stackOn(f, 43, 42)
  const result = f.run([43,42], '--inspect')
  assert.deepEqual(result.stacks, [{ prs: [41,42,43], target: 'main', linked: null, unselected: [41] }], JSON.stringify(result))
  assert.deepEqual(result.outsideStacks, [])
  assert.match(result.error, /gh stack link --base main 41 42 43.*gh stack merge 43/)
  assert.doesNotMatch(result.error, /rerun|incompatible/i)
  assertStopped(f, result)
  f.change(s => { s.prs[43].fork = 'contributor/demo' })
  const fork = f.run([43], '--inspect')
  assert.match(fork.error, /#43 comes from a fork/)
  assert.doesNotMatch(fork.error, /gh stack/)
  assertStopped(f, fork)
})

test('a release PR or a finished stack does not turn independent PRs into a stack', t => {
  const f = fixture(t)
  f.change(s => {
    s.prs[90] = { ...s.prs[41], number: 90, headRefName: 'main', baseRefName: 'production' }
    s.prs[40] = { ...s.prs[41], number: 40, state: 'MERGED' }
    s.stacks = [{ number: 7, baseRefName: 'main', prs: [40,41] }]
  })
  assert.equal(f.run([41,42], '--inspect').error, undefined)
  f.git('branch', 'develop', 'main')
  f.change(s => {
    s.stacks = []
    s.prs[90].headRefName = 'develop'
    s.prs[41].baseRefName = s.prs[42].baseRefName = 'develop'
    s.protectedBranches = ['develop']
  })
  const result = f.run([41,42], '--inspect')
  assert.equal(result.error, undefined)
  assert.equal(result.branch, 'develop')
})

test('a suggested order needs confirmation even when it matches the typed order, but not again on resume', t => {
  const f = fixture(t)
  const ids = [41,42]
  f.plan.priority = ids
  f.plan.reason = 'API before caller'
  const trial = f.run(ids)
  assert.equal(trial.orderChanged, false)
  const blocked = f.run(ids, ...assessment(f, trial), '--merge')
  assert.match(blocked.error || '', /confirm.*order/i)
  assert.deepEqual(f.github().writes, [])
  f.change(s => { s.fault = 'rejected' })
  f.run(ids, ...assessment(f, trial, { orderConfirmed: true }), '--merge')
  f.change(s => { s.fault = null })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(f.run(ids, '--resume', ...assessment(f, resumed), '--merge').confirmed, ids)
})

test('a protected branch still forms a stack with a selected PR, and warns when that PR is not selected', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  stackOn(f, 42, 41)
  f.git('branch', '-f', 'topic-41', 'main')
  f.change(s => { s.protectedBranches = ['topic-41']; s.prs[43].state = 'CLOSED' })
  const both = f.run([41,42,43], '--inspect')
  assert.deepEqual(both.stacks?.map(s => s.prs), [[41,42]], JSON.stringify(both))
  assert.doesNotMatch(both.error, /incompatible/)
  // Advice to rerun with a closed PR would only fail again.
  assert.deepEqual(both.outsideStacks, [])
  assert.doesNotMatch(both.error, /rerun/)
  const alone = f.run([42], '--inspect')
  assert.equal(alone.error, undefined)
  assert.match(alone.warnings.join(), /topic-41.*#41/)
})

function changeDuringChecks(f, change) {
  const state = f.github()
  change(state)
  // The last local check runs after inspection and before the first merge request.
  f.plan.full = [{ argv: ['node', '-e', "require('fs').writeFileSync(process.argv[1], process.argv[2])",
    join(f.dir, 'github.json'), JSON.stringify(state)] }]
}

test('stops when an unselected PR creates an unlinked stack during checks', t => {
  const f = fixture(t)
  f.change(s => { s.defaultBranch = 'trunk' })
  changeDuringChecks(f, s => {
    s.prs[90] = { ...s.prs[41], number: 90, headRefName: 'main', baseRefName: 'trunk', headRefOid: f.base }
  })
  const trial = f.run([41])
  f.change(s => { delete s.prs[90] })
  const result = f.run([41], ...assessment(f, trial), '--merge')
  assert.deepEqual(f.github().writes, [])
  assert.match(trial.ineligible.join(), /#41.*stack/)
  assert.match(result.error, /stack/)
  assert.deepEqual(result.stacks[0].unselected, [90])
})

test('stops before a write when a PR joins a stack during the run', t => {
  const f = fixture(t)
  const ids = [41,42]
  changeDuringChecks(f, s => { s.stacks = [{ number: 7, baseRefName: 'main', prs: [41,42] }] })
  const trial = f.run(ids)
  assert.match(trial.ineligible.join(), /#41.*stack/)
  f.change(s => { s.stacks = [] })
  assert.match(f.run(ids, ...assessment(f, trial), '--merge').error, /stack/)
  assert.deepEqual(f.github().writes, [])
})

test('resume remembers a revision that was reviewed again after the first interruption', t => {
  const f = fixture(t, { 41: { a: 'a' }, 42: { b: 'b' }, 43: { c: 'c' } })
  const ids = [41,42,43]
  const review = assessment(f, f.run(ids))
  f.change(s => { s.fault = 'lost' })
  f.run(ids, ...review, '--merge')
  const head = f.git('commit-tree', 'topic-43^{tree}', '-p', 'topic-43', '-m', 'update')
  f.git('update-ref', 'refs/pull/43/head', head)
  f.change(s => { s.prs[43].headRefOid = head })
  const resumed = f.run(ids, '--resume')
  assert.deepEqual(resumed.changedHeads, [43])
  f.run(ids, '--resume', ...assessment(f, resumed), '--merge')
  const tree = f.git('merge-tree', '--write-tree', 'main', head)
  const oid = f.git('commit-tree', tree, '-p', 'main', '-p', head, '-m', 'landed elsewhere')
  f.git('update-ref', 'refs/heads/main', oid)
  f.change(s => { s.fault = null; Object.assign(s.prs[43], { state: 'MERGED', mergeCommit: { oid } }) })
  const final = f.run(ids, '--resume')
  assert.equal(final.error, undefined)
  assert.deepEqual(final.confirmed, ids)
})
