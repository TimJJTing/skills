import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { installation, read } from './fixture.mjs'

test('merge-prs installs on its own as a user-invoked guide without a runner', t => {
  const { skill, install, remove } = installation('merge-prs')
  t.after(remove)
  install()
  const guide = read(join(skill, 'SKILL.md'))
  assert.match(guide, /disable-model-invocation: true/)
  assert.match(read(join(skill, 'agents/openai.yaml')), /allow_implicit_invocation: false/)
  assert.equal(existsSync(join(skill, 'scripts')), false)
  for (const [, path] of guide.matchAll(/\]\((references\/[^)#]+)/g)) {
    assert.ok(existsSync(join(skill, path)), path)
  }
})

test('the catalog lists every skill and each Development skill once', () => {
  const output = execFileSync('npx', ['skills','add','.','--list'], { encoding: 'utf8' })
    .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
  const count = readdirSync('skills', { recursive: true }).filter(p => p.endsWith('/SKILL.md')).length
  assert.ok(output.includes('Found ' + count + ' skills'))
  const lines = output.split(/\r?\n/).map(line => line.replace(/^[│\s]+/, ''))
  for (const name of ['merge-prs', 'order-prs']) {
    assert.equal(lines.filter(line => line === name).length, 1, name)
    const group = lines.slice(0, lines.indexOf(name)).filter(line => /^[A-Z]\w+$/.test(line))
    assert.equal(group.at(-1), 'Development')
  }
})
