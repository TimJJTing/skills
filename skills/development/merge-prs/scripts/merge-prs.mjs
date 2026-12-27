import { readFileSync, copyFileSync, constants } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { cleanup, temporaryRoot, requireThat, git, fetchTarget, checksPassed } from './commands.mjs'
import { lockExecution, previousRun, reconcile, recordNext } from './record.mjs'
import { sameSelection, orderBatch, comesLate, rehearse } from './rehearse.mjs'

const report = { verified: false, order: [], dependencies: [], steps: [], checks: [], gaps: [], cleanup: [],
  confirmed: [], remaining: [], uncertain: [], landedOutsideRun: [], closed: [], warnings: [], mismatches: [], ineligible: [] }
const controller = new AbortController()
for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, () => controller.abort(Error('Cancelled')))
const read = path => JSON.parse(readFileSync(path, 'utf8'))

function assess(review, quick) {
  if (quick) report.notReviewed = ['standards', 'interactions']
  if (!review) {
    report.gaps.push('Combined review pending')
    return
  }
  requireThat(review.reviewId === report.reviewId, 'Stale review. Reassess the batch, including approvals.')
  report.review = review
  const fields = quick ? ['spec'] : ['standards', 'spec', 'interactions']
  requireThat(fields.every(field => review[field]?.trim()) && Array.isArray(review.blockers), quick
    ? 'Supply the check against each PR description and any blocking findings'
    : 'Supply the combined review and any blocking findings')
  if (review.blockers.length) report.gaps.push('Resolve blocking findings')
  if (review.coverage && !(review.coverage.reason?.trim() &&
      (review.coverage.justified === true || review.coverage.confirmed === true))) {
    report.gaps.push('Confirm unexplained reduction in coverage')
  }
  report.verified = checksPassed(report)
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    plan: { type: 'string' }, review: { type: 'string' }, bundle: { type: 'string' },
    record: { type: 'boolean' }, resume: { type: 'boolean' }, discard: { type: 'boolean' },
    'in-order': { type: 'boolean' }, 'quick-review': { type: 'boolean' },
  } })
  requireThat(!values.discard || !(values.record || values.resume), 'Discard is a separate action')
  const numbers = positionals.map(Number)
  requireThat(numbers.length && numbers.every((n,i) => Number.isSafeInteger(n) && n > 0 && String(n) === positionals[i]) &&
    new Set(numbers).size === numbers.length, 'Select distinct numeric PRs')

  const url = git('.', 'remote', 'get-url', 'origin')
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)
  requireThat(match && !match[1].split('/').some(s => ['.', '..'].includes(s)), 'Expected a github.com origin')
  report.repo = match[1]
  const root = temporaryRoot()
  let release
  try {
    if (values.record || values.resume || values.discard) release = lockExecution(report)
    const previous = previousRun(report, numbers, values)
    if (report.discarded) return
    requireThat(values.plan, 'Supply a plan with the inspected revisions')
    const plan = read(values.plan)
    const local = join(root, 'objects.git')
    git(root, 'init', '--bare', '--quiet', local)
    await run({ local, root, url, plan, report, signal: controller.signal }, numbers, previous, values)
  } finally {
    cleanup(root, report)
    release?.()
  }
}

async function run(ctx, numbers, previous, values) {
  const { local, root, url, plan } = ctx
  const { repo, branch, heads, target } = plan.pins || {}
  requireThat(repo?.toLowerCase() === report.repo.toLowerCase(), 'Plan repository must match origin')
  requireThat(typeof branch === 'string' && branch && !branch.includes(':'), 'Invalid target branch')
  git(local, 'check-ref-format', 'refs/heads/' + branch)
  requireThat(['merge','squash'].includes(plan.method), 'Choose the merge or squash method')
  requireThat(!((values['in-order'] || previous) && plan.priority), '--in-order and resume keep the order. Remove priority.')
  const selection = previous
    ? previous.order.filter(n => !plan.landed?.[n] && !plan.closed?.includes(n))
    : numbers
  requireThat(heads && sameSelection(Object.keys(heads), selection.map(String)), 'Plan heads must match the open selection')
  Object.assign(report, { pins: plan.pins, branch, target, heads, method: plan.method })
  requireThat(fetchTarget(local, url, branch, heads) === target, 'Stale target. Inspect the revisions again.')
  for (const n of selection) {
    requireThat(git(local, 'rev-parse', 'refs/heads/pr-' + n) === heads[n], `Stale head for #${n}. Inspect again.`)
  }
  report.remaining = selection
  if (previous) {
    reconcile(local, report, previous, plan)
    if (!selection.length) return
    report.changedHeads = selection.filter(n => previous.heads[n] !== heads[n])
  }
  orderBatch(local, selection, plan, report, values['in-order'] || previous)
  const late = report.dependencies.filter(d => comesLate(report.order, d))
  report.gaps.push(...late.map(d => `#${d.pr} needs #${d.needs} earlier in the order. ${d.reason}`))
  report.orderChanged = report.order.some((n,i) => n !== selection[i])
  await rehearse(ctx, target, report.order, report.steps)
  const trees = report.steps.map(s => s.tree)
  if (previous) report.sameTrees = report.steps.every(s => s.tree && s.tree === previous.trees?.[s.pr])
  report.reviewId = createHash('sha256').update(JSON.stringify([numbers, report.order, plan, trees, previous?.attempts])).digest('hex')
  if (values.bundle && report.steps.every(step => step.status === 'clean')) {
    const file = join(root, 'review.bundle')
    git(local, 'bundle', 'create', file, 'refs/heads/combined')
    copyFileSync(file, values.bundle, constants.COPYFILE_EXCL)
    report.bundle = values.bundle
  }
  assess(values.review && read(values.review), values['quick-review'])
  // A suggestion needs an answer even if it matches the typed order. A saved order was confirmed before the first merge.
  const suggested = numbers.length > 1 && plan.priority && !previous
  if ((suggested || report.orderChanged) && report.review?.orderConfirmed !== true) {
    report.ineligible.push('Confirm the suggested order before execution')
  }
  ctx.signal.throwIfAborted()
  if (values.record) recordNext(report, numbers, previous)
}

try { await main() }
catch (error) { report.error = error.message }
console.log(JSON.stringify(report, null, 2))
if (report.error || !checksPassed(report)) process.exitCode = 1
