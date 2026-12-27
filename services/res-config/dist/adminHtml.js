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
    --panel: #1e293b;
    --panel-2: #0b1220;
    --border: #334155;
    --text: #e2e8f0;
    --muted: #94a3b8;
    --primary: #3b82f6;
    --primary-hover: #2563eb;
    --success: #10b981;
    --danger: #ef4444;
    --warn: #f59e0b;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
    font-size: 14px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 20px;
    background: var(--panel-2);
    border-bottom: 1px solid var(--border);
  }
  .brand { font-weight: 700; font-size: 16px; display: flex; align-items: center; gap: 8px; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); display: inline-block; }
  .dot.ok { background: var(--success); }
  .dot.err { background: var(--danger); }
  .auth-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  main { max-width: 1200px; margin: 0 auto; padding: 20px; display: grid; gap: 18px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 18px; }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px;
  }
  .card h2 {
    margin: 0 0 12px;
    font-size: 15px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 10px; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
  input, select, textarea {
    background: var(--panel-2);
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 6px;
    padding: 7px 10px;
    font-size: 13px;
    font-family: inherit;
    width: 100%;
  }
  textarea { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; min-height: 60px; resize: vertical; }
  button {
    background: var(--primary);
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 7px 14px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background .15s;
  }
  button:hover { background: var(--primary-hover); }
  button.secondary { background: #334155; }
  button.secondary:hover { background: #475569; }
  button.success { background: var(--success); }
  button.danger { background: var(--danger); }
  button.sm { padding: 4px 9px; font-size: 12px; }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
  th { color: var(--muted); font-weight: 500; font-size: 12px; white-space: nowrap; }
  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }
  .badge.active { background: rgba(16, 185, 129, .18); color: #34d399; }
  .badge.inactive { background: rgba(148, 163, 184, .18); color: #cbd5e1; }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; }
  .muted { color: var(--muted); }
  .toast {
    position: fixed;
    right: 20px;
    bottom: 20px;
    background: #0b1220;
    border: 1px solid var(--border);
    padding: 10px 16px;
    border-radius: 8px;
    font-size: 13px;
    display: none;
    z-index: 999;
    box-shadow: 0 8px 24px rgba(0,0,0,.4);
  }
  .toast.show { display: block; }
  .toast.err { border-color: var(--danger); color: #fca5a5; }
  .toast.ok { border-color: var(--success); color: #6ee7b7; }
  pre {
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    overflow: auto;
    margin: 10px 0 0;
    font-size: 12px;
    max-height: 260px;
  }
  .inline-actions { display: flex; gap: 6px; align-items: center; flex-wrap: nowrap; }
  .checkbox-line { display: flex; flex-direction: row; align-items: center; gap: 8px; color: var(--text); font-size: 13px; margin: 6px 0 12px; }
  .checkbox-line input { width: auto; }
</style>
</head>
<body>
<header>
  <div class="brand">
    <span class="dot" id="statusDot"></span>
    <span>res-config-server</span>
    <span class="muted" style="font-weight:400;font-size:13px;">多项目热更配置后台</span>
  </div>
  <div class="auth-bar">
    <input id="adminToken" type="password" placeholder="输入 ADMIN_TOKEN" style="width:220px;" />
    <button id="btnConnect">连接 / 刷新</button>
    <span id="statusText" class="muted" style="font-size:12px;">未连接</span>
  </div>
</header>

<main>
  <div class="grid-2">
    <!-- Create / Edit Project -->
    <section class="card">
      <h2>新增 / 更新项目</h2>
      <div class="row">
        <label>appId (唯一标识)
          <input id="pAppId" placeholder="如 sgslg" />
        </label>
        <label>项目名称
          <input id="pName" placeholder="如 三国群英 SLG" />
        </label>
      </div>
      <div class="row">
        <label>默认 CDN 根地址 (defaultCdnUrl)
          <input id="pCdnUrl" placeholder="https://cdn.example.com/sgslg/h5" />
        </label>
      </div>
      <div class="row">
        <label>rclone 远端路径 (可选)
          <input id="pRclone" placeholder="如 r2:my-bucket/sgslg/h5" />
        </label>
      </div>
      <button id="btnSaveProject">保存项目</button>
    </section>

    <!-- Publish Release -->
    <section class="card">
      <h2>发布新版本</h2>
      <div class="row">
        <label>项目 (appId)
          <select id="rAppId"></select>
        </label>
        <label>环境 (env)
          <input id="rEnv" value="prod" />
        </label>
      </div>
      <div class="row">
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
        <label>客户端版本 (appVersion)
          <input id="rAppVersion" value="*" placeholder="* 或 1.0" />
        </label>
      </div>
      <div class="row">
        <label>资源版本 (resVersion)
          <input id="rResVersion" placeholder="如 20261227.1" />
        </label>
        <label>manifest 文件名
          <input id="rManifest" placeholder="manifest.7a8b9c0d.json" />
        </label>
      </div>
      <div class="row">
        <label>覆盖 CDN 地址 (可选)
          <input id="rCdnUrl" placeholder="留空则使用项目默认 CDN" />
        </label>
        <label>发版备注
          <input id="rRemark" placeholder="如 更新武将立绘" />
        </label>
      </div>
      <label>扩展 JSON (extra，可选)
        <textarea id="rExtra" placeholder='{}'></textarea>
      </label>
      <label class="checkbox-line">
        <input id="rActivate" type="checkbox" checked />
        <span>立即生效 (activate)</span>
      </label>
      <button id="btnPublishRelease" class="success">提交发布</button>
    </section>
  </div>

  <!-- Projects List -->
  <section class="card">
    <h2>项目列表 <span class="muted" id="projectCount" style="font-size:12px;">0</span></h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>appId</th>
            <th>名称</th>
            <th>默认 CDN</th>
            <th>rclone Remote</th>
            <th>publishToken (构建脚本用)</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody id="projectsBody"></tbody>
      </table>
    </div>
  </section>

  <!-- Release History -->
  <section class="card">
    <h2>
      <span>发布历史与一键回滚</span>
      <span class="inline-actions">
        <select id="fAppId" style="width:150px;"><option value="">全部项目</option></select>
        <input id="fEnv" placeholder="环境过滤 (如 prod)" style="width:130px;" />
        <button id="btnFilter" class="secondary sm">筛选</button>
      </span>
    </h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>状态</th>
            <th>项目</th>
            <th>槽位 (env / platform / appVersion)</th>
            <th>resVersion</th>
            <th>manifestFile</th>
            <th>备注</th>
            <th>时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody id="releasesBody"></tbody>
      </table>
    </div>
  </section>

  <!-- Client Config Tester -->
  <section class="card">
    <h2>客户端配置查询测试 (GET /api/v1/res/config)</h2>
    <div class="row">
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
    <button id="btnTestQuery" class="secondary">查询</button>
    <pre id="testOutput">等待查询...</pre>
  </section>
</main>

<div class="toast" id="toast"></div>

<script>
(function() {
  const TOKEN_KEY = 'res_config_admin_token';
  const $ = (id) => document.getElementById(id);
  const state = { projects: [], releases: [] };

  function toast(msg, type) {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast show ' + (type === 'err' ? 'err' : 'ok');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.className = 'toast'; }, 2800);
  }

  function getToken() {
    return ($('adminToken').value || '').trim();
  }

  function setStatus(ok, text) {
    $('statusDot').className = 'dot ' + (ok ? 'ok' : 'err');
    $('statusText').textContent = text;
  }

  async function api(path, opts) {
    const token = getToken();
    const headers = Object.assign({ 'Content-Type': 'application/json' }, (opts && opts.headers) || {});
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(path, Object.assign({}, opts, { headers }));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || ('HTTP ' + res.status));
    }
    return data;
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

  function renderProjects() {
    $('projectCount').textContent = state.projects.length + ' 个项目';
    const tbody = $('projectsBody');
    tbody.innerHTML = '';
    const rSelect = $('rAppId');
    const fSelect = $('fAppId');
    const prevR = rSelect.value;
    const prevF = fSelect.value;
    rSelect.innerHTML = '';
    fSelect.innerHTML = '<option value="">全部项目</option>';

    state.projects.forEach((p) => {
      const o1 = document.createElement('option');
      o1.value = p.appId; o1.textContent = p.appId + ' (' + p.name + ')';
      rSelect.appendChild(o1);
      const o2 = document.createElement('option');
      o2.value = p.appId; o2.textContent = p.appId;
      fSelect.appendChild(o2);

      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td class="mono">' + escapeHtml(p.appId) + '</td>' +
        '<td>' + escapeHtml(p.name) + '</td>' +
        '<td class="mono">' + escapeHtml(p.defaultCdnUrl) + '</td>' +
        '<td class="mono muted">' + escapeHtml(p.rcloneRemote || '-') + '</td>' +
        '<td class="mono">' + escapeHtml(maskToken(p.publishToken)) + ' <button class="secondary sm" data-copy="' + escapeHtml(p.publishToken) + '">复制</button></td>' +
        '<td class="inline-actions">' +
          '<button class="secondary sm" data-edit="' + escapeHtml(p.appId) + '">编辑</button>' +
          '<button class="danger sm" data-del="' + escapeHtml(p.appId) + '">删除</button>' +
        '</td>';
      tbody.appendChild(tr);
    });

    if (prevR) rSelect.value = prevR;
    if (prevF) fSelect.value = prevF;
    if (!$('tAppId').value && state.projects[0]) $('tAppId').value = state.projects[0].appId;

    tbody.querySelectorAll('button[data-copy]').forEach((btn) => {
      btn.onclick = () => {
        navigator.clipboard.writeText(btn.dataset.copy).then(() => toast('已复制 publishToken'));
      };
    });
    tbody.querySelectorAll('button[data-edit]').forEach((btn) => {
      btn.onclick = () => {
        const p = state.projects.find((x) => x.appId === btn.dataset.edit);
        if (!p) return;
        $('pAppId').value = p.appId;
        $('pName').value = p.name;
        $('pCdnUrl').value = p.defaultCdnUrl;
        $('pRclone').value = p.rcloneRemote || '';
      };
    });
    tbody.querySelectorAll('button[data-del]').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.del;
        if (!confirm('确认删除项目 ' + id + ' 及其所有发布记录？')) return;
        try {
          await api('/api/v1/admin/projects/' + encodeURIComponent(id), { method: 'DELETE' });
          toast('已删除项目 ' + id);
          await refreshAll();
        } catch (e) {
          toast(e.message, 'err');
        }
      };
    });
  }

  function renderReleases() {
    const tbody = $('releasesBody');
    tbody.innerHTML = '';
    if (state.releases.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted" style="text-align:center;">暂无发布记录</td></tr>';
      return;
    }
    state.releases.forEach((r) => {
      const tr = document.createElement('tr');
      const timeStr = (r.activatedAt || r.createdAt || '').replace('T', ' ').slice(0, 19);
      tr.innerHTML =
        '<td><span class="badge ' + (r.isActive ? 'active' : 'inactive') + '">' + (r.isActive ? '生效中' : '历史') + '</span></td>' +
        '<td class="mono">' + escapeHtml(r.appId) + '</td>' +
        '<td class="mono">' + escapeHtml(r.env + ' / ' + r.platform + ' / ' + r.appVersion) + '</td>' +
        '<td class="mono">' + escapeHtml(r.resVersion) + '</td>' +
        '<td class="mono">' + escapeHtml(r.manifestFile) + '</td>' +
        '<td>' + escapeHtml(r.remark || '-') + '</td>' +
        '<td class="muted mono">' + escapeHtml(timeStr) + '</td>' +
        '<td>' + (r.isActive ? '<span class="muted">-</span>' : '<button class="success sm" data-activate="' + escapeHtml(r.id) + '">生效 / 回滚</button>') + '</td>';
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('button[data-activate]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api('/api/v1/admin/releases/' + encodeURIComponent(btn.dataset.activate) + '/activate', { method: 'POST' });
          toast('已切换生效版本');
          await refreshReleases();
        } catch (e) {
          toast(e.message, 'err');
        }
      };
    });
  }

  async function refreshProjects() {
    const res = await api('/api/v1/admin/projects');
    state.projects = res.data || [];
    renderProjects();
  }

  async function refreshReleases() {
    const q = new URLSearchParams();
    if ($('fAppId').value) q.set('appId', $('fAppId').value);
    if ($('fEnv').value.trim()) q.set('env', $('fEnv').value.trim());
    const res = await api('/api/v1/admin/releases' + (q.toString() ? '?' + q.toString() : ''));
    state.releases = res.data || [];
    renderReleases();
  }

  async function refreshAll() {
    try {
      await refreshProjects();
      await refreshReleases();
      localStorage.setItem(TOKEN_KEY, getToken());
      setStatus(true, '已连接');
    } catch (e) {
      setStatus(false, e.message);
      toast(e.message, 'err');
    }
  }

  $('btnConnect').onclick = refreshAll;
  $('btnFilter').onclick = () => refreshReleases().catch((e) => toast(e.message, 'err'));

  $('btnSaveProject').onclick = async () => {
    try {
      await api('/api/v1/admin/projects', {
        method: 'POST',
        body: JSON.stringify({
          appId: $('pAppId').value.trim(),
          name: $('pName').value.trim(),
          defaultCdnUrl: $('pCdnUrl').value.trim(),
          rcloneRemote: $('pRclone').value.trim(),
        }),
      });
      toast('项目已保存');
      await refreshAll();
    } catch (e) {
      toast(e.message, 'err');
    }
  };

  $('btnPublishRelease').onclick = async () => {
    let extra = {};
    const rawExtra = $('rExtra').value.trim();
    if (rawExtra) {
      try {
        extra = JSON.parse(rawExtra);
      } catch {
        toast('extra JSON 格式错误', 'err');
        return;
      }
    }
    try {
      await api('/api/v1/admin/releases', {
        method: 'POST',
        body: JSON.stringify({
          appId: $('rAppId').value,
          env: $('rEnv').value.trim() || 'prod',
          platform: $('rPlatform').value,
          appVersion: $('rAppVersion').value.trim() || '*',
          resVersion: $('rResVersion').value.trim(),
          manifestFile: $('rManifest').value.trim(),
          cdnUrl: $('rCdnUrl').value.trim() || undefined,
          remark: $('rRemark').value.trim() || undefined,
          extra,
          activate: $('rActivate').checked,
        }),
      });
      toast('发布成功');
      await refreshReleases();
    } catch (e) {
      toast(e.message, 'err');
    }
  };

  $('btnTestQuery').onclick = async () => {
    const q = new URLSearchParams({
      appId: $('tAppId').value.trim(),
      env: $('tEnv').value.trim() || 'prod',
      platform: $('tPlatform').value.trim() || 'all',
      appVersion: $('tAppVersion').value.trim() || '*',
    });
    const url = '/api/v1/res/config?' + q.toString();
    try {
      const res = await fetch(url);
      const data = await res.json();
      $('testOutput').textContent = 'GET ' + url + ' -> HTTP ' + res.status + '\\n' + JSON.stringify(data, null, 2);
    } catch (e) {
      $('testOutput').textContent = '请求失败: ' + e.message;
    }
  };

  const saved = localStorage.getItem(TOKEN_KEY);
  if (saved) {
    $('adminToken').value = saved;
    refreshAll();
  }
})();
</script>
</body>
</html>
`;
