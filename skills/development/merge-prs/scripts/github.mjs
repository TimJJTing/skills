import { setTimeout as delay } from 'node:timers/promises'
import { gh, ghResult, git, requireThat } from './commands.mjs'

export function origin() {
  const url = git('.', 'config', '--local', '--get', 'remote.origin.url')
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)
  requireThat(match && !match[1].split('/').some(s => ['.', '..'].includes(s)), 'Expected a github.com origin')
  return { repo: match[1], url }
}

export function pull(repo, number) {
  const fields = 'number,headRefOid,baseRefName,state,isDraft,mergeStateStatus,reviewDecision,statusCheckRollup,autoMergeRequest,mergeCommit'
  const pr = gh('pr', 'view', String(number), '--repo', repo, '--json', fields)
  requireThat(pr.number === number && /^[0-9a-f]{40}$/.test(pr.headRefOid), `Invalid PR #${number}`)
  return pr
}

const reviewQuery = `query($owner:String!, $name:String!, $number:Int!, $endCursor:String) {
  repository(owner:$owner, name:$name) {
    defaultBranchRef { name }
    pullRequest(number:$number) {
      headRefOid isCrossRepository
      stack { number baseRefName entries(first:100) { nodes { position pullRequest { number state } } } }
      latestOpinionatedReviews(first:100, after:$endCursor) {
        nodes { state author { login } commit { oid } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}`

export async function readUntilSettled(read, pending, signal) {
  let snapshot = read()
  for (const ms of [250, 750, 1500, 2500]) {
    if (!pending(snapshot)) break
    await delay(ms, undefined, { signal })
    snapshot = read()
  }
  return snapshot
}

export function currentPulls(repo, numbers, signal) {
  return readUntilSettled(() => numbers.map(n => reviewedPull(repo, n)),
    prs => prs.some(p => p.state === 'OPEN' && p.mergeStateStatus === 'UNKNOWN'), signal)
}

export function reviewedPull(repo, number) {
  const pr = pull(repo, number)
  const [owner, name] = repo.split('/')
  const pages = gh('api', 'graphql', '--paginate', '--slurp', '-f', 'query=' + reviewQuery,
    '-f', 'owner=' + owner, '-f', 'name=' + name, '-F', 'number=' + number)
  const approvals = []
  requireThat(pages.length, `Missing reviews for #${number}`)
  for (const page of pages) {
    const snapshot = page.data.repository.pullRequest
    requireThat(snapshot.headRefOid === pr.headRefOid, `#${number} changed while reading reviews`)
    for (const review of snapshot.latestOpinionatedReviews.nodes) {
      if (review.state !== 'APPROVED') continue
      requireThat(review.author?.login && review.commit?.oid, `Incomplete approval for #${number}`)
      approvals.push(review.author.login + '@' + review.commit.oid)
    }
  }
  const { defaultBranchRef, pullRequest: { stack, isCrossRepository } } = pages[0].data.repository
  return { ...pr, approvals: approvals.sort(), stack, isCrossRepository, defaultBranch: defaultBranchRef?.name }
}

const query = `query($owner:String!, $name:String!, $ref:String!, $branch:String!) {
  repository(owner:$owner, name:$name) {
    nameWithOwner viewerPermission mergeCommitAllowed squashMergeAllowed
    mergeQueue(branch:$branch) { id }
    ref(qualifiedName:$ref) {
      target { oid }
      refUpdateRule { requiresLinearHistory requiredStatusCheckContexts
        requiredApprovingReviewCount requiresCodeOwnerReviews }
      branchProtectionRule { requiresStatusChecks requiresStrictStatusChecks
        requiresLinearHistory requiresApprovingReviews }
    }
  }
}`

