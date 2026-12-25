import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const CONFIG_PATH = path.join(ROOT_DIR, 'services.json');
export const STATE_DIR = path.join(ROOT_DIR, '.svc');

function ensureStateDir() {
  if (!fs.existsSync(STATE_DIR)) {
    fs.mkdirSync(STATE_DIR, { recursive: true });
  }
}

export function loadServices() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`找不到配置文件: ${CONFIG_PATH}`);
  }
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.services)) {
    throw new Error('services.json 格式错误：缺少 services 数组');
  }
  return parsed.services;
}

export function saveServices(services) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify({ services }, null, 2) + '\n', 'utf8');
}

function pidFile(name) {
  return path.join(STATE_DIR, `${name}.pid`);
}

function logFile(name) {
  return path.join(STATE_DIR, `${name}.log`);
}

export function readPid(name) {
  const file = pidFile(name);
  if (!fs.existsSync(file)) return null;
  const num = Number(fs.readFileSync(file, 'utf8').trim());
  return Number.isInteger(num) && num > 0 ? num : null;
}

function removePid(name) {
  const file = pidFile(name);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

export function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function isPortOpen(port, timeoutMs = 300) {
  if (!port) return Promise.resolve(false);
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function killProcessTree(pid) {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // ignore
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function selectTargets(services, names) {
  if (names.length === 0) return services;
  const byName = new Map(services.map((s) => [s.name, s]));
  const targets = [];
  for (const name of names) {
    const svc = byName.get(name);
    if (!svc) {
      throw new Error(`未知服务: ${name}（可选: ${services.map((s) => s.name).join(', ')}）`);
    }
    targets.push(svc);
  }
  return targets;
}

async function waitForPort(port, timeoutSec) {
  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    if (await isPortOpen(port)) return true;
    await sleep(400);
  }
  return false;
}

export async function startService(svc, options = {}) {
  const { silent = false } = options;
  ensureStateDir();
  const existingPid = readPid(svc.name);
  const pidAlive = isPidAlive(existingPid);
  const portBusy = await isPortOpen(svc.port);

  if (pidAlive || portBusy) {
    const reason = pidAlive ? `PID ${existingPid}` : `端口 ${svc.port} 已被占用`;
    const msg = `${svc.name} 已在运行（${reason}）`;
    if (!silent) console.log(`[SKIP] ${msg}`);
    return { name: svc.name, ok: true, skipped: true, message: msg };
  }
  if (existingPid && !pidAlive) {
    removePid(svc.name);
  }

  const cwd = path.resolve(ROOT_DIR, svc.cwd || '.');
  if (!fs.existsSync(cwd)) {
    const msg = `${svc.name} 工作目录不存在: ${cwd}`;
    if (!silent) console.error(`[FAIL] ${msg}`);
    return { name: svc.name, ok: false, message: msg };
  }

  const lf = logFile(svc.name);
  const outFd = fs.openSync(lf, 'a');
  fs.writeSync(outFd, `\n--- [${new Date().toISOString()}] starting ${svc.name} ---\n`);
  fs.closeSync(outFd);

  const isWin = process.platform === 'win32';
  let launchedPid = null;

  if (isWin) {
    // 通过 WMI Win32_Process.Create + ShowWindow=0 启动：彻底无黑窗、脱离父进程存活、不继承管道、返回真实 PID
    const innerCmd = [svc.command, ...(svc.args || [])].join(' ');
    const cmdLine = `cmd.exe /d /s /c "cd /d "${cwd}" && ${innerCmd} >> "${lf}" 2>&1"`;
    const psScript =
      '$si = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly; ' +
      '$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:SVC_CMDLINE; CurrentDirectory = $env:SVC_CWD; ProcessStartupInformation = $si }; ' +
      'if ($r.ReturnValue -eq 0) { Write-Output $r.ProcessId } else { exit 1 }';
    const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psScript], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 10000,
      env: { ...process.env, ...(svc.env || {}), SVC_CMDLINE: cmdLine, SVC_CWD: cwd },
    });
    const parsed = Number(String(res.stdout || '').trim().split(/\r?\n/).pop());
    if (Number.isInteger(parsed) && parsed > 0) launchedPid = parsed;
  } else {
    const outFd2 = fs.openSync(lf, 'a');
    const child = spawn(svc.command, svc.args || [], {
      cwd,
      detached: true,
      stdio: ['ignore', outFd2, outFd2],
      env: { ...process.env, ...(svc.env || {}) },
    });
    child.unref();
    fs.closeSync(outFd2);
    launchedPid = child.pid || null;
  }

  if (!launchedPid) {
    const msg = `${svc.name} 启动失败`;
    if (!silent) console.error(`[FAIL] ${msg}`);
    return { name: svc.name, ok: false, message: msg };
  }

  fs.writeFileSync(pidFile(svc.name), String(launchedPid), 'utf8');
  const timeoutSec = Number(svc.readyTimeoutSec) || 15;
  if (!silent) {
    process.stdout.write(`[START] ${svc.name} (PID ${launchedPid}) 等待端口 ${svc.port} 就绪...`);
  }

  const ready = svc.port ? await waitForPort(svc.port, timeoutSec) : true;
  if (ready) {
    const url = svc.url || (svc.port ? `http://localhost:${svc.port}/` : '');
    const msg = `${svc.name} 已启动 (PID ${launchedPid})${url ? ` -> ${url}` : ''}`;
    if (!silent) console.log(` 就绪 -> ${url}`);
    return { name: svc.name, ok: true, pid: launchedPid, message: msg };
  }
  const msg = `${svc.name} 启动超时（${timeoutSec}s），请查看日志`;
  if (!silent) console.log(` 超时（${timeoutSec}s），请运行: .\\svc.cmd logs ${svc.name}`);
  return { name: svc.name, ok: false, pid: launchedPid, message: msg };
}

