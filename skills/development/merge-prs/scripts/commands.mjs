import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'

export function requireThat(value, message) {
  if (!value) throw new Error(message)
}

export function checksPassed(report) {
  return !report.gaps.length && !report.cleanup.length && report.checks.every(c => c.status === 'passed')
}

// A local trial can process PR-controlled attributes. Only fetch needs the caller’s credentials.
const localEnv = {
  PATH: process.env.PATH.split(delimiter).filter(isAbsolute).join(delimiter),
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_ATTR_NOSYSTEM: '1',
  GIT_TEMPLATE_DIR: '', GIT_TERMINAL_PROMPT: '0',
}
const remoteEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_NAMESPACE','GIT_QUARANTINE_PATH']) delete remoteEnv[key]

function command(args, cwd, env, allowFailure = false) {
  const { status, stdout, stderr, error } = spawnSync('git', args, {
    cwd, encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024, env,
  })
  if (error) throw error
  if (allowFailure && status === 1) return false
  if (status !== 0) throw Error(`Git failed: ${stderr.trim().slice(-1000)}`)
  return stdout.trim()
}

const noHooks = ['-c', 'core.hooksPath=/dev/null']
export const git = (cwd, ...args) => command([...noHooks, ...args], cwd, localEnv)
export const ancestor = (cwd, a, b) =>
  command([...noHooks, 'merge-base', '--is-ancestor', a, b], cwd, localEnv, true) !== false

export function fetchTarget(local, url, branch, heads = {}) {
  command([...noHooks, 'fetch', '--prune', '--no-recurse-submodules', url,
    '+refs/tags/*:refs/tags/*',
    '+refs/heads/' + branch + ':refs/heads/target',
    ...Object.keys(heads).map(n => '+refs/pull/' + n + '/head:refs/heads/pr-' + n)], local, remoteEnv)
  return git(local, 'rev-parse', 'refs/heads/target')
}

// All mutable Git state belongs to a private repository, including linked worktrees.
export function temporaryRoot() {
  return mkdtempSync(join(tmpdir(), 'merge-prs-'))
}

// Checks can leave read-only directories, such as the module cache of Go. Links are not followed.
function makeWritable(directory) {
  chmodSync(directory, 0o700)
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) makeWritable(join(directory, entry.name))
  }
}

export function cleanup(path, report) {
  const remove = () => rmSync(path, { recursive: true, force: true, maxRetries: 3 })
  try {
    try { remove() }
    catch { makeWritable(path); remove() }
  } catch (error) { report.cleanup.push({ path, error: error.message }) }
}

// Each list of checks starts in a fresh checkout with a clean environment.
export async function runChecks(ctx, phase, step) {
  const { local: repo, plan, report, signal } = ctx
  const checks = plan[phase]
  if (!checks?.length) {
    report.gaps.push(`No ${phase} checks for #${step.pr}`)
    return
  }
  const root = temporaryRoot()
  try {
    const cwd = join(root, 'project')
    const home = join(root, 'home')
    mkdirSync(home)
    git(root, 'clone', '--quiet', '--no-local', '--no-checkout', repo, cwd)
    git(cwd, 'remote', 'remove', 'origin')
    git(cwd, 'checkout', '--quiet', '--detach', step.commit)
    for (const check of checks) {
      signal.throwIfAborted()
      const { argv, timeout = 900 } = check
      requireThat(Array.isArray(argv) && argv.length && argv.every(a => typeof a === 'string') &&
        Number.isSafeInteger(timeout) && timeout > 0 && timeout <= 86400, 'Invalid check command or timeout')
      const entry = { pr: step.pr, phase, argv, tree: step.tree }
      const { detached, ...result } = await execute(argv, cwd, home, timeout, signal)
      report.checks.push({ ...entry, ...result })
      if (detached) report.warnings.push(`A check for #${step.pr} left a detached process that may still run: ${argv.join(' ').slice(0, 200)}`)
      signal.throwIfAborted()
    }
  } finally { cleanup(root, report) }
}

function execute([program, ...args], cwd, home, timeout, signal) {
  return new Promise(resolve => {
    const env = { ...localEnv, HOME: home, TMPDIR: home, CI: 'true',
      GH_CONFIG_DIR: home, GIT_CONFIG_GLOBAL: join(home, 'gitconfig'), XDG_CONFIG_HOME: home }
    const child = spawn(program, args, { cwd, env, detached: true, stdio: ['ignore','pipe','pipe'] })
    let tail = ''
    let reason
    const collect = data => { tail = (tail + data).slice(-3000) }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    const stopGroup = () => {
      if (!child.pid) return
      try { process.kill(-child.pid, 'SIGKILL') }
      catch (error) { if (error.code !== 'ESRCH') reason = error.message }
    }
    const stop = () => {
      reason = signal.aborted ? 'cancelled' : 'timeout'
      stopGroup()
    }
    const finish = (code, detached) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      // An open pipe would also keep this runner alive.
      child.stdout.destroy()
      child.stderr.destroy()
      resolve({ ...(code === 0 && !reason ? { status: 'passed' } :
        { status: 'failed', reason: reason || `exit ${code}`, output: tail }), detached })
    }
    // Background children of the check may still own a pipe. Killing the group closes those pipes,
    // except for a process that left the group. Allow time for the last output, then stop waiting.
    child.once('exit', code => {
      clearTimeout(timer)
      stopGroup()
      const drain = setTimeout(finish, 500, code, true)
      child.once('close', () => clearTimeout(drain))
    })
    const timer = setTimeout(stop, timeout * 1000)
    signal.addEventListener('abort', stop, { once: true })
    child.on('error', error => { reason = error.message })
    child.once('close', code => finish(code, false))
  })
}
