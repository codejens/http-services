#!/usr/bin/env node
import { execFileSync, spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const STATE_DIR = path.join(REPO_ROOT, '.local-dev')
const LOG_DIR = path.join(STATE_DIR, 'logs')
const PID_FILE = path.join(STATE_DIR, 'pids.json')
const IS_WIN = process.platform === 'win32'
const NPM_BIN = IS_WIN ? 'npm.cmd' : 'npm'

const SERVICES = [
  {
    name: 'ops-panel',
    label: '多服务运维面板',
    cwd: path.join(REPO_ROOT, 'services', 'ops-panel'),
    script: 'server.mjs',
    port: 3750,
    healthUrl: 'http://127.0.0.1:3750/api/health',
    openUrl: 'http://127.0.0.1:3750',
    env: { OPS_PORT: '3750', OPS_HOST: '127.0.0.1' },
  },
  {
    name: 'softbook-admin',
    label: 'SoftBook 管理后台',
    cwd: path.join(REPO_ROOT, 'services', 'softbook'),
    script: 'admin/server.mjs',
    port: 3751,
    healthUrl: 'http://127.0.0.1:3751/login.html',
    openUrl: 'http://127.0.0.1:3751',
    env: { ADMIN_PORT: '3751' },
  },
  {
    name: 'softbook-api',
    label: 'SoftBook 小程序 API',
    cwd: path.join(REPO_ROOT, 'services', 'softbook'),
    script: 'server/index.mjs',
    port: 3752,
    healthUrl: 'http://127.0.0.1:3752/api/health',
    openUrl: 'http://127.0.0.1:3752/api/health',
    env: { SERVER_PORT: '3752', DEV_MODE: 'true' },
  },
  {
    name: 'r2-manager',
    label: 'R2 资源管理站点',
    cwd: path.join(REPO_ROOT, 'services', 'r2-manager'),
    script: 'server.mjs',
    port: 3755,
    healthUrl: 'http://127.0.0.1:3755/api/health',
    openUrl: 'http://127.0.0.1:3755',
    env: { R2_PORT: '3755', R2_HOST: '127.0.0.1' },
  },
]

function ensureDirs() {
  fs.mkdirSync(LOG_DIR, { recursive: true })
}

function readPids() {
  if (!fs.existsSync(PID_FILE)) return {}
  try {
    return JSON.parse(fs.readFileSync(PID_FILE, 'utf8'))
  } catch {
    return {}
  }
}

function savePids(pids) {
  ensureDirs()
  fs.writeFileSync(PID_FILE, JSON.stringify(pids, null, 2), 'utf8')
}

function findPidsByPort(port) {
  const pids = new Set()
  if (IS_WIN) {
    try {
      const out = execFileSync('netstat', ['-ano', '-p', 'tcp'], {
        encoding: 'utf8',
        windowsHide: true,
      })
      const target = `:${port}`
      for (const line of out.split(/\r?\n/)) {
        if (!line.includes('LISTENING')) continue
        const parts = line.trim().split(/\s+/)
        if (parts.length < 5) continue
        const localAddr = parts[1]
        if (localAddr.endsWith(target)) {
          const pid = Number(parts[4])
          if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
            pids.add(pid)
          }
        }
      }
    } catch {
      // ignore
    }
  } else {
    try {
      const out = execFileSync('lsof', ['-ti', `tcp:${port}`], { encoding: 'utf8' })
      for (const line of out.split(/\r?\n/)) {
        const pid = Number(line.trim())
        if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
          pids.add(pid)
        }
      }
    } catch {
      // ignore
    }
  }
  return [...pids]
}

function isPidAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function killPid(pid) {
  if (!pid || pid === process.pid) return false
  try {
    if (IS_WIN) {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      })
    } else {
      process.kill(pid, 'SIGTERM')
    }
    return true
  } catch {
    return false
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function waitForPortFree(port, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (findPidsByPort(port).length === 0) return true
    await sleep(200)
  }
  return findPidsByPort(port).length === 0
}

async function waitForHealth(url, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) })
      if (res.status < 500) return true
    } catch {
      // keep polling
    }
    await sleep(250)
  }
  return false
}

function ensureDeps(svc) {
  const pkgFile = path.join(svc.cwd, 'package.json')
  const nmDir = path.join(svc.cwd, 'node_modules')
  if (!fs.existsSync(pkgFile) || fs.existsSync(nmDir)) return
  console.log(`[依赖] 检测到 ${path.relative(REPO_ROOT, svc.cwd)} 缺少 node_modules，正在安装...`)
  if (IS_WIN) {
    execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', NPM_BIN, 'install', '--no-audit', '--no-fund'], {
      cwd: svc.cwd,
      stdio: 'inherit',
      windowsHide: true,
    })
  } else {
    execFileSync(NPM_BIN, ['install', '--no-audit', '--no-fund'], {
      cwd: svc.cwd,
      stdio: 'inherit',
    })
  }
}

