import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { ancestor, fetchTarget, git, requireThat, checksPassed } from './commands.mjs'
import { pull, currentPulls, readUntilSettled, target, rulesFor, eligibility, requestMerge, openPulls } from './github.mjs'
import { rehearse, sameSelection } from './rehearse.mjs'
import { findStacks, list } from './stacks.mjs'

const targetAdvanced = 'Target advanced after the final confirmed merge. Inspect the newer commits.'

function indirect(repo, report, base, order) {
  if (report.method !== 'merge') return []
  const reasons = []
  const byHead = new Map()
  for (const n of order) {
    for (const sha of git(repo, 'rev-list', report.heads[n], '^' + base).split('\n')) {
      if (!byHead.has(sha)) byHead.set(sha, n)
    }
  }
  for (const { number, head, base: targetBranch } of openPulls(report.repo)) {
    if (targetBranch.ref !== report.branch) continue
    const via = byHead.get(head.sha)
    if (via && via !== number) reasons.push(`#${via} would indirectly merge #${number}. Verify it first.`)
  }
  return reasons
}

function update(file, data) {
  // The lock protects the staging file as well as the published record.
  const temp = file + '.tmp'
  try {
    writeFileSync(temp, JSON.stringify(data), { mode: 0o600, flag: 'wx' })
    renameSync(temp, file)
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
  }
}

// The commit that put this revision of a PR on the target, if GitHub and the target history agree.
function landedCommit(local, pr, branch, head, tip) {
  const oid = pr.mergeCommit?.oid
  return pr.state === 'MERGED' && pr.baseRefName === branch && pr.headRefOid === head &&
    /^[0-9a-f]{40}$/.test(oid) && ancestor(local, oid, tip) ? oid : undefined
}

function confirm(local, record, attempt, tip, expected, pr = pull(record.repo, attempt.pr)) {
  if (!expected && pr.state === 'OPEN') return
  const oid = landedCommit(local, pr, record.branch, attempt.head, tip)
  requireThat(oid && (!expected || oid === expected), `Uncertain outcome for #${attempt.pr}`)
  const parents = record.method === 'merge' ? [attempt.base, attempt.head] : [attempt.base]
  // A confirmed landing and a match to the rehearsal are separate facts.
  attempt.oid = oid
  attempt.mismatch = git(local, 'show', '-s', '--format=%T %P', oid) !== [attempt.tree, ...parents].join(' ')
}

function summarize(report, record) {
  const landed = new Set(record.attempts.filter(a => a.oid).map(a => a.pr))
  report.confirmed = record.order.filter(n => landed.has(n) || report.landedOutsideRun.includes(n))
  report.mismatches = record.attempts.filter(a => a.oid && a.mismatch)
    .map(a => `Unexpected contents or history for #${a.pr}. Inspect the target.`)
  report.uncertain = record.attempts.filter(a => !a.oid).map(a => a.pr)
  report.remaining = record.order.filter(n => !report.confirmed.includes(n) &&
    !report.uncertain.includes(n) && !report.closed.includes(n))
}

