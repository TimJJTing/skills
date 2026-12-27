import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { ancestor, git, requireThat } from './commands.mjs'
import { sameSelection } from './rehearse.mjs'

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

export function previousRun(report, numbers, options) {
  const file = recordPath()
  if ((options.record || options.resume || options.discard) && existsSync(file + '.tmp')) unlinkSync(file + '.tmp')
  if (!existsSync(file)) {
    requireThat(!options.resume && !options.discard, 'No execution record')
    return
  }
  report.record = file
  requireThat(options.resume || options.discard, 'Execution record exists. Use --resume or explicitly --discard.')
  const record = JSON.parse(readFileSync(file, 'utf8'))
  requireThat(report.repo === record.repo && sameSelection(record.order, numbers) &&
    numbers.every((n, i) => n === record.selection[i]), 'Use the original repository and selection')
  report.uncertain = record.attempts.map(a => a.pr)
  if (options.discard) {
    unlinkSync(file)
    report.discarded = true
  }
  return record
}

function reachable(local, oid, tip) {
  if (!/^[0-9a-f]{40}$/.test(oid)) return false
  // A rewritten target can leave the reported commit out of the fresh fetch.
  try { return ancestor(local, oid, tip) }
  catch { return false }
}

// The agent supplies the GitHub outcome. A local handoff alone proves neither success nor failure.
export function reconcile(local, report, record, plan) {
  const { landed = {}, closed = [], rejected } = plan
  const { attempts, order } = record
  requireThat(record.branch === report.branch && record.method === report.method, 'Keep the recorded target and method')
  requireThat(Object.keys(landed).every(n => order.includes(Number(n))) &&
    closed.every(n => order.includes(n) && !landed[n] && !report.uncertain.includes(n)), 'Invalid recovery selection')
  const last = attempts.at(-1)
  if (rejected) {
    requireThat(last && last.pr === rejected.pr && !last.oid && !landed[last.pr] &&
      rejected.reviewId === last.reviewId && [405,409,'unsent'].includes(rejected.status),
      'Uncertain outcome. Supply a definite rejection for the pending attempt.')
    attempts.pop()
    report.uncertain.pop()
  }
  for (const n of order) {
    const attempt = attempts.find(a => a.pr === n)
    const oid = landed[n]
    if (!oid && !attempt?.oid && !record.landed?.[n]) continue
    const prior = attempt?.oid || record.landed?.[n]
    requireThat((!prior || prior === oid) && reachable(local, oid, report.target),
      `Uncertain outcome for #${n}. Cannot confirm the landing on the target.`)
    report.confirmed.push(n)
    if (!attempt) {
      report.landedOutsideRun.push(n)
      continue
    }
    report.uncertain = report.uncertain.filter(pr => pr !== n)
    attempt.oid = oid
    const parents = record.method === 'merge' ? [attempt.base, attempt.head] : [attempt.base]
    if (git(local, 'show', '-s', '--format=%T %P', oid) !== [attempt.tree, ...parents].join(' ')) {
      report.mismatches.push(`Unexpected contents or history for #${n}. Inspect the target.`)
    }
  }
  report.closed = closed
  report.remaining = report.remaining.filter(n => !report.uncertain.includes(n))
  if (report.uncertain.length) report.gaps.push('Uncertain merge outcome. Do not repeat the request.')
  if (report.mismatches.length) report.gaps.push('The target differs from the rehearsal. Reconcile before continuing.')
  if (last?.oid && last.oid !== report.target) report.warnings.push('Target advanced after the last confirmed merge. Inspect the newer commits.')
  if (!report.uncertain.length && !report.remaining.length && !report.mismatches.length) {
    unlinkSync(report.record)
    return
  }
  record.landed = landed
  // Keep the pending attempt until a new review replaces a definitive rejection.
  if (!rejected) update(report.record, record)
}

export function recordNext(report, numbers, previous) {
  requireThat(report.verified && !report.uncertain.length, 'Full verification required before recording an attempt')
  requireThat(!report.ineligible.length, report.ineligible.join('. '))
  const { repo, branch, method, heads, target, order, reviewId, steps } = report
  const record = previous || { repo, branch, method, selection: numbers, order, attempts: [] }
  record.heads = { ...record.heads, ...heads }
  record.trees = Object.fromEntries(steps.map(s => [s.pr, s.tree]))
  const pr = order[0]
  const next = { pr, base: target, head: heads[pr], tree: steps[0].tree, reviewId }
  record.attempts.push(next)
  report.record = recordPath()
  update(report.record, record)
  report.next = next
}
