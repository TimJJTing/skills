import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, realpathSync, readdirSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const read = path => readFileSync(path, 'utf8')
export const save = (path, data) => writeFileSync(path, JSON.stringify(data))

export function installation(name) {
  const scratch = mkdtempSync(join(tmpdir(), name + '-install-'))
  const skill = join(scratch, '.agents/skills', name)
  const install = () => {
    execFileSync('npx', ['skills', 'add', process.cwd(), '--skill', name, '--symlink',
      '-a', 'codex', 'antigravity-cli', 'claude-code', '-y'], { cwd: scratch })
    const claude = join(scratch, '.claude/skills', name)
    assert.ok(lstatSync(claude).isSymbolicLink())
    assert.equal(realpathSync(claude), realpathSync(skill))
  }
  return { skill, script: join(skill, 'scripts', name + '.mjs'), install,
    remove: () => rmSync(scratch, { recursive: true, force: true }) }
}

export function project(t, changes = { 41: { api: 'v1' }, 42: { caller: 'v1' } }, initial = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'batch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const cwd = join(dir, 'project')
  mkdirSync(cwd)
  const env = { HOME: dir, PATH: dir + ':' + process.env.PATH, GIT_CONFIG_NOSYSTEM: '1',
    GH_TOKEN: 'fake-test-credential', FIXTURE: dir, TMPDIR: dir }
  const gitEnv = { ...env }
  const git = (...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Fixture')
  git('config', 'user.email', 'test@example.com')
  git('config', '--global', 'url.' + cwd + '.insteadOf', 'https://github.com/acme/demo.git')
  git('remote', 'add', 'origin', 'https://github.com/acme/demo.git')
  writeFileSync(join(cwd, 'base'), 'initial')
  for (const [file, content] of Object.entries(initial)) writeFileSync(join(cwd, file), content)
  git('add', '.')
  git('commit', '-qm', 'base')
  const base = git('rev-parse', 'HEAD')
  for (const [number, files] of Object.entries(changes)) {
    git('switch', '-qC', 'topic-' + number, base)
    for (const [file, content] of Object.entries(files)) writeFileSync(join(cwd, file), content)
    git('add', '.')
    git('commit', '-qm', 'PR ' + number)
    const headRefOid = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/pull/' + number + '/head', headRefOid)
  }
  git('switch', '-qc', 'local', base)
  writeFileSync(join(cwd, 'base'), 'staged')
  git('add', 'base')
  writeFileSync(join(cwd, 'base'), 'dirty')
  writeFileSync(join(cwd, 'mine'), 'untracked')
  const status = () => [git('status', '--porcelain'), git('worktree', 'list'), git('show', ':base'), read(join(cwd, 'base'))]
  const original = status()
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\ntouch "$FIXTURE/called-gh"\nexit 1\n', { mode: 0o755 })
  const pins = numbers => ({ repo: 'acme/demo', branch: 'main', target: git('rev-parse', 'main'),
    heads: Object.fromEntries(numbers.map(n => [n, git('rev-parse', 'refs/pull/' + n + '/head')])) })
  // Both installed helpers must leave the original checkout intact and keep GitHub requests with the agent.
  const invoke = (script, args) => {
    const result = spawnSync(process.execPath, [script, ...args.map(String)], { cwd, env, encoding: 'utf8', timeout: 60000 })
    assert.equal(existsSync(join(dir, 'called-gh')), false, 'The agent owns GitHub requests')
    assert.ok(result.stdout, String(result.error || result.stderr))
    const report = JSON.parse(result.stdout)
    assert.deepEqual(status(), original)
    assert.deepEqual(readdirSync(dir).filter(name => /^(merge|order)-prs-/.test(name)), [])
    return report
  }
  return { dir, invoke, git, pins, base, env }
}
