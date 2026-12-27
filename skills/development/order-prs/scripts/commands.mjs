import { spawnSync } from 'node:child_process'
import { delimiter, isAbsolute } from 'node:path'

export function requireThat(value, message) {
  if (!value) throw new Error(message)
}

// PR content can configure filters and merge drivers, so local Git runs without the caller's settings.
const localEnv = {
  PATH: process.env.PATH.split(delimiter).filter(isAbsolute).join(delimiter),
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1',
  GIT_TEMPLATE_DIR: '', GIT_TERMINAL_PROMPT: '0',
}
// Only fetch and gh need the caller's authentication. Neither may reach the caller's repository.
const remoteEnv = { ...process.env, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0' }
for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_NAMESPACE','GIT_QUARANTINE_PATH']) delete remoteEnv[key]

// A full fetch of a large repository can take several minutes. GitHub requests should not.
function command(file, args, cwd, env, accepted = [0]) {
  const timeout = file === 'git' ? 600000 : 120000
  const result = spawnSync(file, args, { cwd, encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024, env })
  if (result.error) throw result.error
  requireThat(accepted.includes(result.status), `${file} ${args[0]} failed: ${result.stderr.trim().slice(-1000)}`)
  return result
}

const noHooks = ['-c', 'core.hooksPath=/dev/null']
export const gh = (...args) => JSON.parse(command('gh', args, undefined, remoteEnv).stdout)
export const git = (cwd, ...args) => command('git', [...noHooks, ...args], cwd, localEnv).stdout.trim()
export const lines = text => text.split('\n').filter(Boolean)
export const fetch = (cwd, ...args) => command('git', [...noHooks, 'fetch', '--quiet', '--no-tags', ...args], cwd, remoteEnv)
export const contains = (cwd, commit, ancestor) =>
  command('git', ['merge-base', '--is-ancestor', ancestor, commit], cwd, localEnv, [0, 1]).status === 0

export function mergeTrees(cwd, ours, theirs, base) {
  const { status, stdout } = command('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z',
    ...(base ? ['--merge-base=' + base] : []), ours, theirs], cwd, localEnv, [0, 1])
  const [tree, ...files] = stdout.split('\0').filter(Boolean)
  return status ? { files } : { tree }
}
