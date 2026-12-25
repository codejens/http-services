import { execFile } from 'child_process'
import fs from 'fs'
import path from 'path'
import { REPO_ROOT, SERVICES_DIR, getService, listServices } from './registry.mjs'
import { startOrReloadEcosystem } from './pm2.mjs'

const NPM_BIN = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function runExec(cmd, args, { cwd = REPO_ROOT, timeout = 120000 } = {}) {
  const viaCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd)
  const bin = viaCmd ? (process.env.ComSpec || 'cmd.exe') : cmd
  const finalArgs = viaCmd ? ['/d', '/c', cmd, ...args] : args
  return new Promise((resolve, reject) => {
    execFile(bin, finalArgs, { cwd, timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || stdout || err.message || '').trim()
        return reject(new Error(msg || `${cmd} ${args.join(' ')} 执行失败`))
      }
      resolve({ stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() })
    })
  })
}

export async function getGitStatus() {
  try {
    const [branch, head, lastCommit, status] = await Promise.all([
      runExec('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { timeout: 10000 }),
      runExec('git', ['rev-parse', '--short', 'HEAD'], { timeout: 10000 }),
      runExec('git', ['log', '-1', '--format=%s (%cr)'], { timeout: 10000 }),
      runExec('git', ['status', '--porcelain'], { timeout: 10000 }),
    ])
    return {
      ok: true,
      branch: branch.stdout,
      commit: head.stdout,
      lastCommit: lastCommit.stdout,
      clean: !status.stdout,
      dirtyCount: status.stdout ? status.stdout.split(/\r?\n/).filter(Boolean).length : 0,
    }
  } catch (err) {
    return {
      ok: false,
      branch: '',
      commit: '',
      lastCommit: '',
      clean: true,
      dirtyCount: 0,
      error: err.message,
    }
  }
}

async function installDepsIfNeeded(svc, oldHead, newHead, logs) {
  const pkgPath = path.join(svc.cwd, 'package.json')
  if (!fs.existsSync(pkgPath)) {
    logs.push(`[${svc.name}] 无 package.json，跳过依赖安装`)
    return
  }

  let needInstall = !fs.existsSync(path.join(svc.cwd, 'node_modules'))
  if (!needInstall && oldHead && newHead && oldHead !== newHead) {
    const diff = await runExec('git', [
      'diff',
      '--name-only',
      oldHead,
      newHead,
      '--',
      `services/${svc.name}/package.json`,
      `services/${svc.name}/package-lock.json`,
    ]).catch(() => ({ stdout: '' }))
    if (diff.stdout) needInstall = true
  }

  if (!needInstall) {
    logs.push(`[${svc.name}] 依赖未变化，跳过安装`)
    return
  }

  const hasLock = fs.existsSync(path.join(svc.cwd, 'package-lock.json'))
  const args = hasLock ? ['ci', '--omit=dev'] : ['install', '--omit=dev']
  logs.push(`[${svc.name}] 正在执行 npm ${args.join(' ')} ...`)
  const res = await runExec(NPM_BIN, args, { cwd: svc.cwd, timeout: 180000 })
  if (res.stdout) logs.push(res.stdout)
  if (res.stderr) logs.push(res.stderr)
}

export async function deployServices({ mode = 'single', serviceName = '' } = {}) {
  const logs = []
  const startedAt = Date.now()

  const oldHeadRes = await runExec('git', ['rev-parse', 'HEAD'], { timeout: 10000 })
  const oldHead = oldHeadRes.stdout
  logs.push(`==> 当前版本: ${oldHead.slice(0, 7)}，开始执行 git pull --ff-only ...`)

  const pullRes = await runExec('git', ['pull', '--ff-only'], { timeout: 60000 })
  if (pullRes.stdout) logs.push(pullRes.stdout)
  if (pullRes.stderr) logs.push(pullRes.stderr)

  const newHeadRes = await runExec('git', ['rev-parse', 'HEAD'], { timeout: 10000 })
  const newHead = newHeadRes.stdout
  logs.push(`==> 拉取后版本: ${newHead.slice(0, 7)}`)

  let targets = []
  if (mode === 'single') {
    const svc = getService(serviceName)
    if (!svc) throw new Error(`未找到服务: ${serviceName}`)
    targets = [svc]
  } else if (mode === 'all') {
    targets = listServices().filter((s) => s.source === 'git')
  } else if (mode === 'changed') {
    if (oldHead === newHead) {
      logs.push('无新提交，无需重载服务。')
      return { ok: true, deployed: [], logs, durationMs: Date.now() - startedAt }
    }
    const diff = await runExec('git', ['diff', '--name-only', oldHead, newHead], { timeout: 15000 })
    const names = [...new Set(
      diff.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith('services/'))
        .map((line) => line.split('/')[1])
        .filter(Boolean),
    )].sort()

    for (const n of names) {
      const svc = getService(n)
      if (svc && svc.effectiveEcoPath && fs.existsSync(svc.effectiveEcoPath)) {
        targets.push(svc)
      } else {
        logs.push(`[${n}] 跳过（未找到 ecosystem.config.cjs）`)
      }
    }
    if (!targets.length) {
      logs.push('本次提交未涉及可部署服务，跳过重载。')
      return { ok: true, deployed: [], logs, durationMs: Date.now() - startedAt }
    }
  } else {
    throw new Error(`未知部署模式: ${mode}`)
  }

  const deployed = []
  for (const svc of targets) {
    logs.push(`==> 部署服务: ${svc.name}`)
    await installDepsIfNeeded(svc, oldHead, newHead, logs)
    logs.push(`[${svc.name}] 执行 pm2 startOrReload ${path.basename(svc.effectiveEcoPath)} --update-env ...`)
    const pm2Res = await startOrReloadEcosystem(svc.effectiveEcoPath)
    if (pm2Res.stdout) logs.push(pm2Res.stdout.trim())
    if (pm2Res.stderr) logs.push(pm2Res.stderr.trim())
    deployed.push(svc.name)
    logs.push(`==> 完成: ${svc.name}`)
  }

  return { ok: true, deployed, logs, durationMs: Date.now() - startedAt }
}