export async function stopService(svc, options = {}) {
  const { silent = false } = options;
  const pid = readPid(svc.name);
  if (pid && isPidAlive(pid)) {
    killProcessTree(pid);
    await sleep(400);
    removePid(svc.name);
    const stillOpen = await isPortOpen(svc.port);
    if (stillOpen) {
      const msg = `${svc.name} (PID ${pid}) 已终止，但端口 ${svc.port} 仍被占用`;
      if (!silent) console.log(`[WARN] ${msg}`);
      return { name: svc.name, ok: false, message: msg };
    }
    const msg = `${svc.name} (PID ${pid}) 已停止`;
    if (!silent) console.log(`[STOP] ${msg}`);
    return { name: svc.name, ok: true, message: msg };
  }

  if (pid) removePid(svc.name);
  const portBusy = await isPortOpen(svc.port);
  if (portBusy) {
    const msg = `${svc.name} 未找到 PID 记录，但端口 ${svc.port} 被外部进程占用`;
    if (!silent) console.log(`[WARN] ${msg}`);
    return { name: svc.name, ok: false, message: msg };
  }
  const msg = `${svc.name} 未运行`;
  if (!silent) console.log(`[SKIP] ${msg}`);
  return { name: svc.name, ok: true, skipped: true, message: msg };
}

export async function getServicesStatus() {
  const services = loadServices();
  const list = [];
  for (const svc of services) {
    const pid = readPid(svc.name);
    const pidAlive = isPidAlive(pid);
    const portOpen = await isPortOpen(svc.port);
    const running = pidAlive || portOpen;
    list.push({
      ...svc,
      status: running ? 'RUNNING' : 'STOPPED',
      pid: pidAlive ? pid : null,
      external: !pidAlive && portOpen,
      portOpen,
      url: svc.url || (svc.port ? `http://localhost:${svc.port}/` : ''),
    });
  }
  return list;
}

export function readLogs(name, linesCount = 80) {
  const services = loadServices();
  selectTargets(services, [name]);
  const lf = logFile(name);
  if (!fs.existsSync(lf)) {
    return `[INFO] 暂无 ${name} 日志文件`;
  }
  const lines = fs.readFileSync(lf, 'utf8').split(/\r?\n/);
  return lines.slice(-Math.max(1, Number(linesCount) || 80)).join('\n');
}

