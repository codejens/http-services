"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADMIN_HTML = void 0;
exports.ADMIN_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>res-config-server · 多项目热更配置后台</title>
<style>
  :root {
    --bg: #0f172a;
    --surface: #1e293b;
    --surface-2: #0b1220;
    --border: #334155;
    --text: #e2e8f0;
    --muted: #94a3b8;
    --primary: #3b82f6;
    --primary-hover: #2563eb;
    --success: #10b981;
    --success-hover: #059669;
    --danger: #ef4444;
    --danger-hover: #dc2626;
    --radius: 10px;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
    font-size: 14px;
    min-height: 100vh;
  }
  .hidden { display: none !important; }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; }
  .muted { color: var(--muted); }

  /* Buttons */
  button {
    background: var(--primary);
    color: #fff;
    border: none;
    border-radius: 7px;
    padding: 8px 15px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background .15s, opacity .15s;
    white-space: nowrap;
  }
  button:hover { background: var(--primary-hover); }
  button:disabled { opacity: .6; cursor: not-allowed; }
  button.secondary { background: #334155; }
  button.secondary:hover { background: #475569; }
  button.success { background: var(--success); }
  button.success:hover { background: var(--success-hover); }
  button.danger { background: rgba(239, 68, 68, .16); color: #fca5a5; }
  button.danger:hover { background: rgba(239, 68, 68, .28); }
  button.sm { padding: 5px 10px; font-size: 12px; border-radius: 6px; }
  button.ghost { background: transparent; color: var(--muted); padding: 6px 10px; }
  button.ghost:hover { background: rgba(255,255,255,.06); color: var(--text); }

  /* Inputs */
  label {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 12px;
  }
  label .req { color: #f87171; }
  input, select, textarea {
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 7px;
    padding: 9px 11px;
    font-size: 13px;
    font-family: inherit;
    width: 100%;
    outline: none;
    transition: border-color .15s;
  }
  input:focus, select:focus, textarea:focus { border-color: var(--primary); }
  input:disabled { opacity: .6; cursor: not-allowed; }
  textarea { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; min-height: 68px; resize: vertical; }

  .error-text {
    color: #fca5a5;
    background: rgba(239, 68, 68, .12);
    border: 1px solid rgba(239, 68, 68, .35);
    border-radius: 7px;
    padding: 8px 11px;
    font-size: 12px;
    margin: 0 0 12px;
  }

  /* Login Gate */
  .login-wrap {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }
  .login-card {
    width: 100%;
    max-width: 400px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 28px 26px;
    box-shadow: 0 16px 40px rgba(0, 0, 0, .35);
  }
  .login-card h1 {
    margin: 0 0 4px;
    font-size: 19px;
    font-weight: 700;
  }
  .login-card .subtitle {
    margin: 0 0 20px;
    font-size: 13px;
    color: var(--muted);
  }
  .login-card .hint {
    margin: 12px 0 0;
    font-size: 12px;
    color: var(--muted);
    line-height: 1.6;
  }
  .login-card .hint code {
    background: var(--surface-2);
    padding: 1px 6px;
    border-radius: 4px;
    color: #93c5fd;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  }

  /* Top Header */
  header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
  }
  .header-inner {
    max-width: 1080px;
    margin: 0 auto;
    padding: 0 20px;
    height: 58px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .brand {
    font-weight: 700;
    font-size: 15px;
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--success);
    display: inline-block;
  }
  .tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 100%;
  }
  .tab {
    background: transparent;
    color: var(--muted);
    border-radius: 0;
    height: 100%;
    padding: 0 16px;
    font-size: 14px;
    font-weight: 500;
    border-bottom: 2px solid transparent;
  }
  .tab:hover { background: transparent; color: var(--text); }
  .tab.active {
    color: #fff;
    border-bottom-color: var(--primary);
  }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  /* Main Container */
  main {
    max-width: 1080px;
    margin: 0 auto;
    padding: 24px 20px 48px;
  }
  .panel-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }
  .panel-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .count-pill {
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
    background: var(--surface);
    border: 1px solid var(--border);
    padding: 1px 8px;
    border-radius: 999px;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .toolbar select, .toolbar input {
    width: auto;
    min-width: 140px;
    padding: 7px 10px;
  }

  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .card-pad { padding: 20px; }

  .table-wrap { overflow-x: auto; }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  th, td {
    text-align: left;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }
  tbody tr:last-child td { border-bottom: none; }
  tbody tr:hover td { background: rgba(255, 255, 255, .02); }
  th {
    color: var(--muted);
    font-weight: 500;
    font-size: 12px;
    background: rgba(11, 18, 32, .45);
    white-space: nowrap;
  }
  .cell-main { font-weight: 500; color: var(--text); }
  .cell-sub { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .actions { display: flex; gap: 6px; align-items: center; flex-wrap: nowrap; }
  .empty {
    text-align: center;
    padding: 40px 20px;
    color: var(--muted);
    font-size: 13px;
  }

  .badge {
    display: inline-block;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }
  .badge.active { background: rgba(16, 185, 129, .18); color: #34d399; }
  .badge.inactive { background: rgba(148, 163, 184, .16); color: #cbd5e1; }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 12px;
  }
  .grid-2 label { margin-bottom: 0; }

  /* Collapsible Advanced */
  details.adv {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
    background: rgba(11, 18, 32, .4);
    margin: 4px 0 14px;
  }
  details.adv summary {
    cursor: pointer;
    font-size: 12px;
    color: var(--muted);
    user-select: none;
  }
  details.adv[open] summary { margin-bottom: 12px; color: var(--text); }
  .checkbox-line {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    color: var(--text);
    font-size: 13px;
    margin: 4px 0 0;
  }
  .checkbox-line input { width: auto; }

  /* Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, .72);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    z-index: 100;
  }
  .modal {
    width: 100%;
    max-width: 480px;
    max-height: 90vh;
    overflow-y: auto;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 24px 56px rgba(0, 0, 0, .5);
  }
  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border);
  }
  .modal-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .modal-body { padding: 18px 20px; }
  .modal-foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 14px 20px;
    border-top: 1px solid var(--border);
  }

  pre {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px;
    overflow: auto;
    margin: 14px 0 0;
    font-size: 12px;
    max-height: 360px;
  }

  .toast {
    position: fixed;
    right: 20px;
    bottom: 20px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    padding: 10px 16px;
    border-radius: 8px;
    font-size: 13px;
    display: none;
    z-index: 999;
    box-shadow: 0 10px 28px rgba(0,0,0,.45);
  }
  .toast.show { display: block; }
  .toast.err { border-color: var(--danger); color: #fca5a5; }
  .toast.ok { border-color: var(--success); color: #6ee7b7; }
</style>
</head>
<body>

<!-- Login Gate -->
<div id="loginView" class="login-wrap">
  <form id="loginForm" class="login-card">
    <h1>res-config-server</h1>
    <p class="subtitle">管理员登录 · 多项目热更配置后台</p>
    <label>管理员密钥 (ADMIN_TOKEN)
      <input id="loginToken" type="password" placeholder="请输入 ADMIN_TOKEN" autocomplete="current-password" />
    </label>
    <div id="loginError" class="error-text hidden"></div>
    <button type="submit" id="btnLogin" style="width:100%;padding:10px;">进入后台</button>
    <p class="hint">
      请输入管理员密钥 (ADMIN_TOKEN)，本地未配置 <code>.env</code> 时默认为 <code>dev-admin-token</code>。
    </p>
  </form>
</div>

<!-- Main App -->
<div id="appView" class="hidden">
  <header>
    <div class="header-inner">
      <div class="brand">
        <span class="dot"></span>
        <span>res-config-server</span>
      </div>
      <nav class="tabs">
        <button type="button" class="tab active" data-tab="projects">项目管理</button>
        <button type="button" class="tab" data-tab="releases">版本发布</button>
        <button type="button" class="tab" data-tab="tester">接口测试</button>
      </nav>
      <div class="header-actions">
        <button type="button" class="ghost sm" id="btnRefresh">刷新</button>
        <button type="button" class="ghost sm" id="btnLogout">退出</button>
      </div>
    </div>
  </header>

  <main>
    <!-- Tab 1: Projects -->
    <section id="tab-projects">
      <div class="panel-header">
        <h2 class="panel-title">项目管理 <span class="count-pill" id="projectCount">0</span></h2>
        <button type="button" id="btnOpenNewProject">+ 新建项目</button>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>项目</th>
                <th>默认 CDN</th>
                <th>发布密钥 (publishToken)</th>
                <th style="width:180px;">操作</th>
              </tr>
            </thead>
            <tbody id="projectsBody"></tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Tab 2: Releases -->
    <section id="tab-releases" class="hidden">
      <div class="panel-header">
        <h2 class="panel-title">版本发布 <span class="count-pill" id="releaseCount">0</span></h2>
        <div class="toolbar">
          <select id="fAppId"><option value="">全部项目</option></select>
          <input id="fEnv" placeholder="环境过滤 (如 prod)" />
          <button type="button" class="secondary sm" id="btnFilter">筛选</button>
          <button type="button" id="btnOpenNewRelease" class="success">+ 发布新版本</button>
        </div>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:84px;">状态</th>
                <th>项目</th>
                <th>版本 / Manifest</th>
                <th>槽位</th>
                <th>备注与时间</th>
                <th style="width:110px;">操作</th>
              </tr>
            </thead>
            <tbody id="releasesBody"></tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Tab 3: Tester -->
    <section id="tab-tester" class="hidden">
      <div class="panel-header">
        <h2 class="panel-title">接口测试 <span class="mono muted" style="font-weight:400;">GET /api/v1/res/config</span></h2>
      </div>
      <div class="card card-pad">
        <div class="grid-2" style="margin-bottom:14px;">
          <label>appId
            <input id="tAppId" placeholder="sgslg" />
          </label>
          <label>env
            <input id="tEnv" value="prod" />
          </label>
          <label>platform
            <input id="tPlatform" value="wechat" />
          </label>
          <label>appVersion
            <input id="tAppVersion" value="1.0" />
          </label>
        </div>
        <button type="button" id="btnTestQuery">发送查询</button>
        <pre id="testOutput">等待查询...</pre>
      </div>
    </section>
  </main>
</div>

<!-- Modal: Project -->
<div id="projectModal" class="modal-backdrop hidden">
  <form id="projectForm" class="modal">
    <div class="modal-head">
      <h3 id="projectModalTitle">新建项目</h3>
      <button type="button" class="ghost sm" data-close="projectModal">✕</button>
    </div>
    <div class="modal-body">
      <div id="projectError" class="error-text hidden"></div>
      <label>appId (唯一标识) <span class="req">*</span>
        <input id="pAppId" placeholder="如 sgslg" />
      </label>
      <label>项目名称 <span class="req">*</span>
        <input id="pName" placeholder="如 三国群英 SLG" />
      </label>
      <label>默认 CDN 地址 <span class="req">*</span>
        <input id="pCdnUrl" placeholder="https://cdn.example.com/sgslg/h5" />
      </label>
      <label style="margin-bottom:0;">rclone 远端路径（可选）
        <input id="pRclone" placeholder="如 r2:my-bucket/sgslg/h5" />
      </label>
    </div>
    <div class="modal-foot">
      <button type="button" class="secondary" data-close="projectModal">取消</button>
      <button type="submit" id="btnSaveProject">保存项目</button>
    </div>
  </form>
</div>

<!-- Modal: Release -->
<div id="releaseModal" class="modal-backdrop hidden">
  <form id="releaseForm" class="modal">
    <div class="modal-head">
      <h3>发布新版本</h3>
      <button type="button" class="ghost sm" data-close="releaseModal">✕</button>
    </div>
    <div class="modal-body">
      <div id="releaseError" class="error-text hidden"></div>
      <label>项目 (appId) <span class="req">*</span>
        <select id="rAppId"></select>
      </label>
      <label>资源版本 (resVersion) <span class="req">*</span>
        <input id="rResVersion" placeholder="如 20261228.1" />
      </label>
      <label>manifest 文件名 <span class="req">*</span>
        <input id="rManifest" placeholder="manifest.7a8b9c0d.json" />
      </label>
      <label>发版备注（可选）
        <input id="rRemark" placeholder="如 更新武将立绘" />
      </label>

      <details class="adv">
        <summary>高级选项（环境 / 平台 / 客户端版本 / 覆盖 CDN / 扩展 JSON）</summary>
        <div class="grid-2" style="margin-bottom:12px;">
          <label>环境 (env)
            <input id="rEnv" value="prod" />
          </label>
          <label>平台 (platform)
            <select id="rPlatform">
              <option value="all">all (通用)</option>
              <option value="wechat">wechat</option>
              <option value="bytedance">bytedance</option>
              <option value="web">web</option>
              <option value="ios">ios</option>
              <option value="android">android</option>
            </select>
          </label>
        </div>
        <div class="grid-2" style="margin-bottom:12px;">
          <label>客户端版本 (appVersion)
            <input id="rAppVersion" value="*" placeholder="* 或 1.0" />
          </label>
          <label>覆盖 CDN 地址（可选）
            <input id="rCdnUrl" placeholder="留空使用项目默认 CDN" />
          </label>
        </div>
        <label>扩展 JSON (extra，可选)
          <textarea id="rExtra" placeholder="{}"></textarea>
        </label>
        <label class="checkbox-line">
          <input id="rActivate" type="checkbox" checked />
          <span>立即生效 (activate)</span>
        </label>
      </details>
    </div>
    <div class="modal-foot">
      <button type="button" class="secondary" data-close="releaseModal">取消</button>
      <button type="submit" id="btnPublishRelease" class="success">提交发布</button>
    </div>
  </form>
</div>

<div class="toast" id="toast"></div>

<script>
(function() {
  var TOKEN_KEY = 'res_config_admin_token';
  var API_BASE = location.pathname.replace(/\\/admin\\/?$/, '').replace(/\\/+$/, '');
  var $ = function(id) { return document.getElementById(id); };
  var state = { token: '', projects: [], releases: [], activeTab: 'projects' };

  function toast(msg, type) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast show ' + (type === 'err' ? 'err' : 'ok');
    clearTimeout(el._timer);
    el._timer = setTimeout(function() { el.className = 'toast'; }, 2800);
  }

  function showError(id, msg) {
    var el = $(id);
    if (!msg) {
      el.textContent = '';
      el.classList.add('hidden');
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function maskToken(t) {
    if (!t || t.length < 10) return t || '';
    return t.slice(0, 6) + '...' + t.slice(-4);
  }

  function showLogin(errMsg) {
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
    showError('loginError', errMsg || '');
    $('loginToken').focus();
  }

  function showApp() {
    $('loginView').classList.add('hidden');
    $('appView').classList.remove('hidden');
  }

  function switchTab(name) {
    state.activeTab = name;
    document.querySelectorAll('.tab').forEach(function(btn) {
      btn.classList.toggle('active', btn.dataset.tab === name);
    });
    ['projects', 'releases', 'tester'].forEach(function(t) {
      $('tab-' + t).classList.toggle('hidden', t !== name);
    });
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  async function api(path, opts) {
    var headers = Object.assign({ 'Content-Type': 'application/json' }, (opts && opts.headers) || {});
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    var res = await fetch(API_BASE + path, Object.assign({}, opts, { headers: headers }));
    var data = await res.json().catch(function() { return {}; });
    if (res.status === 401) {
      state.token = '';
      localStorage.removeItem(TOKEN_KEY);
      closeModal('projectModal');
      closeModal('releaseModal');
      showLogin('管理员密钥无效或已失效，请重新输入 ADMIN_TOKEN');
      var err401 = new Error('Unauthorized');
      err401.isAuth = true;
      throw err401;
    }
    if (!res.ok) {
      throw new Error(data.message || ('请求失败 (HTTP ' + res.status + ')'));
    }
    return data;
  }

  function renderProjects() {
    $('projectCount').textContent = state.projects.length;
    var tbody = $('projectsBody');
    var rSelect = $('rAppId');
    var fSelect = $('fAppId');
    var prevR = rSelect.value;
    var prevF = fSelect.value;
    rSelect.innerHTML = '';
    fSelect.innerHTML = '<option value="">全部项目</option>';

    if (state.projects.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty">还没有项目，点击右上角「+ 新建项目」开始</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    state.projects.forEach(function(p) {
      var o1 = document.createElement('option');
      o1.value = p.appId;
      o1.textContent = p.name + ' (' + p.appId + ')';
      rSelect.appendChild(o1);

      var o2 = document.createElement('option');
      o2.value = p.appId;
      o2.textContent = p.name + ' (' + p.appId + ')';
      fSelect.appendChild(o2);

      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td><div class="cell-main">' + escapeHtml(p.name) + '</div><div class="cell-sub mono">' + escapeHtml(p.appId) + '</div></td>' +
        '<td class="mono">' + escapeHtml(p.defaultCdnUrl) + (p.rcloneRemote ? '<div class="cell-sub mono">rclone: ' + escapeHtml(p.rcloneRemote) + '</div>' : '') + '</td>' +
        '<td class="mono">' + escapeHtml(maskToken(p.publishToken)) + ' <button type="button" class="secondary sm" data-copy="' + escapeHtml(p.publishToken) + '">复制</button></td>' +
        '<td><div class="actions">' +
          '<button type="button" class="secondary sm" data-releases="' + escapeHtml(p.appId) + '">版本</button>' +
          '<button type="button" class="secondary sm" data-edit="' + escapeHtml(p.appId) + '">编辑</button>' +
          '<button type="button" class="danger sm" data-del="' + escapeHtml(p.appId) + '">删除</button>' +
        '</div></td>';
      tbody.appendChild(tr);
    });

    if (prevR) rSelect.value = prevR;
    if (prevF) fSelect.value = prevF;
    if (!$('tAppId').value && state.projects[0]) $('tAppId').value = state.projects[0].appId;

    tbody.querySelectorAll('button[data-copy]').forEach(function(btn) {
      btn.onclick = function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(btn.dataset.copy).then(function() {
            toast('已复制 publishToken');
          }).catch(function() {
            toast('复制失败，请手动复制', 'err');
          });
        } else {
          toast('当前浏览器不支持自动复制', 'err');
        }
      };
    });
    tbody.querySelectorAll('button[data-releases]').forEach(function(btn) {
      btn.onclick = function() {
        $('fAppId').value = btn.dataset.releases;
        switchTab('releases');
        refreshReleases().catch(function(e) { if (!e.isAuth) toast(e.message, 'err'); });
      };
    });
    tbody.querySelectorAll('button[data-edit]').forEach(function(btn) {
      btn.onclick = function() {
        var p = state.projects.find(function(x) { return x.appId === btn.dataset.edit; });
        if (!p) return;
        $('projectModalTitle').textContent = '编辑项目';
        $('pAppId').value = p.appId;
        $('pAppId').disabled = true;
        $('pName').value = p.name;
        $('pCdnUrl').value = p.defaultCdnUrl;
        $('pRclone').value = p.rcloneRemote || '';
        showError('projectError', '');
        openModal('projectModal');
      };
    });
    tbody.querySelectorAll('button[data-del]').forEach(function(btn) {
      btn.onclick = async function() {
        var id = btn.dataset.del;
        if (!confirm('确认删除项目 ' + id + ' 及其所有发布记录？')) return;
        try {
          await api('/api/v1/admin/projects/' + encodeURIComponent(id), { method: 'DELETE' });
          toast('已删除项目 ' + id);
          await refreshAll();
        } catch (e) {
          if (!e.isAuth) toast(e.message, 'err');
        }
      };
    });
  }

  function renderReleases() {
    $('releaseCount').textContent = state.releases.length;
    var tbody = $('releasesBody');
    if (state.releases.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty">暂无发布记录</td></tr>';
      return;
    }
    tbody.innerHTML = '';
    state.releases.forEach(function(r) {
      var timeStr = (r.activatedAt || r.createdAt || '').replace('T', ' ').slice(0, 19);
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td><span class="badge ' + (r.isActive ? 'active' : 'inactive') + '">' + (r.isActive ? '生效中' : '历史') + '</span></td>' +
        '<td class="mono">' + escapeHtml(r.appId) + '</td>' +
        '<td><div class="cell-main mono">' + escapeHtml(r.resVersion) + '</div><div class="cell-sub mono">' + escapeHtml(r.manifestFile) + '</div></td>' +
        '<td class="mono muted">' + escapeHtml(r.env + ' / ' + r.platform + ' / ' + r.appVersion) + '</td>' +
        '<td><div>' + escapeHtml(r.remark || '-') + '</div><div class="cell-sub mono">' + escapeHtml(timeStr) + '</div></td>' +
        '<td>' + (r.isActive ? '<span class="muted">-</span>' : '<button type="button" class="success sm" data-activate="' + escapeHtml(r.id) + '">回滚 / 生效</button>') + '</td>';
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('button[data-activate]').forEach(function(btn) {
      btn.onclick = async function() {
        try {
          await api('/api/v1/admin/releases/' + encodeURIComponent(btn.dataset.activate) + '/activate', { method: 'POST' });
          toast('已切换生效版本');
          await refreshReleases();
        } catch (e) {
          if (!e.isAuth) toast(e.message, 'err');
        }
      };
    });
  }

  async function refreshProjects() {
    var res = await api('/api/v1/admin/projects');
    state.projects = res.data || [];
    renderProjects();
  }

  async function refreshReleases() {
    var q = new URLSearchParams();
    if ($('fAppId').value) q.set('appId', $('fAppId').value);
    if ($('fEnv').value.trim()) q.set('env', $('fEnv').value.trim());
    var res = await api('/api/v1/admin/releases' + (q.toString() ? '?' + q.toString() : ''));
    state.releases = res.data || [];
    renderReleases();
  }

  async function refreshAll() {
    await refreshProjects();
    await refreshReleases();
  }

  // Tabs
  document.querySelectorAll('.tab').forEach(function(btn) {
    btn.onclick = function() { switchTab(btn.dataset.tab); };
  });

  // Modal close buttons / backdrop / Escape
  document.querySelectorAll('[data-close]').forEach(function(btn) {
    btn.onclick = function() { closeModal(btn.dataset.close); };
  });
  ['projectModal', 'releaseModal'].forEach(function(id) {
    $(id).addEventListener('click', function(e) {
      if (e.target === $(id)) closeModal(id);
    });
  });
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      closeModal('projectModal');
      closeModal('releaseModal');
    }
  });

  // Login
  $('loginForm').onsubmit = async function(e) {
    e.preventDefault();
    var token = ($('loginToken').value || '').trim();
    if (!token) {
      showError('loginError', '请输入管理员密钥 (ADMIN_TOKEN)');
      return;
    }
    showError('loginError', '');
    $('btnLogin').disabled = true;
    try {
      state.token = token;
      await refreshAll();
      localStorage.setItem(TOKEN_KEY, token);
      showApp();
      toast('已登录');
    } catch (err) {
      if (!err.isAuth) {
        showError('loginError', err.message);
      }
    } finally {
      $('btnLogin').disabled = false;
    }
  };

  $('btnRefresh').onclick = function() {
    refreshAll().then(function() { toast('已刷新'); }).catch(function(e) {
      if (!e.isAuth) toast(e.message, 'err');
    });
  };

  $('btnLogout').onclick = function() {
    state.token = '';
    localStorage.removeItem(TOKEN_KEY);
    $('loginToken').value = '';
    showLogin('');
  };

  $('btnFilter').onclick = function() {
    refreshReleases().catch(function(e) { if (!e.isAuth) toast(e.message, 'err'); });
  };

  // Open New Project Modal
  $('btnOpenNewProject').onclick = function() {
    $('projectModalTitle').textContent = '新建项目';
    $('pAppId').value = '';
    $('pAppId').disabled = false;
    $('pName').value = '';
    $('pCdnUrl').value = '';
    $('pRclone').value = '';
    showError('projectError', '');
    openModal('projectModal');
    $('pAppId').focus();
  };

  // Save Project
  $('projectForm').onsubmit = async function(e) {
    e.preventDefault();
    var appId = $('pAppId').value.trim();
    var name = $('pName').value.trim();
    var defaultCdnUrl = $('pCdnUrl').value.trim();
    var rcloneRemote = $('pRclone').value.trim();

    if (!appId || !name || !defaultCdnUrl) {
      showError('projectError', '请填写必填项：appId、项目名称和默认 CDN 地址');
      return;
    }
    showError('projectError', '');
    $('btnSaveProject').disabled = true;
    try {
      await api('/api/v1/admin/projects', {
        method: 'POST',
        body: JSON.stringify({
          appId: appId,
          name: name,
          defaultCdnUrl: defaultCdnUrl,
          rcloneRemote: rcloneRemote,
        }),
      });
      closeModal('projectModal');
      toast('项目已保存');
      await refreshAll();
    } catch (err) {
      if (!err.isAuth) showError('projectError', err.message);
    } finally {
      $('btnSaveProject').disabled = false;
    }
  };

  // Open New Release Modal
  $('btnOpenNewRelease').onclick = function() {
    if (state.projects.length === 0) {
      toast('请先新建一个项目', 'err');
      switchTab('projects');
      return;
    }
    if ($('fAppId').value) {
      $('rAppId').value = $('fAppId').value;
    }
    $('rResVersion').value = '';
    $('rManifest').value = '';
    $('rRemark').value = '';
    $('rEnv').value = 'prod';
    $('rPlatform').value = 'all';
    $('rAppVersion').value = '*';
    $('rCdnUrl').value = '';
    $('rExtra').value = '';
    $('rActivate').checked = true;
    showError('releaseError', '');
    openModal('releaseModal');
    $('rResVersion').focus();
  };

  // Publish Release
  $('releaseForm').onsubmit = async function(e) {
    e.preventDefault();
    var appId = $('rAppId').value;
    var resVersion = $('rResVersion').value.trim();
    var manifestFile = $('rManifest').value.trim();

    if (!appId || !resVersion || !manifestFile) {
      showError('releaseError', '请填写必填项：项目、资源版本和 manifest 文件名');
      return;
    }

    var extra = {};
    var rawExtra = $('rExtra').value.trim();
    if (rawExtra) {
      try {
        extra = JSON.parse(rawExtra);
      } catch (err) {
        showError('releaseError', '扩展 JSON (extra) 格式错误');
        return;
      }
    }

    showError('releaseError', '');
    $('btnPublishRelease').disabled = true;
    try {
      await api('/api/v1/admin/releases', {
        method: 'POST',
        body: JSON.stringify({
          appId: appId,
          env: $('rEnv').value.trim() || 'prod',
          platform: $('rPlatform').value,
          appVersion: $('rAppVersion').value.trim() || '*',
          resVersion: resVersion,
          manifestFile: manifestFile,
          cdnUrl: $('rCdnUrl').value.trim() || undefined,
          remark: $('rRemark').value.trim() || undefined,
          extra: extra,
          activate: $('rActivate').checked,
        }),
      });
      closeModal('releaseModal');
      toast('发布成功');
      await refreshReleases();
    } catch (err) {
      if (!err.isAuth) showError('releaseError', err.message);
    } finally {
      $('btnPublishRelease').disabled = false;
    }
  };

  // Tester
  $('btnTestQuery').onclick = async function() {
    var q = new URLSearchParams({
      appId: $('tAppId').value.trim(),
      env: $('tEnv').value.trim() || 'prod',
      platform: $('tPlatform').value.trim() || 'all',
      appVersion: $('tAppVersion').value.trim() || '*',
    });
    var url = API_BASE + '/api/v1/res/config?' + q.toString();
    try {
      var res = await fetch(url);
      var data = await res.json();
      $('testOutput').textContent = 'GET ' + url + ' -> HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2);
    } catch (err) {
      $('testOutput').textContent = '请求失败: ' + err.message;
    }
  };

  // Auto login if saved token exists
  var saved = localStorage.getItem(TOKEN_KEY);
  if (saved) {
    state.token = saved;
    $('loginToken').value = saved;
    refreshAll().then(function() {
      showApp();
    }).catch(function(err) {
      if (!err.isAuth) showLogin(err.message);
    });
  } else {
    showLogin('');
  }
})();
</script>
</body>
</html>
`;
