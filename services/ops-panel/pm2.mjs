import { execFile } from 'child_process'
import fs from 'fs'
import { PROTECTED_APPS } from './registry.mjs'

const IS_WIN = process.platform === 'win32'
const PM2_BIN = IS_WIN ? 'pm2.cmd' : 'pm2'

function checkPm2ExistsWin() {
  return new Promise((resolve) => {
    execFile('where.exe', ['pm2'], { timeout: 5000, windowsHide: true }, (err) => {
      resolve(!err)
    })
  })
}

function runPm2(args, timeout = 30000) {
  const bin = IS_WIN ? (process.env.ComSpec || 'cmd.exe') : PM2_BIN
  const finalArgs = IS_WIN ? ['/d', '/c', PM2_BIN, ...args] : args
  return new Promise((resolve, reject) => {
    execFile(bin, finalArgs, { timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, async (err, stdout, stderr) => {
      if (err) {
        const rawMsg = (stderr || stdout || err.message || '').trim()
        const missing =
          err.code === 'ENOENT' ||
          /is not recognized as an internal or external command|不是内部或外部命令|not found/i.test(rawMsg) ||
          (IS_WIN && !(await checkPm2ExistsWin()))
        const msg = missing
          ? '未检测到 PM2，请先安装 PM2（npm install -g pm2）或在云服务器 PM2 环境中执行'
          : rawMsg
        const wrapped = new Error(msg || `pm2 ${args.join(' ')} 执行失败`)
        wrapped.code = err.code
        wrapped.stdout = stdout
        wrapped.stderr = stderr
        return reject(wrapped)
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') })
    })
  })
}

export async function listProcesses() {
  try {
    const { stdout } = await runPm2(['jlist'], 15000)
    const raw = JSON.parse(stdout || '[]')
    const list = Array.isArray(raw) ? raw : []
    return {
      pm2Available: true,
      error: '',
      processes: list.map((p) => ({
        pm_id: p.pm_id,
        name: p.name,
        status: p.pm2_env?.status || 'unknown',
        pid: p.pid || 0,
        memory: p.monit?.memory || 0,
        cpu: p.monit?.cpu || 0,
        restarts: p.pm2_env?.restart_time || 0,
        uptimeMs: p.pm2_env?.pm_uptime ? Math.max(0, Date.now() - p.pm2_env.pm_uptime) : 0,
        outLogPath: p.pm2_env?.pm_out_log_path || '',
        errLogPath: p.pm2_env?.pm_err_log_path || '',
      })),
    }
  } catch (err) {
    return {
      pm2Available: false,
      error: err.message,
      processes: [],
    }
  }
}

export async function startOrReloadEcosystem(ecoPath) {
  const res = await runPm2(['startOrReload', ecoPath, '--update-env'], 60000)
  await runPm2(['save'], 15000).catch(() => {})
  return res
}

export async function runAppAction(appName, action) {
  const allowed = new Set(['start', 'reload', 'restart', 'stop', 'delete'])
  if (!allowed.has(action)) {
    throw new Error(`不支持的操作: ${action}`)
  }
  if (PROTECTED_APPS.has(appName) && (action === 'stop' || action === 'delete')) {
    throw new Error(`进程 "${appName}" 受保护，禁止在面板中停止或删除自身`)
  }
  const args = action === 'reload' || action === 'restart'
    ? [action, appName, '--update-env']
    : [action, appName]
  const res = await runPm2(args, 30000)
  await runPm2(['save'], 15000).catch(() => {})
  return res
}

function readTail(filePath, lines = 120) {
  if (!filePath || !fs.existsSync(filePath)) return ''
  try {
    const stat = fs.statSync(filePath)
    const maxBytes = 128 * 1024
    const start = Math.max(0, stat.size - maxBytes)
    const fd = fs.openSync(filePath, 'r')
    try {
      const buf = Buffer.alloc(stat.size - start)
      fs.readSync(fd, buf, 0, buf.length, start)
      const allLines = buf.toString('utf8').split(/\r?\n/)
      return allLines.slice(-lines).join('\n')
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return ''
  }
}

export async function readAppLogs(appName, lines = 120) {
  const safeLines = Math.min(500, Math.max(10, Number(lines) || 120))
  const info = await listProcesses()
  if (!info.pm2Available) {
    return { pm2Available: false, out: '', err: `PM2 不可用: ${info.error}` }
  }
  const proc = info.processes.find((p) => p.name === appName)
  if (!proc) {
    return { pm2Available: true, out: '', err: `未在 PM2 中找到进程 "${appName}"（可能尚未启动）` }
  }
  return {
    pm2Available: true,
    out: readTail(proc.outLogPath, safeLines),
    err: readTail(proc.errLogPath, safeLines),
  }
}
