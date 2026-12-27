import { git, lines } from './commands.mjs'

const cue = /\b(depend(s|ing|ent)? on|blocked by|requires?|needs?|prerequisites?|builds? on|stacked on|based on|(merged?|lands?) (only )?after)\b/i
// "Merge #41 first" names the prerequisite before "first". "Land this first, then #41" means the opposite.
const first = /^.*\b(merge|land|ship)\b.*?\bfirst\b/i
const title = /\bdependenc(y|ies)\b/i
const negation = /\b(no|not|never|without)\b|n['’]t\b/i

// Find sentences that seem to state a dependency. The agent decides what they mean.
function statements(repo, pr) {
  const link = new RegExp(`https://github\\.com/${repo.replaceAll('.', '\\.')}/(?:pull|issues)/(\\d+)|(?<![\\w/.-])#(\\d+)\\b`, 'gi')
  const found = []
  for (const [source, body] of [['PR', pr.body], ...pr.issues.map(i => ['issue #' + i.number, i.body])]) {
    let heading
    for (const line of lines((body || '').replace(/<!--[\s\S]*?-->/g, '').replaceAll('\r', '\n'))) {
      if (!line.trim()) continue
      // List items and bare references belong to the title above them, such as "Depends on:" or "## Dependencies".
      if (!/^\s*(([-*+]|\d+\.)\s|#\d|https:)/.test(line)) heading = undefined
      const titled = /^\s*#{1,6}\s|:\W*$/.test(line)
      for (const text of line.split(/(?<=[.!?])\s+/)) {
        const match = cue.exec(text)
        const stated = match ? text.slice(match.index) : heading ? text : first.exec(text)?.[0] || ''
        const refs = [...stated.matchAll(link)].map(m => Number(m[1] || m[2]))
        if (titled && !refs.length && (match || title.test(text))) heading = text
        if (refs.length) {
          found.push({ pr: pr.number, source, text: `${match || !heading ? '' : heading + ' '}${text}`.trim().slice(0, 300), refs,
            negated: negation.test(match ? text.slice(0, match.index) : heading || text) })
        }
      }
    }
  }
  return found
}

// PRs can share commits although neither contains the other, for example when one moved on after the other built on it.
function sharedCommits(commits, dependencies) {
  const shared = []
  const inside = (pr, needs) => dependencies.some(d => d.source === 'commits' && d.pr === pr && d.needs === needs)
  const numbers = [...commits.keys()]
  numbers.forEach((a, i) => numbers.slice(i + 1).forEach(b => {
    if (inside(a, b) || inside(b, a)) return
    const known = numbers.filter(c => inside(a, c) && inside(b, c))
    const both = [...commits.get(a)].filter(sha => commits.get(b).has(sha) && !known.some(c => commits.get(c).has(sha)))
    if (both.length) shared.push({ prs: [a, b], commits: both })
  }))
  return shared
}

export function findDependencies(local, repo, prs, open, stacks, target) {
  const selection = prs.map(pr => pr.number)
  const dependencies = []
  const commits = new Map()
  const add = (pr, needs, source, evidence) => {
    if (pr !== needs && !dependencies.some(d => d.pr === pr && d.needs === needs && d.source === source)) {
      dependencies.push({ pr, needs, source, evidence })
    }
  }
  const stated = prs.flatMap(pr => statements(repo, pr))
  for (const pr of prs) {
    for (const stack of stacks.filter(s => s.prs.includes(pr.number))) {
      const below = stack.prs.slice(0, stack.prs.indexOf(pr.number)).reverse()
      // Include the nearest selected PR so the order stays clear when the PR in between is missing.
      for (const needs of new Set([below[0], below.find(n => selection.includes(n))])) {
        if (needs) add(pr.number, needs, stack.linked ? 'stack' : 'target', `Stack, bottom to top: ${stack.prs.map(n => '#' + n).join(', ')}`)
      }
    }
    commits.set(pr.number, new Set(lines(git(local, 'rev-list', pr.headRefOid, '^' + target))))
    for (const other of open) {
      if (other.head.sha !== pr.headRefOid && commits.get(pr.number).has(other.head.sha)) {
        add(pr.number, other.number, 'commits', `#${pr.number} contains the head of #${other.number}`)
      }
    }
    for (const { refs, negated, source, text } of stated.filter(s => s.pr === pr.number)) {
      if (negated) continue
      for (const ref of refs) {
        const solvers = prs.filter(p => p.issues.some(i => i.number === ref)).map(p => p.number)
        for (const needs of open.some(p => p.number === ref) ? [ref] : solvers) add(pr.number, needs, 'text', `${source}: ${text}`)
      }
    }
  }
  const missing = [...new Set(dependencies.map(d => d.needs))].filter(n => !selection.includes(n)).sort((a, b) => a - b)
  return { dependencies, missing, shared: sharedCommits(commits, dependencies), statements: stated.map(({ negated, ...statement }) => statement) }
}
