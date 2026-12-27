import { gh, git, requireThat } from './commands.mjs'

export function origin() {
  const url = git('.', 'config', '--local', '--get', 'remote.origin.url')
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url)
  requireThat(match && !match[1].split('/').some(s => ['.', '..'].includes(s)), 'Expected a github.com origin')
  return { repo: match[1], url }
}

const query = `query($owner:String!, $name:String!, $number:Int!) {
  repository(owner:$owner, name:$name) {
    defaultBranchRef { name }
    pullRequest(number:$number) {
      number title body state isDraft isCrossRepository headRefOid headRefName baseRefName
      stack { number baseRefName entries(first:100) { nodes { position pullRequest { number state } } } }
      closingIssuesReferences(first:50) { nodes { number body repository { nameWithOwner } } }
    }
  }
}`

export function readPull(repo, number) {
  const [owner, name] = repo.split('/')
  const { defaultBranchRef, pullRequest } = gh('api', 'graphql', '-f', 'query=' + query,
    '-f', 'owner=' + owner, '-f', 'name=' + name, '-F', 'number=' + number).data.repository
  requireThat(pullRequest?.number === number && /^[0-9a-f]{40}$/.test(pullRequest.headRefOid), 'PR not found')
  return { ...pullRequest, defaultBranch: defaultBranchRef?.name,
    issues: pullRequest.closingIssuesReferences.nodes.filter(i => i.repository.nameWithOwner.toLowerCase() === repo.toLowerCase()) }
}

export function openPulls(repo, head) {
  const filter = head ? '&head=' + encodeURIComponent(head) : ''
  return gh('api', `repos/${repo}/pulls?state=open&per_page=100${filter}`, '--paginate', '--slurp').flat()
}

export function isProtected(repo, branch) {
  return gh('api', `repos/${repo}/branches/${encodeURIComponent(branch)}`).protected === true
}