export function target(repo, branch) {
  const [owner, name] = repo.split('/')
  const info = gh('api', 'graphql', '-f', 'query=' + query, '-f', 'owner=' + owner,
    '-f', 'name=' + name, '-f', 'branch=' + branch, '-f', 'ref=refs/heads/' + branch).data.repository
  requireThat(info?.nameWithOwner?.toLowerCase() === repo.toLowerCase() && info.ref?.target?.oid, 'Target unavailable')
  const { branchProtectionRule, refUpdateRule } = info.ref
  const result = { ...info, tip: info.ref.target.oid, protection: branchProtectionRule }
  if (branchProtectionRule) return result

  // A writer may see only the rules enforced for that viewer. That view omits strictness.
  const branchInfo = gh('api', `repos/${repo}/branches/${encodeURIComponent(branch)}`)
  const checks = branchInfo.protection?.required_status_checks
  const requiresStatusChecks = Boolean(refUpdateRule?.requiredStatusCheckContexts?.length || checks?.contexts?.length)
  result.protection = {
    requiresStatusChecks, requiresStrictStatusChecks: checks?.strict,
    requiresLinearHistory: refUpdateRule?.requiresLinearHistory,
    requiresApprovingReviews: refUpdateRule?.requiredApprovingReviewCount > 0 || refUpdateRule?.requiresCodeOwnerReviews,
  }
  result.unknownProtection = branchInfo.protected !== false && !refUpdateRule
  return result
}

export function rulesFor(repo, branch) {
  return gh('api', `repos/${repo}/rules/branches/${encodeURIComponent(branch)}?per_page=100`,
    '--paginate', '--slurp').flat()
}

export function allowedMethods(info, rules) {
  const methods = []
  if (info.mergeCommitAllowed && !info.protection?.requiresLinearHistory &&
      !rules.some(rule => rule.type === 'required_linear_history')) methods.push('merge')
  if (info.squashMergeAllowed) methods.push('squash')
  return methods.filter(method => rules.every(rule =>
    !rule.parameters?.allowed_merge_methods || rule.parameters.allowed_merge_methods.includes(method)))
}

export function ciEvidence(pr) {
  const evidence = []
  for (const check of pr.statusCheckRollup || []) {
    const state = check.conclusion || check.state || check.status
    if (state === 'SUCCESS') continue
    const name = check.name || check.context
    const url = check.detailsUrl || check.targetUrl
    const started = check.startedAt || check.createdAt
    const id = (started || check.completedAt) && name
      ? JSON.stringify([pr.number, pr.headRefOid, name, url, state, started, check.completedAt])
      : null
    const reason = check.description || check.summary || 'Reason unknown'
    evidence.push({ pr: pr.number, id, name, url, state, reason })
  }
  return evidence
}

function requiredChecks(report, n, evidence, reasons) {
  let required
  try {
    const result = ghResult('pr','checks',String(n),'--repo',report.repo,'--required','--json',
      'name,bucket,state,description,link')
    required = JSON.parse(result.stdout)
    if (result.status !== 0 || !required.length || required.some(c => !['pass','skipping'].includes(c.bucket))) {
      reasons.push(`#${n} required checks incomplete`)
    }
  } catch {
    reasons.push(`#${n} required checks unavailable or failed`)
    return
  }
  for (const check of required) {
    const state = check.state || (check.bucket === 'skipping' ? 'SKIPPED' : undefined)
    if (!['SKIPPED','NEUTRAL'].includes(state)) continue
    const match = evidence.find(c => c.name === check.name && c.state === state &&
      (!check.link || c.url === check.link))
    if (!match) {
      evidence.push({ pr: n, name: check.name, state, url: check.link, reason: check.description || 'Reason unknown' })
    } else if (check.description) {
      match.reason = check.description
    }
    if (state === 'SKIPPED') report.gaps.push(`#${n} required check ${check.name} was skipped`)
  }
}

