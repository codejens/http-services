import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  ROOT_DIR,
  STATE_DIR,
  addServiceConfig,
  getServicesStatus,
  isPortOpen,
  loadServices,
  readLogs,
  removeServiceConfig,
  startService,
  stopService,
} from './svc.mjs';
import { IMPORTER_PANEL_HTML, IMPORTER_SCRIPT } from './svc-importer-ui.mjs';

const DATA_DIR = process.env.ADMIN_DATA_DIR ? path.resolve(process.env.ADMIN_DATA_DIR) : STATE_DIR;
const HISTORY_FILE = path.join(DATA_DIR, 'import-history.json');

function loadImportHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveImportHistory(items) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(items.slice(0, 50), null, 2) + '\n', 'utf8');
}

const UI_HOST = process.env.ADMIN_HOST || process.env.SVC_UI_HOST || '127.0.0.1';
const UI_PORT = Number(process.env.ADMIN_PORT || process.env.SVC_UI_PORT || process.env.PORT) || 4173;
const UI_URL = `http://${UI_HOST}:${UI_PORT}/`;
const NO_OPEN =
  process.argv.includes('--no-open') ||
  process.env.NO_OPEN === '1' ||
  process.env.NO_OPEN === 'true' ||
  process.env.NODE_ENV === 'production';

function findBrowserExe() {
  if (process.platform !== 'win32') return null;
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function openDesktopWindow(url) {
  const exe = findBrowserExe();
  if (exe) {
    const child = spawn(exe, [`--app=${url}`, '--window-size=1040,760'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return;
  }
  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/d', '/s', '/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON 格式不正确'));
      }
    });
    req.on('error', reject);
  });
}

const HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Linxi 本地服务控制台</title>
  <style>
    :root {
      --bg: #f3f7f4;
      --card: #ffffff;
      --ink: #1d2f24;
      --muted: #5c7064;
      --line: #dbe6df;
      --primary: #2e8b57;
      --primary-hover: #257348;
      --danger: #c94a38;
      --danger-bg: #fdeceb;
      --ok-bg: #e6f6ec;
      --warn: #a86b00;
      --warn-bg: #fff5df;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 14px;
    }
    .wrap {
      max-width: 980px;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .title {
      font-size: 20px;
      font-weight: 700;
      margin: 0;
    }
    .subtitle {
      font-size: 12px;
      color: var(--muted);
      margin-top: 2px;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    button {
      border: 1px solid var(--line);
      background: #fff;
      color: var(--ink);
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #f2f6f3; }
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary {
      background: var(--primary);
      border-color: var(--primary);
      color: #fff;
    }
    .btn-primary:hover { background: var(--primary-hover); }
    .btn-danger {
      background: var(--danger-bg);
      border-color: #ebb3aa;
      color: var(--danger);
    }
    .btn-danger:hover { background: #fbdcd9; }
    .btn-sm { padding: 5px 10px; font-size: 12px; }
    .card {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 14px;
      box-shadow: 0 2px 10px rgba(46, 139, 87, 0.05);
    }
    .toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      background: #1d2f24;
      color: #fff;
      padding: 10px 16px;
      border-radius: 8px;
      font-size: 13px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s;
      max-width: 420px;
    }
    .toast.show { opacity: 0.96; }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      text-align: left;
      padding: 10px 8px;
      border-bottom: 1px solid #edf3ef;
      vertical-align: middle;
    }
    th {
      font-size: 12px;
      color: var(--muted);
      font-weight: 600;
    }
    tr:last-child td { border-bottom: none; }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
    }
    .badge-on { background: var(--ok-bg); color: var(--primary); }
    .badge-off { background: #eff2f0; color: var(--muted); }
    .badge-ext { background: var(--warn-bg); color: var(--warn); }
    .svc-name { font-weight: 700; }
    .svc-desc { font-size: 12px; color: var(--muted); }
    .actions { display: flex; gap: 6px; flex-wrap: wrap; }
    a { color: var(--primary); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-top: 10px;
    }
    .field { display: flex; flex-direction: column; gap: 4px; }
    .field.full { grid-column: 1 / -1; }
    label { font-size: 12px; color: var(--muted); font-weight: 600; }
    input {
      padding: 7px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-size: 13px;
      background: #f9fcfa;
    }
    input:focus { outline: none; border-color: var(--primary); background: #fff; }
    .log-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    pre {
      margin: 0;
      padding: 12px;
      border-radius: 8px;
      background: #141f18;
      color: #d6ebe0;
      font-family: Consolas, "Cascadia Mono", monospace;
      font-size: 12px;
      line-height: 1.5;
      max-height: 280px;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }
    .hidden { display: none; }
    @media (max-width: 720px) {
      .form-grid { grid-template-columns: 1fr; }
      table, thead, tbody, th, td, tr { display: block; }
      thead { display: none; }
      td { border-bottom: none; padding: 4px 0; }
      tr { border-bottom: 1px solid var(--line); padding: 10px 0; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div>
        <h1 class="title">Linxi 本地 HTTP 服务控制台</h1>
        <div class="subtitle">配置文件：services.json · 每 3 秒自动刷新状态</div>
      </div>
      <div class="toolbar">
        <button class="btn-primary" id="tabServices">服务监控</button>
        <button id="tabImporter">PDF 试卷导入</button>
        <button class="btn-primary" id="btnStartAll">全部启动</button>
        <button class="btn-danger" id="btnStopAll">全部停止</button>
        <button id="btnRefresh">刷新</button>
        <button id="btnToggleAdd">+ 添加 HTTP 服务</button>
      </div>
    </div>

    <div id="servicesView">

    <div id="addCard" class="card hidden">
      <div style="font-weight:700;margin-bottom:4px;">新增 HTTP 服务（自动写入 services.json）</div>
      <div class="form-grid">
        <div class="field">
          <label>服务名（英文唯一标识）*</label>
          <input id="fName" placeholder="例如：admin" />
        </div>
        <div class="field">
          <label>端口 *</label>
          <input id="fPort" type="number" placeholder="例如：5174" />
        </div>
        <div class="field">
          <label>说明</label>
          <input id="fDesc" placeholder="例如：管理后台 H5" />
        </div>
        <div class="field">
          <label>相对工作目录 (cwd)</label>
          <input id="fCwd" placeholder="例如：admin 或 ." />
        </div>
        <div class="field">
          <label>启动命令 *</label>
          <input id="fCmd" value="npm.cmd" />
        </div>
        <div class="field">
          <label>参数（空格分隔）</label>
          <input id="fArgs" value="run dev" />
        </div>
        <div class="field full">
          <label>访问地址 (url，留空自动用 http://localhost:端口/)</label>
          <input id="fUrl" placeholder="http://localhost:5174/" />
        </div>
      </div>
      <div class="toolbar" style="margin-top:12px;">
        <button class="btn-primary" id="btnSaveSvc">保存并加入列表</button>
        <button id="btnCancelAdd">取消</button>
      </div>
    </div>

    <div class="card">
      <table>
        <thead>
          <tr>
            <th>服务</th>
            <th>状态</th>
            <th>端口 / PID</th>
            <th>访问地址</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody id="svcBody"></tbody>
      </table>
    </div>

    <div id="logCard" class="card hidden">
      <div class="log-head">
        <strong id="logTitle">服务日志</strong>
        <div class="toolbar">
          <button class="btn-sm" id="btnRefreshLog">刷新日志</button>
          <button class="btn-sm" id="btnCloseLog">收起</button>
        </div>
      </div>
      <pre id="logContent">加载中...</pre>
    </div>
    </div>
    ${IMPORTER_PANEL_HTML}
  </div>
  <div id="toast" class="toast"></div>

  <script>
    let currentLogName = null;
    let busy = false;
    let toastTimer = null;

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
    }

    async function api(url, opts = {}) {
      const resp = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...opts,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || '请求失败');
      return data;
    }

    function escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    }

    async function loadStatus() {
      const data = await api('/api/services');
      if (data.mode === 'admin-only' && !window.__adminOnlySwitched) {
        window.__adminOnlySwitched = true;
        document.getElementById('tabImporter').click();
        return;
      }
      const tbody = document.getElementById('svcBody');
      if (!data.services.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="color:#5c7064;">暂无服务，点击右上角「+ 添加 HTTP 服务」新增。</td></tr>';
        return;
      }
      tbody.innerHTML = data.services.map((s) => {
        const badge = s.status === 'RUNNING'
          ? (s.external ? '<span class="badge badge-ext">外部占用</span>' : '<span class="badge badge-on">运行中</span>')
          : '<span class="badge badge-off">已停止</span>';
        const pidText = s.pid ? s.pid : (s.external ? '外部' : '-');
        const safeName = escapeHtml(s.name);
        return \`<tr>
          <td>
            <div class="svc-name">\${safeName}</div>
            <div class="svc-desc">\${escapeHtml(s.description || '')}</div>
          </td>
          <td>\${badge}</td>
          <td>:\${escapeHtml(s.port)} <span class="svc-desc">/ PID \${escapeHtml(pidText)}</span></td>
          <td><a href="\${escapeHtml(s.url)}" target="_blank" rel="noopener">\${escapeHtml(s.url)}</a></td>
          <td>
            <div class="actions">
              <button class="btn-sm btn-primary" onclick="doAction('start', '\${safeName}')" \${s.status === 'RUNNING' ? 'disabled' : ''}>启动</button>
              <button class="btn-sm btn-danger" onclick="doAction('stop', '\${safeName}')" \${s.status !== 'RUNNING' ? 'disabled' : ''}>停止</button>
              <button class="btn-sm" onclick="doAction('restart', '\${safeName}')">重启</button>
              <button class="btn-sm" onclick="openLogs('\${safeName}')">日志</button>
              <button class="btn-sm" onclick="removeSvc('\${safeName}')">删除</button>
            </div>
          </td>
        </tr>\`;
      }).join('');
    }

    async function doAction(action, name) {
      if (busy) return;
      busy = true;
      try {
        showToast(name ? \`正在对 \${name} 执行 \${action}...\` : \`正在执行全部 \${action}...\`);
        const res = await api(\`/api/services/\${action}\`, {
          method: 'POST',
          body: JSON.stringify(name ? { name } : {}),
        });
        const msgs = (res.results || []).map((r) => r.message).join('；');
        showToast(msgs || '操作完成');
        await loadStatus();
        if (currentLogName && (!name || currentLogName === name)) {
          await loadLogs(currentLogName);
        }
      } catch (err) {
        showToast(err.message);
      } finally {
        busy = false;
      }
    }

    async function loadLogs(name) {
      try {
        const res = await api(\`/api/services/\${encodeURIComponent(name)}/logs?lines=100\`);
        document.getElementById('logContent').textContent = res.logs || '(暂无日志)';
        const pre = document.getElementById('logContent');
        pre.scrollTop = pre.scrollHeight;
      } catch (err) {
        document.getElementById('logContent').textContent = err.message;
      }
    }

    function openLogs(name) {
      currentLogName = name;
      document.getElementById('logTitle').textContent = \`服务日志：\${name}\`;
      document.getElementById('logCard').classList.remove('hidden');
      loadLogs(name);
    }

    async function removeSvc(name) {
      if (!confirm(\`确定要从 services.json 移除「\${name}」吗？（若运行中会先停止）\`)) return;
      try {
        await api(\`/api/services/config/\${encodeURIComponent(name)}\`, { method: 'DELETE' });
        if (currentLogName === name) {
          currentLogName = null;
          document.getElementById('logCard').classList.add('hidden');
        }
        showToast(\`已移除 \${name}\`);
        await loadStatus();
      } catch (err) {
        showToast(err.message);
      }
    }

    document.getElementById('btnStartAll').onclick = () => doAction('start');
    document.getElementById('btnStopAll').onclick = () => doAction('stop');
    document.getElementById('btnRefresh').onclick = () => loadStatus().then(() => showToast('已刷新'));
    document.getElementById('btnToggleAdd').onclick = () => document.getElementById('addCard').classList.toggle('hidden');
    document.getElementById('btnCancelAdd').onclick = () => document.getElementById('addCard').classList.add('hidden');
    document.getElementById('btnRefreshLog').onclick = () => currentLogName && loadLogs(currentLogName);
    document.getElementById('btnCloseLog').onclick = () => {
      currentLogName = null;
      document.getElementById('logCard').classList.add('hidden');
    };

    document.getElementById('btnSaveSvc').onclick = async () => {
      try {
        const entry = await api('/api/services/config', {
          method: 'POST',
          body: JSON.stringify({
            name: document.getElementById('fName').value,
            port: Number(document.getElementById('fPort').value),
            description: document.getElementById('fDesc').value,
            cwd: document.getElementById('fCwd').value || '.',
            command: document.getElementById('fCmd').value,
            args: document.getElementById('fArgs').value,
            url: document.getElementById('fUrl').value,
          }),
        });
        document.getElementById('addCard').classList.add('hidden');
        document.getElementById('fName').value = '';
        document.getElementById('fPort').value = '';
        document.getElementById('fDesc').value = '';
        document.getElementById('fCwd').value = '';
        document.getElementById('fUrl').value = '';
        showToast(\`已添加服务 \${entry.name}\`);
        await loadStatus();
      } catch (err) {
        showToast(err.message);
      }
    };

    document.getElementById('tabServices').onclick = () => {
      document.getElementById('servicesView').classList.remove('hidden');
      document.getElementById('importerView').classList.add('hidden');
      document.getElementById('tabServices').classList.add('btn-primary');
      document.getElementById('tabImporter').classList.remove('btn-primary');
    };
    document.getElementById('tabImporter').onclick = () => {
      document.getElementById('servicesView').classList.add('hidden');
      document.getElementById('importerView').classList.remove('hidden');
      document.getElementById('tabImporter').classList.add('btn-primary');
      document.getElementById('tabServices').classList.remove('btn-primary');
    };

    ${IMPORTER_SCRIPT}

    loadStatus();
    setInterval(() => {
      if (!busy) {
        loadStatus().catch(() => {});
        if (currentLogName) loadLogs(currentLogName);
      }
    }, 3000);
  </script>
</body>
</html>`;

async function handleRequest(req, res) {
  const urlObj = new URL(req.url || '/', UI_URL);
  const pathname = urlObj.pathname;

  try {
    if (req.method === 'GET' && pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { status: 'ok', service: 'linxi-admin' });
      return;
    }

    if (req.method === 'GET' && (pathname === '/vendor/pdf.min.mjs' || pathname === '/vendor/pdf.worker.min.mjs')) {
      const base = path.basename(pathname);
      const candidates = [
        path.join(ROOT_DIR, 'node_modules/pdfjs-dist/build', base),
        path.join(ROOT_DIR, 'server/node_modules/pdfjs-dist/build', base),
      ];
      const file = candidates.find((p) => fs.existsSync(p));
      if (!file) {
        sendJson(res, 404, { error: 'pdfjs-dist 未安装，请先执行 npm install' });
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      fs.createReadStream(file).pipe(res);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/services') {
      if (!fs.existsSync(path.join(ROOT_DIR, 'services.json'))) {
        sendJson(res, 200, { services: [], mode: 'admin-only' });
        return;
      }
      const services = await getServicesStatus();
      sendJson(res, 200, { services });
      return;
    }

    if (req.method === 'POST' && ['/api/services/start', '/api/services/stop', '/api/services/restart'].includes(pathname)) {
      const body = await readBody(req);
      const services = loadServices();
      const targets = body.name ? services.filter((s) => s.name === body.name) : services;
      if (body.name && targets.length === 0) {
        sendJson(res, 404, { error: `未知服务: ${body.name}` });
        return;
      }
      const action = pathname.split('/').pop();
      const results = [];
      if (action === 'start') {
        for (const s of targets) results.push(await startService(s, { silent: true }));
      } else if (action === 'stop') {
        for (const s of targets) results.push(await stopService(s, { silent: true }));
      } else {
        for (const s of targets) await stopService(s, { silent: true });
        for (const s of targets) results.push(await startService(s, { silent: true }));
      }
      sendJson(res, 200, { results });
      return;
    }

    const logMatch = pathname.match(/^\/api\/services\/([^/]+)\/logs$/);
    if (req.method === 'GET' && logMatch) {
      const name = decodeURIComponent(logMatch[1]);
      const lines = Number(urlObj.searchParams.get('lines')) || 100;
      const logs = readLogs(name, lines);
      sendJson(res, 200, { name, logs });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ai-parse') {
      const body = await readBody(req);
      const apiKey = String(body.apiKey || '').trim();
      if (!apiKey) {
        sendJson(res, 400, { error: '请填写 API Key' });
        return;
      }
      const images = Array.isArray(body.images) ? body.images : [];
      if (images.length === 0) {
        sendJson(res, 400, { error: '缺少待识别图片' });
        return;
      }
      const provider = String(body.provider || 'openai').trim().toLowerCase();
      const model = String(body.model || 'qwen-vl-max').trim();
      const baseUrl = String(body.baseUrl || 'https://dashscope.aliyuncs.com/compatible-mode').trim().replace(/\/$/, '');
      const prompt = String(body.prompt || '');

      let text = '';
      if (provider === 'gemini') {
        const parts = [{ text: prompt }];
        for (const dataUrl of images) {
          const b64 = String(dataUrl).split(',')[1] || '';
          parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } });
        }
        const resp = await fetch(`${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts }] }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          sendJson(res, resp.status, { error: data?.error?.message || 'Gemini 接口调用失败' });
          return;
        }
        text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        const content = [{ type: 'text', text: prompt }];
        for (const dataUrl of images) {
          content.push({ type: 'image_url', image_url: { url: String(dataUrl) } });
        }
        const resp = await fetch(`${baseUrl}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, messages: [{ role: 'user', content }] }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          sendJson(res, resp.status, { error: data?.error?.message || data?.message || '模型接口调用失败' });
          return;
        }
        text = data?.choices?.[0]?.message?.content || '';
      }
      sendJson(res, 200, { text });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/import-paper') {
      const body = await readBody(req);
      const payload = body.payload;
      if (!payload || typeof payload !== 'object') {
        sendJson(res, 400, { error: '缺少试卷 JSON 数据' });
        return;
      }
      const crops = Array.isArray(body.crops) ? body.crops : [];
      let apiBase = String(process.env.LINXI_API_URL || '').trim().replace(/\/$/, '');
      if (!apiBase) {
        const services = loadServices();
        const serverSvc = services.find((s) => s.name === 'server');
        const serverPort = serverSvc?.port || 3001;

        if (!(await isPortOpen(serverPort))) {
          if (!serverSvc) {
            sendJson(res, 503, { error: `后端端口 ${serverPort} 未启动，且 services.json 中未找到 server` });
            return;
          }
          const started = await startService(serverSvc, { silent: true });
          if (!started.ok) {
            sendJson(res, 503, { error: `自动启动后端失败：${started.message}` });
            return;
          }
        }
        apiBase = `http://127.0.0.1:${serverPort}`;
      }
      const loginResp = await fetch(`${apiBase}/api/auth/demo-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'teacher', platform: 'local' }),
      });
      const loginData = await loginResp.json();
      if (!loginResp.ok) {
        sendJson(res, loginResp.status, { error: loginData?.message || '后端登录失败' });
        return;
      }
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${loginData.token}` };

      const uploadedCrops = [];
      for (const c of crops) {
        if (c.uploadedUrl) {
          uploadedCrops.push(c.uploadedUrl);
          continue;
        }
        const up = await fetch(`${apiBase}/api/papers/upload-image`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ filename: c.filename || 'crop.png', dataUrl: c.dataUrl }),
        });
        const upData = await up.json();
        if (!up.ok) {
          sendJson(res, up.status, { error: upData?.message || '配图上传失败' });
          return;
        }
        uploadedCrops.push(upData.url);
      }

      const impResp = await fetch(`${apiBase}/api/papers/import`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const impData = await impResp.json();
      if (!impResp.ok) {
        sendJson(res, impResp.status, { error: impData?.message || '试卷入库失败' });
        return;
      }
      sendJson(res, 200, { ...impData, uploadedCrops });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/import-history') {
      sendJson(res, 200, { items: loadImportHistory() });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/import-history') {
      const body = await readBody(req);
      const items = loadImportHistory();
      const now = new Date().toISOString();
      const id = body.id ? String(body.id) : `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entry = {
        id,
        status: body.status === 'imported' ? 'imported' : 'draft',
        title: String(body.title || '未命名试卷').slice(0, 120),
        sourcePdf: String(body.sourcePdf || ''),
        answerPdf: String(body.answerPdf || ''),
        model: String(body.model || ''),
        questionCount: Number(body.questionCount) || 0,
        paperId: body.paperId ? String(body.paperId) : null,
        jsonText: String(body.jsonText || ''),
        updatedAt: now,
      };
      const idx = items.findIndex((i) => i.id === id);
      if (idx >= 0) items.splice(idx, 1);
      items.unshift(entry);
      saveImportHistory(items);
      sendJson(res, 200, { item: entry });
      return;
    }

    const histDelMatch = pathname.match(/^\/api\/import-history\/([^/]+)$/);
    if (req.method === 'DELETE' && histDelMatch) {
      const id = decodeURIComponent(histDelMatch[1]);
      const items = loadImportHistory().filter((i) => i.id !== id);
      saveImportHistory(items);
      sendJson(res, 200, { ok: true, id });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/services/config') {
      const body = await readBody(req);
      const entry = addServiceConfig(body);
      sendJson(res, 201, entry);
      return;
    }

    const delMatch = pathname.match(/^\/api\/services\/config\/([^/]+)$/);
    if (req.method === 'DELETE' && delMatch) {
      const name = decodeURIComponent(delMatch[1]);
      const result = await removeServiceConfig(name);
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (err) {
    sendJson(res, 400, { error: err?.message || '请求处理失败' });
  }
}

async function main() {
  if (await isPortOpen(UI_PORT)) {
    console.log(`控制面板已在运行: ${UI_URL}`);
    if (!NO_OPEN) openDesktopWindow(UI_URL);
    return;
  }

  const server = http.createServer(handleRequest);
  server.listen(UI_PORT, UI_HOST, () => {
    console.log(`Linxi 服务控制台已启动: ${UI_URL}`);
    if (!NO_OPEN) openDesktopWindow(UI_URL);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
