import { openPulls, isProtected } from './github.mjs'

// GitHub keeps landed PRs in the stack. One open PR is left to merge like any other.
function linkedStack({ stack }) {
  const open = (stack?.entries.nodes || []).filter(e => e.pullRequest.state === 'OPEN')
    .sort((a, b) => a.position - b.position).map(e => e.pullRequest.number)
  return open.length > 1 ? { prs: open, target: stack.baseRefName, linked: stack.number } : null
}

function targetStack(repo, pr, selection, warnings) {
  const prs = [pr.number]
  let target = pr.baseRefName
  while (target !== pr.defaultBranch) {
    const heads = openPulls(repo, `${repo.split('/')[0]}:${target}`)
      .filter(p => p.head.repo?.full_name.toLowerCase() === repo.toLowerCase())
    const below = heads.find(p => selection.includes(p.number)) || heads[0]
    if (!below) break
    // A release PR from a long-lived branch does not stack the PRs that target that branch.
    // Only a guess is possible when that PR is not selected, so say where the changes would land.
    if (!selection.includes(below.number) && isProtected(repo, target)) {
      warnings.add(`Merges land in ${target}, the protected branch of open PR #${below.number}, and not in ${below.base.ref}`)
      break
    }
    if (prs.includes(below.number)) throw Error(`Dependency cycle in PR targets: ${list(prs)}`)
    prs.unshift(below.number)
    target = below.base.ref
  }
  return prs.length > 1 ? { prs, target, linked: null, ...(pr.isCrossRepository && { fork: pr.number }) } : null
}

export function findStacks(repo, prs, selection, report) {
  const warnings = new Set(report.warnings)
  const found = prs.filter(pr => pr.state === 'OPEN')
    .map(pr => linkedStack(pr) || targetStack(repo, pr, selection, warnings)).filter(Boolean)
    .sort((a, b) => b.prs.length - a.prs.length)
  const stacks = []
  for (const stack of found) {
    if (stacks.some(s => stack.prs.every(n => s.prs.includes(n)))) continue
    stacks.push({ ...stack, unselected: stack.prs.filter(n => !selection.includes(n)) })
  }
  report.warnings = [...warnings]
  return stacks
}

export const list = numbers => numbers.map(n => '#' + n).join(', ')

export function explainStack({ prs, target, linked, fork, unselected }) {
  const names = prs.map(n => `#${n}${unselected.includes(n) ? ' (not selected)' : ''}`).join(', ')
  const found = `Stack on ${target}, bottom to top: ${names}`
  if (fork) {
    return `${found}. #${fork} comes from a fork, so GitHub cannot link this stack. ` +
      `Merge ${list(prs.filter(n => n !== fork))} first, then change the target of #${fork} to ${target}`
  }
  const link = linked ? '' : `Link it on GitHub first: gh stack link --base ${target} ${prs.join(' ')}. Then merge it`
  const top = prs.findLast(n => !unselected.includes(n))
  return `${found}. ${link || 'Merge it'} on GitHub up to the highest selected PR: gh stack merge ${top}`
}