export function addServiceConfig(input) {
  const name = String(input?.name || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(name)) {
    throw new Error('服务名只能包含字母、数字、下划线和短横线（1-32位）');
  }
  const command = String(input?.command || '').trim();
  if (!command) {
    throw new Error('启动命令不能为空');
  }
  const port = Number(input?.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('端口必须是 1-65535 之间的整数');
  }
  const argsRaw = Array.isArray(input?.args)
    ? input.args.map((a) => String(a).trim()).filter(Boolean)
    : String(input?.args || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

  const services = loadServices();
  if (services.some((s) => s.name === name)) {
    throw new Error(`服务名已存在: ${name}`);
  }

  const cwd = String(input?.cwd || '.').trim() || '.';
  const entry = {
    name,
    description: String(input?.description || '').trim(),
    cwd,
    command,
    args: argsRaw,
    port,
    url: String(input?.url || `http://localhost:${port}/`).trim(),
    readyTimeoutSec: Math.min(120, Math.max(5, Number(input?.readyTimeoutSec) || 20)),
  };

  services.push(entry);
  saveServices(services);
  return entry;
}

export async function removeServiceConfig(name) {
  const services = loadServices();
  const idx = services.findIndex((s) => s.name === name);
  if (idx === -1) {
    throw new Error(`未知服务: ${name}`);
  }
  const svc = services[idx];
  await stopService(svc, { silent: true });
  services.splice(idx, 1);
  saveServices(services);
  return { ok: true, name };
}

async function showStatus() {
  const list = await getServicesStatus();
  console.log('');
  console.log('NAME       STATUS   PID      PORT   URL                                 DESC');
  console.log('---------- -------- -------- ------ ----------------------------------- ------------------------------');
  for (const svc of list) {
    const pidStr = svc.pid ? String(svc.pid) : svc.external ? 'ext' : '-';
    console.log(
      `${svc.name.padEnd(10)} ${svc.status.padEnd(8)} ${pidStr.padEnd(8)} ${String(svc.port || '-').padEnd(6)} ${svc.url.padEnd(35)} ${svc.description || ''}`,
    );
  }
  console.log('');
}

function showHelp(services) {
  console.log(`
多 HTTP 服务启停管理工具（配置文件: services.json）

用法:
  .\\svc.cmd status               查看所有服务状态
  .\\svc.cmd start [name...]      启动全部或指定服务
  .\\svc.cmd stop [name...]       停止全部或指定服务
  .\\svc.cmd restart [name...]    重启全部或指定服务
  .\\svc.cmd logs <name> [lines]  查看服务最近日志（默认 40 行）
  .\\svc-gui.cmd                  打开可视化窗口版控制面板

当前已配置服务: ${services.map((s) => `${s.name}(:${s.port})`).join(', ')}
`);
}

async function main() {
  const [, , cmd = 'help', ...rest] = process.argv;
  const services = loadServices();

  switch (cmd) {
    case 'start': {
      for (const svc of selectTargets(services, rest)) {
        await startService(svc);
      }
      break;
    }
    case 'stop': {
      for (const svc of selectTargets(services, rest)) {
        await stopService(svc);
      }
      break;
    }
    case 'restart': {
      const targets = selectTargets(services, rest);
      for (const svc of targets) await stopService(svc);
      for (const svc of targets) await startService(svc);
      break;
    }
    case 'status': {
      await showStatus();
      break;
    }
    case 'logs': {
      const name = rest[0];
      if (!name) {
        console.error(`请指定服务名，例如: .\\svc.cmd logs ${services[0]?.name || 'server'} 40`);
        process.exit(1);
      }
      console.log(readLogs(name, Number(rest[1]) || 40));
      break;
    }
    case 'help':
    case '-h':
    case '--help':
    default:
      showHelp(services);
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntry) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