function recordPath() {
  return join(git('.', 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'merge-prs.json')
}

// Serialize all record changes across linked worktrees, including recovery and discard.
export function lockExecution(report) {
  const lock = recordPath() + '.lock'
  try {
    writeFileSync(lock, String(process.pid), { mode: 0o600, flag: 'wx' })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    throw Error(`Check for an active execution before recovery. Lock: ${lock}`)
  }
  return () => {
    try { unlinkSync(lock) }
    catch (error) { report.cleanup.push({ path: lock, error: error.message }) }
  }
}

export function recover(report, numbers, options, local, url) {
  const file = recordPath()
  // Only a lock holder may remove staging left by a hard interruption.
  if ((options.resume || options.merge || options.discard) && existsSync(file + '.tmp')) unlinkSync(file + '.tmp')
  if (!options.resume && !options.discard) {
    if (existsSync(file)) {
      report.record = file
      throw Error('Execution record exists. Use --resume or explicitly --discard.')
    }
    return
  }
  requireThat(existsSync(file), 'No execution record')
  const record = JSON.parse(readFileSync(file, 'utf8'))
  requireThat(record.repo === report.repo && numbers.length === record.selection.length &&
    numbers.every((n,i) => n === record.selection[i]), 'Use the original repository and selection')
  report.record = file
  requireThat(sameSelection(record.order, numbers) &&
    record.attempts.every(a => record.order.includes(a.pr)) &&
    new Set(record.attempts.map(a => a.pr)).size === record.attempts.length, 'Invalid execution record')
  // Never report previous confirmations as current without reconciliation.
  const expected = record.attempts.map(a => a.oid)
  for (const attempt of record.attempts) delete attempt.oid
  summarize(report, record)
  if (options.discard) {
    requireThat(!options.merge && !options.resume, 'Discard is a separate action')
    unlinkSync(file)
    report.discarded = true
    return
  }
  git('.', 'check-ref-format', 'refs/heads/' + record.branch)
  const tip = fetchTarget(local, url, record.branch)
  for (const [index, attempt] of record.attempts.entries()) {
    confirm(local, record, attempt, tip, expected[index])
    summarize(report, record)
  }
  // Unattempted PRs can close or land independently, even out of order.
  for (const n of report.remaining) {
    const pr = pull(record.repo, n)
    if (pr.state === 'OPEN') continue
    if (pr.state === 'CLOSED') {
      report.closed.push(n)
      continue
    }
    requireThat(landedCommit(local, pr, record.branch, record.heads[n], tip),
      `Cannot confirm the selected revision of #${n} on the target. Reconcile before continuing.`)
    report.landedOutsideRun.push(n)
  }
  summarize(report, record)
  if (report.uncertain.length) {
    report.gaps.push('Uncertain merge outcome. Rehearsal assumes open attempts did not land.')
    requireThat(!options.merge, 'Uncertain merge outcome. Resume without --merge to rehearse.')
  } else if (report.remaining.length) {
    update(file, record)
  } else {
    const last = record.attempts.at(-1)
    if (last?.oid && !last.mismatch && last.oid !== tip) report.warnings.push(targetAdvanced)
    unlinkSync(file)
  }
  return record
}

export function refreshEligibility(local, report, base, prs, review) {
  const { repo, branch } = report
  const rules = rulesFor(repo, branch)
  const selection = prs.map(p => p.number)
  const reasons = indirect(local, report, base, selection)
  const info = target(repo, branch)
  reasons.push(...eligibility(report, info, rules, prs, review))
  const stacks = findStacks(repo, prs, selection, report)
  if (stacks.length) {
    report.stacks = stacks
    for (const stack of stacks) {
      const members = stack.prs.filter(n => selection.includes(n))
      reasons.push(`${list(members)} joined a stack. Inspect the batch again`)
    }
  }
  if (info.tip !== base) reasons.push('Target drift before merge')
  report.ineligible = reasons
}

async function preflight(local, report, base, remaining, signal) {
  const prs = await currentPulls(report.repo, remaining, signal)
  refreshEligibility(local, report, base, prs, report.review)
  if (!checksPassed(report)) report.verified = false
  requireThat(report.verified, 'Full verification required before merging')
  requireThat(!report.ineligible.length, report.ineligible.join('. '))
  await setImmediate()
  signal.throwIfAborted()
}

export async function execute(ctx, numbers, previous) {
  const { local, url, report, signal } = ctx
  const { repo, branch, method, heads, order } = report
  const file = recordPath()
  const record = previous || { repo, branch, method, target: report.target, heads, selection: numbers, order, attempts: [] }
  // A resumed review covers the current revisions. Keep the earlier ones only for PRs that are done.
  record.heads = { ...record.heads, ...heads }
  let base = report.target
  let steps = report.steps
  for (const [index, pr] of order.entries()) {
    const remaining = order.slice(index)
    if (index) {
      const trial = { base, passed: false, steps: [] }
      report.revalidations.push(trial)
      steps = trial.steps
      await rehearse(ctx, base, remaining, steps)
      trial.passed = checksPassed(report) &&
        steps.every((s,i) => s.tree === report.steps[index+i].tree && s.status === 'clean')
      requireThat(trial.passed, 'Revalidation failed. Rehearse the remaining PRs again.')
    }
    await preflight(local, report, base, remaining, signal)
    record.attempts.push({ pr, base, head: heads[pr], tree: steps[0].tree })
    update(file, record)
    report.record = file
    summarize(report, record)
    const result = requestMerge(report, pr)
    if (result.rejected) {
      record.rejections ??= []
      record.rejections.push({ ...record.attempts.pop(), status: result.rejected })
      update(file, record)
      summarize(report, record)
      throw Error(`GitHub rejected #${pr} (HTTP ${result.rejected}). Use --resume and review again.`)
    }
    requireThat(result.merged === true && result.sha, `No merge confirmation for #${pr}`)
    const attempt = record.attempts.at(-1)
    const { tip, landed } = await readUntilSettled(
      () => ({ tip: fetchTarget(local, url, branch), landed: pull(repo, pr) }),
      state => state.tip === base || state.landed.state === 'OPEN' ||
        (state.landed.state === 'MERGED' && !state.landed.mergeCommit?.oid), signal)
    confirm(local, record, attempt, tip, result.sha, landed)
    update(file, record)
    summarize(report, record)
    requireThat(!attempt.mismatch, report.mismatches.at(-1))
    if (tip !== attempt.oid || target(repo, branch).tip !== tip) {
      requireThat(!report.remaining.length, 'Target drift after merge')
      // A later fast-forward is harmless only if the confirmed merge is still reachable.
      const latest = fetchTarget(local, url, branch)
      if (!ancestor(local, attempt.oid, latest)) {
        delete attempt.oid
        summarize(report, record)
        throw Error('Final merge disappeared from target history. Use --resume.')
      }
      report.warnings.push(targetAdvanced)
    }
    base = tip
  }
  unlinkSync(file)
}
