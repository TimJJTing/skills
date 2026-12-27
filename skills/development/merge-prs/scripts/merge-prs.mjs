import { readFileSync, copyFileSync, constants } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { parseArgs, isDeepStrictEqual } from 'node:util'
import { cleanup, temporaryRoot, requireThat, git, checksPassed } from './commands.mjs'
import { origin, currentPulls, reviewedPull, target, rulesFor, allowedMethods, ciEvidence } from './github.mjs'
import { execute, recover, refreshEligibility, lockExecution } from './execute.mjs'
import { prepare, orderBatch, comesLate, rehearse } from './rehearse.mjs'
import { findStacks, explainStack, list } from './stacks.mjs'

const report = { verified: false, order: [], dependencies: [], steps: [], checks: [], gaps: [], cleanup: [],
  confirmed: [], remaining: [], uncertain: [], landedOutsideRun: [], closed: [], warnings: [], revalidations: [] }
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
  for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_NAMESPACE','GIT_QUARANTINE_PATH']) {
    requireThat(!(key in process.env), 'Run outside the inherited Git environment. Unset ' + key)
  }
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    inspect: { type: 'boolean' }, plan: { type: 'string' }, review: { type: 'string' }, bundle: { type: 'string' },
    merge: { type: 'boolean' }, resume: { type: 'boolean' }, discard: { type: 'boolean' },
    'in-order': { type: 'boolean' }, 'quick-review': { type: 'boolean' },
  } })
  requireThat(!values.inspect || !(values.merge || values.discard), 'Inspection cannot write')
  const numbers = positionals.map(Number)
  requireThat(numbers.length && numbers.every((n,i) => Number.isSafeInteger(n) && n > 0 && String(n) === positionals[i]) &&
    new Set(numbers).size === numbers.length, 'Select distinct numeric PRs')
  const plan = values.plan ? read(values.plan) : {}
  requireThat(!(values['in-order'] && plan.priority), '--in-order keeps the typed order. Remove priority from the plan.')
  const { repo, url } = origin()
  const root = temporaryRoot()
  let release
  try {
    if (values.merge || values.resume || values.discard) release = lockExecution(report)
    const local = join(root, 'objects.git')
    git(root, 'init', '--bare', '--quiet', local)
    report.repo = repo
    const previous = recover(report, numbers, values, local, url)
    if (report.discarded || (previous && !report.remaining.length && !report.uncertain.length)) return
    if (!previous) report.remaining = numbers
    await run({ local, root, url, plan, report, cache: new Set(), signal: controller.signal }, numbers, previous, values)
  } finally {
    cleanup(root, report)
    release?.()
  }
}

function inspectSelection(repo, selection, dependencies = []) {
  const prs = []
  const problems = []
  for (const number of selection) {
    try {
      const pr = reviewedPull(repo, number)
      if (pr.state !== 'OPEN' || pr.isDraft !== false) problems.push(`#${number} is closed or a draft`)
      prs.push(pr)
    } catch (error) { problems.push(`#${number} unavailable. ${error.message}`) }
  }
  const stacks = findStacks(repo, prs.filter(pr => pr.state === 'OPEN'), selection, report)
  const independent = prs.filter(pr => !stacks.some(stack => stack.prs.includes(pr.number)))
  for (const pr of independent) {
    if (pr.baseRefName !== independent[0].baseRefName) problems.push(`#${pr.number} has an incompatible target branch`)
  }
  if (stacks.length) {
    report.stacks = stacks
    report.outsideStacks = independent.filter(pr => pr.state === 'OPEN' && !pr.isDraft).map(pr => pr.number)
    problems.push(...stacks.map(explainStack))
    if (report.outsideStacks.length) problems.push('Then rerun with ' + list(report.outsideStacks))
  }
  for (const { pr, needs, reason } of dependencies) {
    if (!selection.includes(pr) || !selection.includes(needs)) {
      problems.push(`Missing prerequisite or unselected PR #${needs} for #${pr}`)
    }
    if (!reason?.trim()) problems.push(`Explain the dependency of #${pr} on #${needs}`)
  }
  requireThat(!problems.length, problems.join('. '))
  return prs
}