async function stopAll() {
  const saved = readPids()
  let stoppedCount = 0

  for (const svc of SERVICES) {
    const targets = new Set()
    if (saved[svc.name]?.pid && isPidAlive(saved[svc.name].pid)) {
      targets.add(saved[svc.name].pid)
    }
    for (const p of findPidsByPort(svc.port)) {
      targets.add(p)
    }
    if (targets.size > 0) {
      console.log(`[停止] ${svc.name} (端口 ${svc.port}) -> 结束旧进程: ${[...targets].join(', ')}`)
      for (const pid of targets) {
        if (killPid(pid)) stoppedCount += 1
      }
      await waitForPortFree(svc.port)
    }
  }

  savePids({})
  return stoppedCount
}

async function startAll() {
  ensureDirs()
  const stopped = await stopAll()
  if (stopped > 0) {
    console.log('检测到已有服务在运行，已自动停止旧进程，准备重新启动...\n')
  } else {
    console.log('正在启动本地测试服务...\n')
  }

  // Deduplicate npm install checks by directory
  const checkedDirs = new Set()
  for (const svc of SERVICES) {
    if (!checkedDirs.has(svc.cwd)) {
      checkedDirs.add(svc.cwd)
      ensureDeps(svc)
    }
  }

  const nextPids = {}
  for (const svc of SERVICES) {
    const logPath = path.join(LOG_DIR, `${svc.name}.log`)
    const outFd = fs.openSync(logPath, 'w')
    const child = spawn(process.execPath, [svc.script], {
      cwd: svc.cwd,
      env: { ...process.env, ...svc.env },
      detached: true,
      stdio: ['ignore', outFd, outFd],
      windowsHide: true,
    })
    fs.closeSync(outFd)
    child.unref()
    nextPids[svc.name] = {
      pid: child.pid,
      port: svc.port,
      logPath,
      startedAt: new Date().toISOString(),
    }
  }

  savePids(nextPids)

  console.log('等待服务就绪...')
  let allOk = true
  for (const svc of SERVICES) {
    const ok = await waitForHealth(svc.healthUrl, 8000)
    const pid = nextPids[svc.name].pid
    const status = ok ? '运行正常' : '启动异常/超时'
    if (!ok) allOk = false
    console.log(`  [${status}] ${svc.label} (${svc.name})  PID=${pid}  -> ${svc.openUrl}`)
    if (!ok) {
      console.log(`     请查看日志: ${path.relative(REPO_ROOT, nextPids[svc.name].logPath)}`)
    }
  }

  console.log('')
  console.log('日志目录: .local-dev/logs/')
  console.log('说明: 再次双击 start-local.bat 会自动重启全部服务；双击 stop-local.bat 可停止全部服务。')
  console.log('      ops-panel 默认账号密码: admin / change-me')
  if (!allOk) process.exitCode = 1
}

async function showStatus() {
  const saved = readPids()
  for (const svc of SERVICES) {
    const portPids = findPidsByPort(svc.port)
    const ok = portPids.length > 0 && (await waitForHealth(svc.healthUrl, 1500))
    const pid = portPids[0] || saved[svc.name]?.pid || '-'
    console.log(
      `  [${ok ? '运行中' : '未运行'}] ${svc.label} (${svc.name})  端口=${svc.port}  PID=${pid}  ${svc.openUrl}`,
    )
  }
}

const cmd = (process.argv[2] || 'start').toLowerCase()
if (cmd === 'start' || cmd === 'restart') {
  startAll().catch((err) => {
    console.error(`启动失败: ${err.message}`)
    process.exit(1)
  })
} else if (cmd === 'stop') {
  stopAll()
    .then((n) => {
      console.log(n > 0 ? '已停止所有本地测试服务。' : '当前没有正在运行的本地测试服务。')
    })
    .catch((err) => {
      console.error(`停止失败: ${err.message}`)
      process.exit(1)
    })
} else if (cmd === 'status') {
  showStatus().catch((err) => {
    console.error(`查询失败: ${err.message}`)
    process.exit(1)
  })
} else {
  console.error(`未知命令: ${cmd}（支持 start / restart / stop / status）`)
  process.exit(1)
}
