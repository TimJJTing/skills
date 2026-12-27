#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
const file = process.env.FIXTURE + '/github.json'
const state = JSON.parse(readFileSync(file))
const args = process.argv.slice(2)
const git = (...argv) => execFileSync('git', argv, { encoding:'utf8' }).trim()
const output = value => console.log(JSON.stringify(value))
const stackOf = number => {
  const linked = state.stacks?.find(s => s.prs.includes(Number(number)))
  return linked ? { number: linked.number, baseRefName: linked.baseRefName, entries: {
    nodes: linked.prs.map((n, i) => ({ position: i + 1, pullRequest: { number: n, state: state.prs[n].state } })).reverse() } } : null
}
if (args[0] === 'pr' && args[1] === 'view') {
  const pr = state.prs[args[2]]
  if (!pr) { console.error('PR not found'); process.exit(1) }
  if (state.fault === 'lag' && state.writes.length === 1 && pr.number === 41 && !state.lagged) {
    state.lagged = true
    writeFileSync(file, JSON.stringify(state))
    output({ ...pr, state: 'OPEN', mergeCommit: null })
    process.exit(0)
  }
  if (state.fault === 'lag' && state.writes.length === 1 && pr.number === 42 && !state.recomputed) {
    state.recomputed = true
    writeFileSync(file, JSON.stringify(state))
    output({ ...pr, mergeStateStatus: 'UNKNOWN' })
    process.exit(0)
  }
  if (pr.state === 'MERGED') {
    state.confirmed = pr.number
    writeFileSync(file, JSON.stringify(state))
  }
  output(pr)
} else if (args[0] === 'pr' && args[1] === 'checks' && args.includes('--required')) {
  output(state.required || [])
  if (state.skipBeforeWrite) {
    const name = state.skipBeforeWrite
    state.prs[args[2]].statusCheckRollup = [{ name, conclusion: 'SKIPPED' }]
    state.required = [{ name, bucket: 'skipping', state: 'SKIPPED', description: 'Runner unavailable' }]
    writeFileSync(file, JSON.stringify(state))
  }
  if (state.required?.some(c => c.bucket === 'fail')) process.exitCode = 1
} else if (args[0] === 'api' && args[1] === 'graphql') {
  if (args.some(a => a.includes('closingIssuesReferences'))) {
    const pr = state.prs[args.find(a => a.startsWith('number=')).split('=')[1]]
    output({ data: { repository: { defaultBranchRef: { name: 'main' }, pullRequest: pr ? { number: pr.number, state: pr.state,
      isDraft: pr.isDraft, headRefOid: pr.headRefOid, headRefName: pr.headRefName || 'topic-' + pr.number, baseRefName: pr.baseRefName,
      isCrossRepository: Boolean(pr.fork), title: 'PR ' + pr.number, body: pr.body || '', stack: stackOf(pr.number),
      closingIssuesReferences: { nodes: (pr.issues || []).map(i => ({ repository: { nameWithOwner: 'acme/demo' }, ...i })) } } : null } } })
    process.exit(0)
  }
  if (args.some(a => a.includes('latestOpinionatedReviews'))) {
    const number = args.find(a => a.startsWith('number=')).split('=')[1]
    const approvals = state.prs[number].approvals || []
    const stack = stackOf(number)
    output([approvals.slice(0,1), approvals.slice(1)].map((page, i) => ({
      data: { repository: { defaultBranchRef: { name: 'main' }, pullRequest: { headRefOid: state.prs[number].headRefOid,
        isCrossRepository: Boolean(state.prs[number].fork), stack,
        latestOpinionatedReviews: { nodes: page, pageInfo: { hasNextPage: !i } } } } } })))
    process.exit(0)
  }
  output({ data: { repository: { nameWithOwner: 'acme/demo', viewerPermission: 'WRITE',
    mergeCommitAllowed: true, squashMergeAllowed: true, ref: {
      target: { oid: git('rev-parse', 'main') }, branchProtectionRule: state.protection || null,
      refUpdateRule: args.some(a => a.includes('refUpdateRule')) ? state.viewerRule || null : null } } } })
} else if (args[1]?.startsWith('repos/acme/demo/branches/')) {
  const name = decodeURIComponent(args[1].split('/').at(-1))
  output({ protected: Boolean(state.protected || state.viewerRule || state.rules.length || state.protectedBranches?.includes(name)) })
} else if (args[1]?.startsWith('repos/acme/demo/rules/branches/')) {
  output([state.rules])
} else if (args[1]?.startsWith('repos/acme/demo/pulls?')) {
  const head = new URLSearchParams(args[1].split('?')[1]).get('head')
  output([Object.values(state.prs).filter(p => p.state === 'OPEN').map(p => ({ number: p.number, base: { ref: p.baseRefName },
    head: { sha: p.headRefOid, ref: p.headRefName || 'topic-' + p.number, repo: { full_name: p.fork || 'acme/demo' } } }))
    .filter(p => !head || head === p.head.repo.full_name.split('/')[0] + ':' + p.head.ref)])
} else if (args[1]?.endsWith('/merge') && args.includes('PUT')) {
  const number = Number(args[1].split('/').at(-2))
  const pr = state.prs[number]
  const sha = args.find(a => a.startsWith('sha=')).slice(4)
  const method = args.find(a => a.startsWith('merge_method=')).slice(13)
  let base = git('rev-parse', 'main')
  if (state.fault === 'before-merge') {
    base = git('commit-tree', git('rev-parse', 'main^{tree}'), '-p', base, '-m', 'concurrent')
    git('update-ref', 'refs/heads/main', base)
  }
  state.writes.push({ number, sha, method, base, previousConfirmed: state.confirmed })
  writeFileSync(file, JSON.stringify(state))
  if (state.fault === 'offline') process.exit(1)
  if (state.fault === 'rejected') {
    if (args.includes('--include')) console.log('HTTP/2.0 405 Method Not Allowed\r\nContent-Type: application/json\r\n\r')
    output({ message: 'Base branch was modified' })
    process.exit(1)
  }
  if (state.concurrent && number === 41) {
    const second = spawnSync(process.execPath, [state.concurrent, '41', '42', '--resume', '--inspect'],
      { encoding: 'utf8', timeout: 5000 })
    state.second = JSON.parse(second.stdout)
  }
  if (pr.state !== 'OPEN' || sha !== pr.headRefOid || !['merge','squash'].includes(method)) throw Error('bad merge')
  const tree = git('merge-tree', '--write-tree', base, sha)
  const oid = git('commit-tree', tree, '-p', base, ...(method === 'merge' ? ['-p', sha] : []), '-m', 'land')
  git('update-ref', 'refs/heads/main', oid)
  Object.assign(pr, { state: 'MERGED', mergeCommit: { oid } })
  if (state.fault === 'drift') {
    git('update-ref', 'refs/heads/main', git('commit-tree', tree, '-p', oid, '-m', 'drift'))
  }
  if (state.fault === 'revoked') state.prs[42].reviewDecision = 'CHANGES_REQUESTED'
  if (state.fault === 'unknown') state.prs[42].mergeStateStatus = 'UNKNOWN'
  if (state.fault === 'dismissed') state.prs[42].approvals.pop()
  if (state.fault === 'push') state.prs[42].headRefOid = base
  writeFileSync(file, JSON.stringify(state))
  if (state.fault === 'lost') process.exit(1)
  if (args.includes('--include')) console.log('HTTP/2.0 200 OK\r\nContent-Type: application/json\r\n\r')
  output({ merged: true, sha: oid })
} else {
  throw Error('Unexpected request ' + args.join(' '))
}