async function run(ctx, numbers, previous, values) {
  const { local, root, url, plan } = ctx
  const review = values.review && read(values.review)
  const repo = report.repo
  const selection = previous ? previous.order.filter(n => report.remaining.includes(n) || report.uncertain.includes(n)) : numbers
  const prs = inspectSelection(repo, selection, values.inspect ? [] : plan.dependencies)
  const branch = prs[0].baseRefName
  const heads = Object.fromEntries(prs.map(pr => [pr.number, pr.headRefOid]))
  Object.assign(report, { repo, branch, heads })
  const info = target(repo, branch)
  report.target = info.tip
  const rules = rulesFor(repo, branch)
  const methods = allowedMethods(info, rules)
  report.reviews = Object.fromEntries(prs.map(p => [p.number, p.reviewDecision]))
  report.approvals = Object.fromEntries(prs.map(p => [p.number, p.approvals]))
  report.ci = prs.flatMap(ciEvidence)
  report.pins = { repo, branch, target: report.target, heads }
  if (previous) {
    report.changedHeads = selection.filter(n => previous.heads[n] !== heads[n])
  }
  if (values.inspect) {
    report.methods = methods
    return
  }
  if (plan.intermediate || plan.full) {
    requireThat(isDeepStrictEqual(plan.pins, report.pins), 'Missing or stale plan pins. Inspect revisions before running checks.')
  }
  report.method = plan.method || (methods.length === 1 ? methods[0] : null)
  requireThat(methods.includes(report.method), 'Choose an allowed merge or squash method')
  prepare(local, url, branch, report.target, heads)
  orderBatch(local, selection, plan, report, values['in-order'] || previous)
  const late = report.dependencies.filter(d => comesLate(report.order, d))
  report.gaps.push(...late.map(d => `#${d.pr} needs #${d.needs} earlier in the order. ${d.reason}`))
  if (previous && late.length) {
    report.gaps.push('The saved order no longer works. Abandon this run and start again with the remaining PRs.')
  }
  report.orderChanged = report.order.some((n,i) => n !== selection[i])
  if (previous) {
    requireThat(previous.branch === branch && previous.method === report.method && !report.orderChanged,
      'Reconcile remaining order, method and target or abandon the old run')
  }
  report.remaining = report.order.filter(n => !report.uncertain.includes(n))
  await rehearse(ctx, report.target, report.order, report.steps)
  const fresh = await currentPulls(repo, report.order, ctx.signal)
  const approvals = fresh.map(pr => [pr.number, pr.reviewDecision === 'APPROVED', pr.approvals])
  report.reviewId = createHash('sha256').update(JSON.stringify([repo, branch, report.target, heads,
    numbers, report.order, report.method, previous?.rejections, report.closed, report.landedOutsideRun,
    plan, approvals, report.steps.map(s => s.tree)])).digest('hex')
  const currentReview = review?.reviewId === report.reviewId ? review : undefined
  refreshEligibility(local, report, report.target, fresh, currentReview)
  if (values.bundle && report.steps.every(step => step.status === 'clean')) {
    const file = join(root, 'review.bundle')
    git(local, 'bundle', 'create', file, 'refs/heads/combined')
    copyFileSync(file, values.bundle, constants.COPYFILE_EXCL)
    report.bundle = values.bundle
  }
  assess(review, values['quick-review'])
  // A suggestion needs an answer even if it matches the typed order. A saved order was confirmed before the first merge.
  const suggested = numbers.length > 1 && plan.priority && !previous
  if ((suggested || report.orderChanged) && report.review?.orderConfirmed !== true) {
    report.ineligible.push('Confirm the suggested order before execution')
  }
  if (values.merge) {
    requireThat(report.verified, 'Full verification required before merging')
    requireThat(!report.ineligible.length, report.ineligible.join('. '))
    await execute(ctx, numbers, previous)
  }
}

try { await main() }
catch (error) { report.error = error.message }
if (report.revalidations.some(trial => !trial.passed)) report.verified = false
console.log(JSON.stringify(report, null, 2))
if (report.error || !checksPassed(report)) process.exitCode = 1
