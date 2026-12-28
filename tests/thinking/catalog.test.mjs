import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { installation, read } from '../merge-prs/fixture.mjs'

const techniques = {
  'empathize': 'Empathize',
  'define-problem': 'Define',
  'ideate': 'Ideate',
  'prototype-idea': 'Prototype',
  'test-prototype': 'Test',
  'decompose-problem': 'Decomposition',
  'find-patterns': 'Pattern Recognition',
  'abstract-problem': 'Abstraction',
  'design-algorithm': 'Algorithmic Design',
  'find-known-method': 'Method recognition and transfer',
  'evaluate-method': 'Evaluation',
  'thinking-guide': 'Thinking map',
}
const thinking = 'skills/thinking'
const names = readdirSync(thinking).filter(name => existsSync(join(thinking, name, 'SKILL.md')))
const glossary = read(join(thinking, 'GLOSSARY.md'))

test('discover all twenty Thinking skills by command and find the techniques by name', () => {
  const output = execFileSync('npx', ['skills', 'add', '.', '--list'], { encoding: 'utf8' })
    .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
  const files = readdirSync('skills', { recursive: true }).filter(path => path.endsWith('/SKILL.md'))
  assert.ok(output.includes('Found ' + files.length + ' skills'))
  const entries = output.split(/\r?\n/).map(line => line.replace(/^[│\s]+/, ''))
  const catalog = JSON.parse(read('.claude-plugin/marketplace.json'))
  const group = catalog.plugins.find(p => p.name === 'thinking')
  assert.equal(names.length, 20)
  assert.deepEqual(group.skills.toSorted(), names.map(n => './skills/thinking/' + n).sort())
  const docs = read('README.md').split('### Thinking')[1].split('### Development')[0]
  for (const name of names) {
    assert.equal(entries.filter(line => line === name).length, 1, name)
    const index = entries.indexOf(name)
    assert.equal(entries.slice(0, index).filter(line => /^[A-Z]\w+$/.test(line)).at(-1), 'Thinking')
    const line = docs.split('\n').find(line => line.includes('[' + name + '](skills/thinking/' + name + '/SKILL.md)'))
    assert.ok(line, name)
    const term = techniques[name]
    if (term) {
      assert.ok(entries.slice(index + 1).find(Boolean).includes(term), name)
      assert.ok(line.includes(term), name)
      assert.ok(glossary.includes('**' + term + '**'), name)
    }
  }
})

const personal = ['thinking-guide', 'socrates-asks']

function checkInvocation(name, skill) {
  const metadata = read(join(skill, 'SKILL.md')).split('---')[1]
  assert.ok(metadata.includes('name: ' + name + '\n'))
  const policy = join(skill, 'agents/openai.yaml')
  if (personal.includes(name)) {
    assert.match(metadata, /disable-model-invocation: true/)
    assert.match(read(policy), /allow_implicit_invocation: false/)
  } else {
    assert.doesNotMatch(metadata, /disable-model-invocation/)
    assert.equal(existsSync(policy), false)
  }
}

test('only the person can start the guide and Socratic interview in all three agents', () => {
  const docs = read('README.md')
  for (const name of names) checkInvocation(name, join(thinking, name))
  for (const name of personal) {
    for (const prefix of ['$', '/']) assert.ok(docs.includes('`' + prefix + name + '`'))
  }
})

for (const [name, term] of Object.entries(techniques)) {
  test(name + ' installs alone with its shared definitions and invocation policy', t => {
    const { skill, install, remove } = installation(name)
    t.after(remove)
    install()
    assert.deepEqual(readdirSync(join(skill, '..')), [name])
    const text = read(join(skill, 'SKILL.md'))
    checkInvocation(name, skill)
    const terms = text.split('## Terms\n')[1]?.split('\n## ')[0] ?? ''
    for (const required of [term, 'Assumption']) assert.ok(terms.includes('**' + required + '**'), required)
    for (const [, label, definition] of terms.matchAll(/^- \*\*(.+?)\*\*: (.+)$/gm)) {
      assert.ok(glossary.includes('**' + label + '**:\n' + definition + '\n'), label)
    }
    for (const [, path] of text.matchAll(/\]\(((?:references|assets)\/[^)#]+)/g)) {
      assert.ok(existsSync(join(skill, path)), path)
    }
    if (name === 'thinking-guide') {
      for (const other of names) assert.ok(text.includes(other), other)
      for (const label of Object.values(techniques)) assert.ok(text.includes(label), label)
    }
  })
}

test('automatic companion calls terminate and never start a user-only skill', () => {
  // The guide lists choices only. Other interviews name companions in inline code.
  const graph = new Map()
  for (const name of names) {
    const text = read(join(thinking, name, 'SKILL.md'))
    const calls = name === 'thinking-guide' ? [] :
      [...text.matchAll(/`([a-z][a-z-]+)`/g)].map(m => m[1]).filter(target => names.includes(target))
    graph.set(name, new Set(calls))
  }
  function visit(name, path) {
    assert.ok(!path.includes(name), [...path, name].join(' -> '))
    for (const next of graph.get(name)) {
      assert.ok(!personal.includes(next), name + ' -> ' + next)
      visit(next, [...path, name])
    }
  }
  for (const name of names) visit(name, [])
})