export function eligibility(report, info, rules, prs, review) {
  const reasons = []
  const { protection } = info
  const refreshed = new Set(prs.map(p => p.number))
  report.ci = report.ci.filter(c => !refreshed.has(c.pr))
  if (!['ADMIN','MAINTAIN','WRITE'].includes(info.viewerPermission)) reasons.push('Write permission unavailable')
  if (info.unknownProtection && !rules.length) reasons.push('Cannot verify branch protection')
  if (prs.length > 1 && protection?.requiresStatusChecks && protection.requiresStrictStatusChecks == null) {
    reasons.push('Cannot verify strict up-to-date checks for this batch')
  }
  if (!allowedMethods(info, rules).includes(report.method)) reasons.push('Method no longer allowed')
  if (info.mergeQueue || rules.some(r => r.type === 'merge_queue')) reasons.push('Merge queue required')
  if (prs.length > 1 && ((protection?.requiresStatusChecks && protection.requiresStrictStatusChecks) ||
      rules.some(r => r.type === 'required_status_checks' && r.parameters?.strict_required_status_checks_policy))) {
    reasons.push('Strict up-to-date checks prevent sequential merging')
  }
  const reviewsRequired = protection?.requiresApprovingReviews ||
    rules.some(r => r.type === 'pull_request' && r.parameters?.required_approving_review_count > 0)
  for (const pr of prs) {
    const n = pr.number
    if (pr.headRefOid !== report.heads[n] || pr.baseRefName !== report.branch ||
        pr.state !== 'OPEN' || pr.isDraft !== false || pr.autoMergeRequest) reasons.push(`#${n} changed or unavailable`)
    if (pr.reviewDecision !== 'APPROVED' && (reviewsRequired || report.reviews[n] === 'APPROVED' ||
        Boolean(pr.reviewDecision))) reasons.push(`#${n} approval missing or revoked`)
    for (const approval of report.approvals[n]) {
      if (!pr.approvals.includes(approval)) reasons.push(`#${n} approval withdrawn or replaced: ${approval}`)
    }
    report.approvals[n] = pr.approvals
    report.reviews[n] = pr.reviewDecision
    const evidence = ciEvidence(pr)
    const bad = evidence.filter(c => !['NEUTRAL','SKIPPED'].includes(c.state))
    const exceptions = review?.externalCI || []
    for (const check of bad) {
      if (!check.id || !['FAILURE','ERROR','TIMED_OUT','CANCELLED'].includes(check.state) ||
          !exceptions.some(e => e.id === check.id && e.confirmed === true && e.reason?.trim())) {
        reasons.push(`#${n} inspect ${check.name} (${check.state})`)
      }
    }
    if (pr.mergeStateStatus !== 'CLEAN' && !(pr.mergeStateStatus === 'UNSTABLE' && bad.length)) {
      reasons.push(`#${n} GitHub status: ${pr.mergeStateStatus}`)
    }
    if (protection?.requiresStatusChecks || rules.some(r => r.type === 'required_status_checks')) {
      requiredChecks(report, n, evidence, reasons)
    }
    report.ci.push(...evidence)
  }
  return reasons
}

export function openPulls(repo, head) {
  const filter = head ? '&head=' + encodeURIComponent(head) : ''
  return gh('api', `repos/${repo}/pulls?state=open&per_page=100${filter}`, '--paginate', '--slurp').flat()
}

export function isProtected(repo, branch) {
  return gh('api', `repos/${repo}/branches/${encodeURIComponent(branch)}`).protected === true
}

export function requestMerge(report, number) {
  const result = ghResult('api', `repos/${report.repo}/pulls/${number}/merge`, '--include', '-X', 'PUT',
    '-f', 'sha=' + report.heads[number], '-f', 'merge_method=' + report.method)
  const status = /^HTTP\/[\d.]+ (\d{3})\b/.exec(result.stdout)?.[1]
  // Only explicit GitHub refusals are safe to put back on the plan.
  if (status === '405' || status === '409') return { rejected: status }
  requireThat(result.status === 0 && status === '200', `Uncertain response for #${number}. Use --resume.`)
  return JSON.parse(result.stdout.slice(result.stdout.search(/\r?\n\r?\n/)).trim())
}
