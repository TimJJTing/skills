import { join } from 'node:path'
import { ancestor, fetchTarget, git, requireThat, runChecks } from './commands.mjs'

export function prepare(repo, url, branch, target, heads) {
  requireThat(fetchTarget(repo, url, branch, heads) === target, 'Target changed during fetch')
  for (const [n, sha] of Object.entries(heads)) {
    requireThat(git(repo, 'rev-parse', 'refs/heads/pr-' + n) === sha, `PR #${n} changed during fetch`)
  }
}

export function sameSelection(order, numbers) {
  return Array.isArray(order) && order.length === numbers.length && numbers.every(n => order.includes(n))
}

// Only a fixed order can place a prerequisite after the PR that needs it.
export const comesLate = (order, { pr, needs }) => order.indexOf(needs) > order.indexOf(pr)

export function orderBatch(repo, numbers, plan, report, fixed) {
  const { heads, target, dependencies } = report
  dependencies.push(...(plan.dependencies || []))
  for (const pr of numbers) {
    requireThat(!ancestor(repo, heads[pr], target), `#${pr} is already in the target`)
    for (const needs of numbers) {
      if (needs !== pr && ancestor(repo, heads[needs], heads[pr])) {
        dependencies.push({ pr, needs, reason: `#${pr} contains the head of #${needs}` })
      }
    }
  }
  const priority = plan.priority || numbers
  requireThat(sameSelection(priority, numbers), 'Priority must preserve selection')
  if (plan.priority) {
    requireThat(plan.reason?.trim(), 'Explain the alternative order')
    report.alternative = plan.reason
  }
  // A fixed order still needs this pass, because a cycle blocks every order.
  const sorted = []
  const remaining = new Set(priority)
  while (remaining.size) {
    const next = [...remaining].find(n => !dependencies.some(d => d.pr === n && remaining.has(d.needs)))
    requireThat(next, 'Dependency cycle among PRs ' + [...remaining].join(', '))
    sorted.push(next)
    remaining.delete(next)
  }
  report.order.push(...(fixed ? priority : sorted))
}

export async function rehearse(ctx, base, order, steps) {
  const { local: repo, root, plan, report, signal } = ctx
  const work = join(root, 'trial')
  git(repo, 'worktree', 'add', '--quiet', '--detach', work, base)
  const blocked = new Set()
  try {
    for (const pr of order) {
      signal.throwIfAborted()
      const needs = report.dependencies.filter(d => d.pr === pr && (blocked.has(d.needs) || comesLate(order, d)))
      if (needs.length) {
        steps.push({ pr, status: 'blocked', by: needs.map(d => d.needs) })
        blocked.add(pr)
        continue
      }
      const head = report.heads[pr]
      const previous = git(work, 'rev-parse', 'HEAD')
      const identity = ['-c', 'user.name=Merge rehearsal', '-c', 'user.email=rehearsal@example.invalid',
        '-c', 'commit.gpgSign=false', '-c', 'rerere.enabled=false']
      try {
        git(work, ...identity, 'merge', '--no-commit', report.method === 'merge' ? '--no-ff' : '--squash', head)
      } catch (error) {
        const files = git(work, 'diff', '--name-only', '--diff-filter=U', '-z').split('\0').filter(Boolean)
        if (!files.length) throw error
        git(work, 'reset', '--hard', previous)
        steps.push({ pr, status: 'conflict', files, after: steps.filter(s => s.status === 'clean').map(s => s.pr) })
        blocked.add(pr)
        continue
      }
      if (report.method === 'squash' && git(work, 'write-tree') === git(work, 'rev-parse', 'HEAD^{tree}')) {
        git(work, 'reset', '--hard', previous)
        steps.push({ pr, status: 'empty', reason: 'Squash adds no changes to this state' })
        blocked.add(pr)
        continue
      }
      git(work, ...identity, 'commit', '--quiet', '-m', 'Rehearse #' + pr)
      const commit = git(work, 'rev-parse', 'HEAD')
      const step = { pr, commit, tree: git(work, 'rev-parse', 'HEAD^{tree}'), status: 'clean' }
      git(repo, 'update-ref', 'refs/heads/combined', commit)
      steps.push(step)
      if (plan.trusted === true && (pr !== order.at(-1) || blocked.size)) {
        await runChecks(ctx, 'intermediate', step)
      }
    }
    if (blocked.size) report.gaps.push('Partial rehearsal. Resolve incomplete steps and repeat the full batch.')
    else if (plan.trusted === true) await runChecks(ctx, 'full', steps.at(-1))
    if (plan.trusted !== true) report.gaps.push('No trusted environment. Git trials only.')
  } finally { git(repo, 'worktree', 'remove', '--force', work) }
}
