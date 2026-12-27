import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { lstatSync, realpathSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const read = path => readFileSync(path, 'utf8')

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
  return { skill, install,
    remove: () => rmSync(scratch, { recursive: true, force: true }) }
}
