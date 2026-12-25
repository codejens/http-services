const TOKEN_KEY = 'ops_panel_token'
const state = {
  overview: null,
  proxyService: '',
  proxyConfigs: { caddy: '', nginx: '' },
  proxyTab: 'caddy',
  logApp: '',
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

if (!getToken()) {
  location.replace('/login.html')
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + getToken(),
      ...(opts.headers || {}),
    },
  })
  if (res.status === 401) {
    localStorage.removeItem(TOKEN_KEY)
    location.replace('/login.html')
    throw new Error('登录已过期')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) {
    throw new Error(data.msg || `请求失败 (${res.status})`)
  }
  return data
}

function toast(msg, type = 'ok') {
  const el = document.getElementById('toast')
  el.textContent = msg
  el.className = `toast ${type}`
  clearTimeout(window.__toastTimer)
  window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 3200)
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden')
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden')
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function fmtBytes(bytes) {
  if (!bytes) return '-'
  const mb = bytes / 1024 / 1024
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`
}

function fmtUptime(ms) {
  if (!ms) return '-'
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

function envToText(env = {}) {
  return Object.entries(env)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n')
}

function textToEnv(text = '') {
  const env = {}
  for (const line of String(text).split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx <= 0) continue
    env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim()
  }
  return env
}

function statusBadge(status) {
  const map = {
    online: ['运行中', 'chip-ok'],
    stopped: ['已停止', 'chip-warn'],
    errored: ['异常', 'chip-danger'],
    not_started: ['未启动', 'chip-muted'],
    unknown: ['未知', 'chip-muted'],
  }
  const [label, cls] = map[status] || [status || '未知', 'chip-muted']
  return `<span class="chip ${cls}">${esc(label)}</span>`
}

function showTerminal(title, text, showRefreshLogs = false) {
  document.getElementById('terminalTitle').textContent = title
  document.getElementById('terminalOutput').textContent = text || '（无输出）'
  document.getElementById('btnRefreshLogs').style.display = showRefreshLogs ? '' : 'none'
  openModal('modalTerminal')
}

function renderOverview(data) {
  state.overview = data
  const git = data.git || {}
  document.getElementById('gitBadge').textContent = git.ok
    ? `${git.branch} @ ${git.commit}${git.clean ? '' : ` (${git.dirtyCount} 未提交)`}`
    : 'Git 不可用'

  const proxyLabels = { caddy: 'Caddy', nginx: 'Nginx', none: '仅预览' }
  document.getElementById('proxyBadge').textContent = `代理: ${proxyLabels[data.settings?.proxyType] || data.settings?.proxyType}`

  const banner = document.getElementById('banner')
  if (!data.pm2Available) {
    banner.textContent = `提示：当前环境未检测到可用的 PM2（${data.pm2Error || 'pm2 not found'}）。仍可正常管理端口、域名与反代配置。`
    banner.classList.remove('hidden')
  } else {
    banner.classList.add('hidden')
  }

  let online = 0
  let other = 0
  const ports = []
  for (const svc of data.services) {
    for (const app of svc.apps) {
      if (app.runtime?.status === 'online') online += 1
      else other += 1
      if (app.port) ports.push(`${app.port} (${app.name})`)
    }
  }
  document.getElementById('statServices').textContent = data.services.length
  document.getElementById('statOnline').textContent = online
  document.getElementById('statOther').textContent = other
  document.getElementById('statPorts').innerHTML = ports.length
    ? ports.map((p) => `<span class="chip chip-muted">${esc(p)}</span>`).join('')
    : '<span class="muted">暂无</span>'

  const container = document.getElementById('servicesContainer')
  if (!data.services.length) {
    container.innerHTML = '<div class="empty">暂无服务，点击右上角「+ 添加服务」开始</div>'
    return
  }

  container.innerHTML = data.services.map((svc) => {
    const sourceBadge = svc.source === 'custom'
      ? '<span class="chip chip-warn">面板新增</span>'
      : '<span class="chip chip-muted">Git 服务</span>'
    const ovBadge = svc.hasOverride
      ? '<span class="chip chip-info">已自定义覆盖</span>'
      : ''

    const rows = svc.apps.map((app) => {
      const rt = app.runtime || {}
      const protectedTag = app.protected ? ' <span class="chip chip-warn">受保护</span>' : ''
      const stopBtn = app.protected
        ? ''
        : `<button class="btn btn-xs btn-danger" data-action="stop" data-app="${esc(app.name)}">停止</button>`
      const descHtml = app.description ? `<div class="muted">${esc(app.description)}</div>` : ''
      return `
        <tr>
          <td>
            <strong>${esc(app.name)}</strong>${protectedTag}
            ${descHtml}
            <div class="muted">${esc(app.interpreter ? `${app.interpreter} ` : '')}${esc(app.script)}</div>
          </td>
          <td>${statusBadge(rt.status)}</td>
          <td>
            <code>${esc(app.port || '-')}</code>
            <div class="muted">${esc(app.portEnvKey || '')}</div>
          </td>
          <td>${app.domain ? esc(app.domain) : '<span class="muted">未配置</span>'}</td>
          <td>
            ${fmtBytes(rt.memory)} / ${rt.cpu ?? '-'}%
            <div class="muted">运行时长 ${fmtUptime(rt.uptimeMs)} · 重启 ${rt.restarts ?? 0}</div>
          </td>
          <td>
            <div class="app-actions">
              <button class="btn btn-xs" data-edit-svc="${esc(svc.name)}" data-edit-app="${esc(app.name)}">编辑端口</button>
              <button class="btn btn-xs" data-action="${rt.status === 'online' ? 'reload' : 'start'}" data-app="${esc(app.name)}">${rt.status === 'online' ? '重载' : '启动'}</button>
              <button class="btn btn-xs" data-action="restart" data-app="${esc(app.name)}">重启</button>
              ${stopBtn}
              <button class="btn btn-xs" data-logs="${esc(app.name)}">日志</button>
            </div>
          </td>
        </tr>
      `
    }).join('')

    const deployBtn = svc.source === 'git'
      ? `<button class="btn btn-xs btn-primary" data-deploy="${esc(svc.name)}">拉取更新</button>`
      : ''
    const delBtn = svc.source === 'custom'
      ? `<button class="btn btn-xs btn-danger" data-delete-svc="${esc(svc.name)}">删除</button>`
      : ''

    return `
      <div class="service-card">
        <div class="service-head">
          <div class="service-title">
            <span>${esc(svc.name)}</span>
            ${sourceBadge}
            ${ovBadge}
          </div>
          <div class="service-actions">
            ${deployBtn}
            <button class="btn btn-xs" data-proxy="${esc(svc.name)}">反代配置</button>
            ${delBtn}
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>进程 / 入口</th>
                <th>状态</th>
                <th>端口</th>
                <th>域名</th>
                <th>内存 / CPU</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="6" class="muted">无进程配置</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `
  }).join('')
}

async function loadOverview() {
  try {
    const data = await api('/api/overview')
    renderOverview(data)
  } catch (err) {
    toast(err.message, 'err')
  }
}

async function loadLogs(appName) {
  state.logApp = appName
  try {
    const data = await api(`/api/apps/${encodeURIComponent(appName)}/logs?lines=150`)
    const text = [
      data.out ? `=== STDOUT ===\n${data.out}` : '',
      data.err ? `=== STDERR ===\n${data.err}` : '',
    ].filter(Boolean).join('\n\n') || '暂无日志内容'
    showTerminal(`日志：${appName}`, text, true)
  } catch (err) {
    toast(err.message, 'err')
  }
}

function openEditModal(svcName, appName) {
  const svc = state.overview?.services.find((s) => s.name === svcName)
  const app = svc?.apps.find((a) => a.name === appName)
  if (!app) return

  const form = document.getElementById('formEdit')
  document.getElementById('editTitle').textContent = `编辑配置：${svcName} / ${appName}`
  form.service.value = svcName
  form.app.value = appName
  form.port.value = app.port || ''
  form.portEnvKey.value = app.portEnvKey || 'PORT'
  form.domain.value = app.domain || ''
  form.script.value = app.script || ''
  form.interpreter.value = app.interpreter || ''
  form.envText.value = envToText(app.env)
  form.reloadNow.checked = Boolean(state.overview?.pm2Available)
  form.applyProxy.checked = false
  openModal('modalEdit')
}

async function openProxyModal(svcName) {
  try {
    const data = await api(`/api/services/${encodeURIComponent(svcName)}/proxy-preview`)
    state.proxyService = svcName
    state.proxyConfigs = data.configs
    state.proxyTab = data.activeProxyType === 'nginx' ? 'nginx' : 'caddy'
    document.getElementById('proxyModalTitle').textContent = `反代配置：${svcName}`
    renderProxyTab()
    openModal('modalProxy')
  } catch (err) {
    toast(err.message, 'err')
  }
}

function renderProxyTab() {
  document.querySelectorAll('#modalProxy .tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.proxyTab)
  })
  document.getElementById('proxyPreviewCode').textContent = state.proxyConfigs[state.proxyTab] || ''
}

async function doDeploy(mode, service = '') {
  showTerminal(
    mode === 'single' ? `部署中：${service}` : '拉取变更并重启',
    '正在执行 git pull 并检查依赖变更，请稍候...',
    false,
  )
  try {
    const data = await api('/api/deploy', {
      method: 'POST',
      body: JSON.stringify({ mode, service }),
    })
    document.getElementById('terminalOutput').textContent = (data.logs || []).join('\n')
    toast(data.deployed?.length ? `已部署: ${data.deployed.join(', ')}` : '操作完成', 'ok')
    await loadOverview()
  } catch (err) {
    document.getElementById('terminalOutput').textContent = `部署失败：\n${err.message}`
    toast(err.message, 'err')
  }
}

// Event bindings
document.addEventListener('click', async (e) => {
  const closeId = e.target.dataset?.close
  if (closeId) return closeModal(closeId)

  const actionBtn = e.target.closest('[data-action]')
  if (actionBtn) {
    const appName = actionBtn.dataset.app
    const action = actionBtn.dataset.action
    actionBtn.disabled = true
    try {
      await api(`/api/apps/${encodeURIComponent(appName)}/${encodeURIComponent(action)}`, { method: 'POST' })
      toast(`${appName} ${action} 成功`, 'ok')
      await loadOverview()
    } catch (err) {
      toast(err.message, 'err')
    } finally {
      actionBtn.disabled = false
    }
    return
  }

  const editBtn = e.target.closest('[data-edit-svc]')
  if (editBtn) {
    openEditModal(editBtn.dataset.editSvc, editBtn.dataset.editApp)
    return
  }

  const logsBtn = e.target.closest('[data-logs]')
  if (logsBtn) {
    loadLogs(logsBtn.dataset.logs)
    return
  }

  const deployBtn = e.target.closest('[data-deploy]')
  if (deployBtn) {
    doDeploy('single', deployBtn.dataset.deploy)
    return
  }

  const proxyBtn = e.target.closest('[data-proxy]')
  if (proxyBtn) {
    openProxyModal(proxyBtn.dataset.proxy)
    return
  }

  const delBtn = e.target.closest('[data-delete-svc]')
  if (delBtn) {
    const name = delBtn.dataset.deleteSvc
    if (!confirm(`确定删除自定义服务 "${name}"？同时会尝试从 PM2 移除对应进程。`)) return
    try {
      await api(`/api/services/${encodeURIComponent(name)}`, { method: 'DELETE' })
      toast(`已删除 ${name}`, 'ok')
      await loadOverview()
    } catch (err) {
      toast(err.message, 'err')
    }
    return
  }

  const tabBtn = e.target.closest('#modalProxy .tab')
  if (tabBtn) {
    state.proxyTab = tabBtn.dataset.tab
    renderProxyTab()
  }
})

document.getElementById('btnRefresh').addEventListener('click', loadOverview)
document.getElementById('btnDeployChanged').addEventListener('click', () => doDeploy('changed'))
document.getElementById('btnAddService').addEventListener('click', () => {
  document.getElementById('formAdd').reset()
  openModal('modalAdd')
})
document.getElementById('btnRefreshLogs').addEventListener('click', () => {
  if (state.logApp) loadLogs(state.logApp)
})
document.getElementById('btnLogout').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' }).catch(() => {})
  localStorage.removeItem(TOKEN_KEY)
  location.replace('/login.html')
})

document.getElementById('btnSettings').addEventListener('click', () => {
  const s = state.overview?.settings || {}
  const form = document.getElementById('formSettings')
  form.proxyType.value = s.proxyType || 'caddy'
  form.caddySitesDir.value = s.caddySitesDir || '/etc/caddy/sites'
  form.caddyConfigFile.value = s.caddyConfigFile || '/etc/caddy/Caddyfile'
  form.nginxSitesDir.value = s.nginxSitesDir || '/etc/nginx/conf.d'
  form.useSudo.checked = Boolean(s.useSudo)
  openModal('modalSettings')
})

document.getElementById('formAdd').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target
  try {
    const res = await api('/api/services', {
      method: 'POST',
      body: JSON.stringify({
        name: f.name.value.trim(),
        appName: f.appName.value.trim(),
        port: Number(f.port.value),
        portEnvKey: f.portEnvKey.value.trim(),
        domain: f.domain.value.trim(),
        script: f.script.value.trim(),
        interpreter: f.interpreter.value.trim(),
        cwd: f.cwd.value.trim(),
        env: textToEnv(f.envText.value),
        startNow: f.startNow.checked,
        applyProxy: f.applyProxy.checked,
      }),
    })
    closeModal('modalAdd')
    const errs = [res.pm2?.error, res.proxy?.error].filter(Boolean)
    if (errs.length) {
      toast(`已创建，但部分步骤提示: ${errs.join('; ')}`, 'err')
    } else {
      toast(`服务 ${f.name.value.trim()} 已创建`, 'ok')
    }
    await loadOverview()
  } catch (err) {
    toast(err.message, 'err')
  }
})

document.getElementById('formEdit').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target
  const svc = f.service.value
  const app = f.app.value
  try {
    const res = await api(`/api/services/${encodeURIComponent(svc)}/apps/${encodeURIComponent(app)}`, {
      method: 'PUT',
      body: JSON.stringify({
        port: Number(f.port.value),
        portEnvKey: f.portEnvKey.value.trim(),
        domain: f.domain.value.trim(),
        script: f.script.value.trim(),
        interpreter: f.interpreter.value.trim(),
        env: textToEnv(f.envText.value),
        reloadNow: f.reloadNow.checked,
        applyProxy: f.applyProxy.checked,
      }),
    })
    closeModal('modalEdit')
    const errs = [res.pm2?.error, res.proxy?.error].filter(Boolean)
    if (errs.length) {
      toast(`已保存，但部分步骤提示: ${errs.join('; ')}`, 'err')
    } else {
      toast('配置已保存', 'ok')
    }
    await loadOverview()
  } catch (err) {
    toast(err.message, 'err')
  }
})

document.getElementById('formSettings').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target
  try {
    await api('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({
        proxyType: f.proxyType.value,
        caddySitesDir: f.caddySitesDir.value.trim(),
        caddyConfigFile: f.caddyConfigFile.value.trim(),
        nginxSitesDir: f.nginxSitesDir.value.trim(),
        useSudo: f.useSudo.checked,
      }),
    })
    closeModal('modalSettings')
    toast('反代设置已保存', 'ok')
    await loadOverview()
  } catch (err) {
    toast(err.message, 'err')
  }
})

document.getElementById('btnReloadProxyNow').addEventListener('click', async () => {
  try {
    const res = await api('/api/proxy/reload', { method: 'POST' })
    toast(res.output || '反代重载成功', 'ok')
  } catch (err) {
    toast(err.message, 'err')
  }
})

document.getElementById('btnCopyProxy').addEventListener('click', async () => {
  const text = document.getElementById('proxyPreviewCode').textContent
  try {
    await navigator.clipboard.writeText(text)
    toast('已复制到剪贴板', 'ok')
  } catch {
    toast('复制失败，请手动选中复制', 'err')
  }
})

document.getElementById('btnApplyProxy').addEventListener('click', async () => {
  if (!state.proxyService) return
  try {
    const res = await api(`/api/services/${encodeURIComponent(state.proxyService)}/proxy-apply`, { method: 'POST' })
    toast(res.written ? `已写入 ${res.targetFile} 并重载` : (res.msg || '完成'), 'ok')
  } catch (err) {
    toast(err.message, 'err')
  }
})

loadOverview()
