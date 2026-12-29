const TOKEN_KEY = 'r2_manager_token'
const EXCLUDE_KEY = 'r2_manager_exclude'
const ACTIVE_PROJECT_KEY = 'r2_manager_active_project'
const DEFAULT_EXCLUDE = 'build-meta.json, .DS_Store, Thumbs.db, *.meta'
const UPLOAD_CONCURRENCY = 5

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  username: '',
  status: null,
  projects: [],
  activeProjectId: localStorage.getItem(ACTIVE_PROJECT_KEY) || '',
  prefix: '',
  folders: [],
  files: [],
  nextToken: '',
  isTruncated: false,
  selected: new Set(),
  filter: '',
  excludeRaw: localStorage.getItem(EXCLUDE_KEY) ?? DEFAULT_EXCLUDE,
  uploadTasks: [],
  uploading: false,
  uploadAutoScroll: true,
  currentBatch: null,
  previewUrl: '',
}

const $ = (id) => document.getElementById(id)

function showToast(msg, isError = false) {
  const el = $('toast')
  el.textContent = msg
  el.classList.toggle('error', isError)
  el.classList.remove('hidden')
  clearTimeout(showToast._timer)
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 2800)
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i += 1
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`
}

function formatTime(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-CN', { hour12: false })
}

function normalizePrefix(raw) {
  const trimmed = String(raw || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
    .trim()
  if (!trimmed) return ''
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {})
  if (state.token) {
    headers.set('Authorization', `Bearer ${state.token}`)
  }
  const res = await fetch(url, { ...options, headers })
  if (res.status === 401 && url !== '/api/login') {
    handleLogout()
    throw new Error('登录已过期，请重新登录')
  }
  return res
}

async function apiJson(url, options = {}) {
  const res = await apiFetch(url, options)
  const data = await res.json().catch(() => ({ ok: false, msg: `HTTP ${res.status}` }))
  if (!res.ok || !data.ok) {
    throw new Error(data.msg || `请求失败 (${res.status})`)
  }
  return data
}

function setLoggedIn(loggedIn) {
  $('login-view').classList.toggle('hidden', loggedIn)
  $('app-view').classList.toggle('hidden', !loggedIn)
}

function handleLogout() {
  state.token = ''
  localStorage.removeItem(TOKEN_KEY)
  setLoggedIn(false)
}

async function initApp() {
  const excludeEl = $('exclude-input')
  if (excludeEl) excludeEl.value = state.excludeRaw

  if (!state.token) {
    setLoggedIn(false)
    return
  }
  try {
    const me = await apiJson('/api/me')
    state.username = me.username
    $('user-label').textContent = me.username
    setLoggedIn(true)
    await loadStatus()
    await loadProjects()
    const active = getActiveProject()
    if (active && active.exclude) {
      $('exclude-input').value = active.exclude
    }
    if (state.status?.configured) {
      await loadObjects(active ? active.prefix : '')
    } else {
      renderList()
    }
  } catch {
    handleLogout()
  }
}

function getActiveProject() {
  if (!state.activeProjectId) return null
  return state.projects.find((p) => p.id === state.activeProjectId) || null
}

function applyExcludeForActiveProject() {
  const active = getActiveProject()
  const el = $('exclude-input')
  if (!el) return
  el.value = active && active.exclude ? active.exclude : state.excludeRaw
}

function updateDropTargetLabel() {
  const active = getActiveProject()
  const prefixText = state.prefix || '/'
  $('drop-target-prefix').textContent = active ? `[${active.name}] ${prefixText}` : prefixText
}

async function loadProjects() {
  try {
    const data = await apiJson('/api/projects')
    state.projects = Array.isArray(data.projects) ? data.projects : []
    if (state.activeProjectId && !state.projects.some((p) => p.id === state.activeProjectId)) {
      state.activeProjectId = ''
      localStorage.removeItem(ACTIVE_PROJECT_KEY)
    }
    renderProjectBar()
  } catch {
    state.projects = []
    renderProjectBar()
  }
}

function renderProjectBar() {
  const tabs = $('project-tabs')
  if (!tabs) return
  tabs.innerHTML = ''

  const allBtn = document.createElement('button')
  allBtn.type = 'button'
  allBtn.className = `project-tab ${!state.activeProjectId ? 'active' : ''}`
  allBtn.textContent = '全部根目录'
  allBtn.onclick = () => selectProject('')
  tabs.appendChild(allBtn)

  for (const p of state.projects) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = `project-tab ${state.activeProjectId === p.id ? 'active' : ''}`
    btn.title = p.prefix
    btn.innerHTML = `<span>${escapeHtml(p.name)}</span><span class="project-tab-prefix">${escapeHtml(p.prefix)}</span>`
    btn.onclick = () => selectProject(p.id)
    tabs.appendChild(btn)
  }

  const hasActive = Boolean(getActiveProject())
  $('btn-edit-project').classList.toggle('hidden', !hasActive)
  $('btn-delete-project').classList.toggle('hidden', !hasActive)
  updateDropTargetLabel()
}

async function selectProject(projectId) {
  if (state.uploading) {
    showToast('上传进行中，请等待完成后再切换项目', true)
    return
  }
  state.activeProjectId = projectId || ''
  if (state.activeProjectId) {
    localStorage.setItem(ACTIVE_PROJECT_KEY, state.activeProjectId)
  } else {
    localStorage.removeItem(ACTIVE_PROJECT_KEY)
  }
  applyExcludeForActiveProject()
  renderProjectBar()
  const active = getActiveProject()
  await loadObjects(active ? active.prefix : '')
}

function openProjectModal(project = null) {
  $('project-id').value = project ? project.id : ''
  $('project-name').value = project ? project.name : ''
  $('project-prefix').value = project ? project.prefix : state.prefix
  $('project-exclude').value = project ? (project.exclude || '') : ''
  $('project-modal-title').textContent = project ? '编辑项目' : '添加项目'
  $('project-modal').classList.remove('hidden')
  $('project-name').focus()
}

function closeProjectModal() {
  $('project-modal').classList.add('hidden')
}

async function loadStatus() {
  const status = await apiJson('/api/status')
  state.status = status
  const badge = $('bucket-badge')
  if (status.configured) {
    badge.textContent = status.bucket
    badge.classList.add('ok')
    $('unconfigured-banner').classList.add('hidden')
  } else {
    badge.textContent = '未配置 R2'
    badge.classList.remove('ok')
    $('unconfigured-banner').classList.remove('hidden')
  }
}

async function loadObjects(prefix = state.prefix, append = false) {
  const norm = normalizePrefix(prefix)
  if (!append) {
    const active = getActiveProject()
    if (active && !norm.startsWith(active.prefix)) {
      const matched = state.projects
        .filter((p) => norm.startsWith(p.prefix))
        .sort((a, b) => b.prefix.length - a.prefix.length)[0]
      state.activeProjectId = matched ? matched.id : ''
      if (state.activeProjectId) {
        localStorage.setItem(ACTIVE_PROJECT_KEY, state.activeProjectId)
      } else {
        localStorage.removeItem(ACTIVE_PROJECT_KEY)
      }
      applyExcludeForActiveProject()
      renderProjectBar()
    }
    state.prefix = norm
    state.selected.clear()
    state.folders = []
    state.files = []
    state.nextToken = ''
    state.isTruncated = false
    $('prefix-input').value = norm
    updateDropTargetLabel()
    renderBreadcrumbs()
  }

  const params = new URLSearchParams({ prefix: norm, limit: '200' })
  if (append && state.nextToken) params.set('token', state.nextToken)

  try {
    const data = await apiJson(`/api/objects?${params.toString()}`)
    if (append) {
      const seenFolders = new Set(state.folders.map((f) => f.prefix))
      for (const f of data.folders) {
        if (!seenFolders.has(f.prefix)) state.folders.push(f)
      }
      state.files.push(...data.files)
    } else {
      state.folders = data.folders
      state.files = data.files
    }
    state.isTruncated = data.isTruncated
    state.nextToken = data.nextToken
    renderList()
  } catch (err) {
    showToast(err.message, true)
  }
}

function renderBreadcrumbs() {
  const nav = $('breadcrumbs')
  nav.innerHTML = ''

  const active = getActiveProject()
  const scopedToProject = active && state.prefix.startsWith(active.prefix)
  const basePrefix = scopedToProject ? active.prefix : ''
  const relPrefix = scopedToProject ? state.prefix.slice(active.prefix.length) : state.prefix

  const root = document.createElement('span')
  root.className = `crumb ${relPrefix === '' ? 'current' : ''}`
  root.textContent = scopedToProject ? `${active.name} (${active.prefix})` : '根目录 /'
  if (relPrefix !== '') {
    root.onclick = () => loadObjects(basePrefix)
  }
  nav.appendChild(root)

  const parts = relPrefix.split('/').filter(Boolean)
  let acc = basePrefix
  parts.forEach((part, idx) => {
    const sep = document.createElement('span')
    sep.className = 'crumb-sep'
    sep.textContent = '/'
    nav.appendChild(sep)

    acc += `${part}/`
    const target = acc
    const item = document.createElement('span')
    const isLast = idx === parts.length - 1
    item.className = `crumb ${isLast ? 'current' : ''}`
    item.textContent = part
    if (!isLast) item.onclick = () => loadObjects(target)
    nav.appendChild(item)
  })

  $('btn-delete-prefix').classList.toggle('hidden', !state.prefix)
}

function renderSelectionControls() {
  const count = state.selected.size
  $('selected-count').textContent = String(count)
  $('btn-batch-delete').classList.toggle('hidden', count === 0)
  const visibleFiles = getFilteredFiles()
  $('chk-all').checked =
    visibleFiles.length > 0 && visibleFiles.every((f) => state.selected.has(f.key))
}

function getFilteredFolders() {
  const q = state.filter.trim().toLowerCase()
  if (!q) return state.folders
  return state.folders.filter((f) => f.name.toLowerCase().includes(q))
}

function getFilteredFiles() {
  const q = state.filter.trim().toLowerCase()
  if (!q) return state.files
  return state.files.filter((f) => f.name.toLowerCase().includes(q))
}

function isPreviewableImage(name) {
  return /\.(png|jpe?g|gif|webp|svg|ico|bmp|avif)$/i.test(name)
}

function isPreviewableText(name) {
  return /\.(txt|json|xml|js|mjs|css|html?|md|csv|plist|atlas|log|ya?ml|ini)$/i.test(name)
}

function renderList() {
  const tbody = $('obj-tbody')
  tbody.innerHTML = ''
  const folders = getFilteredFolders()
  const files = getFilteredFiles()

  for (const folder of folders) {
    const tr = document.createElement('tr')
    tr.innerHTML = `
      <td class="col-check"></td>
      <td><a class="entry-link folder">📁 ${escapeHtml(folder.name)}/</a></td>
      <td class="col-size muted">-</td>
      <td class="col-time muted">-</td>
      <td class="col-ops"><div class="ops-cell"></div></td>
    `
    tr.querySelector('.entry-link').onclick = () => loadObjects(folder.prefix)
    const ops = tr.querySelector('.ops-cell')
    const delBtn = document.createElement('button')
    delBtn.className = 'btn btn-sm btn-danger-outline'
    delBtn.textContent = '删除目录'
    delBtn.onclick = () => confirmDeletePrefix(folder.prefix)
    ops.appendChild(delBtn)
    tbody.appendChild(tr)
  }

  for (const file of files) {
    const tr = document.createElement('tr')
    const checked = state.selected.has(file.key) ? 'checked' : ''
    tr.innerHTML = `
      <td class="col-check"><input type="checkbox" ${checked} /></td>
      <td><a class="entry-link">📄 ${escapeHtml(file.name)}</a></td>
      <td class="col-size">${formatBytes(file.size)}</td>
      <td class="col-time">${formatTime(file.lastModified)}</td>
      <td class="col-ops"><div class="ops-cell"></div></td>
    `
    const chk = tr.querySelector('input[type="checkbox"]')
    chk.onchange = () => {
      if (chk.checked) state.selected.add(file.key)
      else state.selected.delete(file.key)
      renderSelectionControls()
    }
    tr.querySelector('.entry-link').onclick = () => {
      if (isPreviewableImage(file.name) || isPreviewableText(file.name)) {
        openPreview(file)
      } else {
        downloadFile(file.key)
      }
    }

    const ops = tr.querySelector('.ops-cell')
    if (isPreviewableImage(file.name) || isPreviewableText(file.name)) {
      const preBtn = document.createElement('button')
      preBtn.className = 'btn btn-sm btn-ghost'
      preBtn.textContent = '预览'
      preBtn.onclick = () => openPreview(file)
      ops.appendChild(preBtn)
    }
    if (file.publicUrl) {
      const copyBtn = document.createElement('button')
      copyBtn.className = 'btn btn-sm btn-ghost'
      copyBtn.textContent = '复制链接'
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(file.publicUrl)
          showToast('已复制公开链接')
        } catch {
          showToast('复制失败，请手动复制', true)
        }
      }
      ops.appendChild(copyBtn)
    }
    const dlBtn = document.createElement('button')
    dlBtn.className = 'btn btn-sm btn-ghost'
    dlBtn.textContent = '下载'
    dlBtn.onclick = () => downloadFile(file.key)
    ops.appendChild(dlBtn)

    const delBtn = document.createElement('button')
    delBtn.className = 'btn btn-sm btn-danger-outline'
    delBtn.textContent = '删除'
    delBtn.onclick = () => confirmDeleteFiles([file.key])
    ops.appendChild(delBtn)

    tbody.appendChild(tr)
  }

  $('empty-state').classList.toggle('hidden', folders.length > 0 || files.length > 0)
  $('load-more-wrap').classList.toggle('hidden', !state.isTruncated)
  renderSelectionControls()
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c])
}

async function confirmDeleteFiles(keys) {
  if (!keys.length) return
  const msg = keys.length === 1 ? `确定删除文件？\n${keys[0]}` : `确定批量删除选中的 ${keys.length} 个文件？`
  if (!window.confirm(msg)) return
  try {
    const res = await apiJson('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys }),
    })
    const errCount = res.errors?.length || 0
    if (errCount > 0) {
      showToast(`已删除 ${res.deleted} 个，失败 ${errCount} 个`, true)
    } else {
      showToast(`已删除 ${res.deleted} 个文件`)
    }
    await loadObjects(state.prefix)
  } catch (err) {
    showToast(err.message, true)
  }
}

async function confirmDeletePrefix(prefix) {
  const input = window.prompt(
    `危险操作：将递归删除该前缀下的全部文件！\n请输入完整前缀以确认：\n${prefix}`,
  )
  if (input === null) return
  if (input.trim() !== prefix) {
    showToast('输入的前缀不一致，已取消删除', true)
    return
  }
  try {
    const res = await apiJson('/api/delete-prefix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix }),
    })
    const errCount = res.errors?.length || 0
    if (errCount > 0) {
      showToast(`已删除 ${res.deleted} 个，失败 ${errCount} 个`, true)
    } else {
      showToast(`已清空 ${prefix}（共删除 ${res.deleted} 个文件）`)
    }
    if (state.prefix === prefix) {
      const parts = prefix.split('/').filter(Boolean)
      parts.pop()
      await loadObjects(parts.length ? `${parts.join('/')}/` : '')
    } else {
      await loadObjects(state.prefix)
    }
  } catch (err) {
    showToast(err.message, true)
  }
}

async function openPreview(file) {
  closePreview()
  $('preview-title').textContent = file.key
  $('preview-body').innerHTML = '<span class="muted">加载中...</span>'
  $('preview-download').onclick = () => downloadFile(file.key)
  $('preview-modal').classList.remove('hidden')

  try {
    const res = await apiFetch(`/api/object?key=${encodeURIComponent(file.key)}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    if (isPreviewableImage(file.name)) {
      const blob = await res.blob()
      state.previewUrl = URL.createObjectURL(blob)
      const img = document.createElement('img')
      img.src = state.previewUrl
      img.alt = file.name
      $('preview-body').innerHTML = ''
      $('preview-body').appendChild(img)
    } else {
      const text = await res.text()
      const pre = document.createElement('pre')
      pre.textContent = text.length > 200000 ? `${text.slice(0, 200000)}\n\n...（内容过长已截断，请下载查看完整文件）` : text
      $('preview-body').innerHTML = ''
      $('preview-body').appendChild(pre)
    }
  } catch (err) {
    $('preview-body').innerHTML = `<span class="error-text">预览失败：${escapeHtml(err.message)}</span>`
  }
}

function closePreview() {
  $('preview-modal').classList.add('hidden')
  if (state.previewUrl) {
    URL.revokeObjectURL(state.previewUrl)
    state.previewUrl = ''
  }
}

async function downloadFile(key) {
  try {
    const res = await apiFetch(`/api/object?key=${encodeURIComponent(key)}&download=1`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = key.split('/').pop() || 'download'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (err) {
    showToast(`下载失败: ${err.message}`, true)
  }
}

/** ── 上传队列与文件夹拖拽递归读取 ─────────────────────────── */

function parseExcludePatterns(raw) {
  return String(raw || '')
    .split(/[,，\n]+/)
    .map((s) => s.trim().replace(/\\/g, '/'))
    .filter(Boolean)
}

function shouldExcludeFile(relPath, fileName, patterns) {
  const rel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '')
  const name = String(fileName || rel.split('/').pop() || '')
  for (const pat of patterns) {
    if (pat.endsWith('/')) {
      const dir = pat.slice(0, -1)
      if (!dir) continue
      if (rel === dir || rel.startsWith(pat)) return true
      const segs = rel.split('/')
      if (segs.slice(0, -1).includes(dir)) return true
      continue
    }
    if (pat.startsWith('*.')) {
      const suffix = pat.slice(1)
      if (name.endsWith(suffix)) return true
      continue
    }
    if (name === pat || rel === pat) return true
  }
  return false
}

function enqueueUploads(items, source = 'upload') {
  if (!state.status?.configured) {
    showToast('R2 尚未配置，无法上传', true)
    return
  }
  const basePrefix = state.prefix
  const maxBytes = (state.status.maxFileSizeMB || 100) * 1024 * 1024
  const patterns = parseExcludePatterns($('exclude-input')?.value ?? state.excludeRaw)

  if (!state.currentBatch) {
    const active = getActiveProject()
    state.currentBatch = {
      startedAt: Date.now(),
      projectId: active ? active.id : '',
      projectName: active ? active.name : '',
      prefix: basePrefix,
      source,
      excludedFiles: [],
    }
  }

  let addedCount = 0
  let excludedNow = 0
  for (const item of items) {
    const rel = String(item.relativePath || item.file.name).replace(/^\/+/, '').replace(/\\/g, '/')
    if (shouldExcludeFile(rel, item.file.name, patterns)) {
      state.currentBatch.excludedFiles.push(rel)
      excludedNow += 1
      continue
    }
    const key = `${basePrefix}${rel}`
    const task = {
      key,
      file: item.file,
      status: item.file.size > maxBytes ? 'error' : 'pending',
      error: item.file.size > maxBytes ? `超过单文件上限 ${state.status.maxFileSizeMB}MB` : '',
    }
    state.uploadTasks.push(task)
    addedCount += 1
  }

  if (addedCount === 0 && excludedNow > 0) {
    showToast(`所选 ${excludedNow} 个文件均匹配忽略规则，已全部跳过`)
    const batch = state.currentBatch
    state.currentBatch = null
    if (batch) {
      apiJson('/api/upload-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: batch.projectId || '',
          projectName: batch.projectName || '',
          prefix: batch.prefix,
          source: batch.source,
          uploadedCount: 0,
          uploadedBytes: 0,
          skippedCount: 0,
          excludedCount: batch.excludedFiles.length,
          failedCount: 0,
          durationMs: Date.now() - batch.startedAt,
          uploadedFiles: [],
          excludedFiles: batch.excludedFiles.slice(0, 50),
          failedFiles: [],
        }),
      }).catch(() => {})
    }
    return
  }

  $('upload-panel').classList.remove('hidden')
  renderUploadPanel()
  runUploadQueue()
}

function formatUploadStatusLabel(t) {
  const labelMap = {
    pending: '等待中',
    uploading: '上传中...',
    done: '完成',
    skipped: '已跳过（同名同大小）',
    error: `失败: ${t.error}`,
  }
  return labelMap[t.status] || t.status
}

function ensureUploadRow(t) {
  if (t._rowEl) return t._rowEl
  const row = document.createElement('div')
  row.className = 'upload-item'
  const keySpan = document.createElement('span')
  keySpan.className = 'upload-item-key'
  keySpan.title = t.key
  keySpan.textContent = t.key
  const statusSpan = document.createElement('span')
  statusSpan.className = `upload-status ${t.status}`
  statusSpan.textContent = formatUploadStatusLabel(t)
  row.appendChild(keySpan)
  row.appendChild(statusSpan)
  t._rowEl = row
  t._statusEl = statusSpan
  return row
}

function scrollUploadRowIntoView(row) {
  const list = $('upload-list')
  if (!list || !row) return
  const rowBottom = row.offsetTop + row.offsetHeight
  if (rowBottom > list.scrollTop + list.clientHeight) {
    list.scrollTop = rowBottom - list.clientHeight
  } else if (row.offsetTop < list.scrollTop) {
    list.scrollTop = row.offsetTop
  }
}

function updateUploadTaskRow(t, shouldScroll = false) {
  ensureUploadRow(t)
  t._statusEl.className = `upload-status ${t.status}`
  t._statusEl.textContent = formatUploadStatusLabel(t)
  if (shouldScroll && state.uploadAutoScroll) {
    scrollUploadRowIntoView(t._rowEl)
  }
}

function renderUploadSummary(extraText = '') {
  const tasks = state.uploadTasks
  const total = tasks.length
  const done = tasks.filter((t) => t.status === 'done').length
  const skipped = tasks.filter((t) => t.status === 'skipped').length
  const failed = tasks.filter((t) => t.status === 'error').length
  const excluded = state.currentBatch?.excludedFiles?.length || 0
  const finished = done + skipped + failed
  const pct = total ? Math.round((finished / total) * 100) : 0

  const excludePart = excluded > 0 ? `，忽略 ${excluded}` : ''
  const summary = `上传队列：${finished}/${total}（成功 ${done}，跳过 ${skipped}${excludePart}，失败 ${failed}）`
  $('upload-summary').textContent = extraText ? `${summary} · ${extraText}` : summary
  $('upload-progress-fill').style.width = `${pct}%`
  $('btn-retry-failed').classList.toggle('hidden', failed === 0 || state.uploading)
}

function renderUploadPanel(extraText = '') {
  renderUploadSummary(extraText)
  const list = $('upload-list')
  const tasks = state.uploadTasks
  const frag = document.createDocumentFragment()
  let hasNew = false
  for (const t of tasks) {
    if (!t._rowEl) {
      frag.appendChild(ensureUploadRow(t))
      hasNew = true
    } else {
      t._statusEl.className = `upload-status ${t.status}`
      t._statusEl.textContent = formatUploadStatusLabel(t)
    }
  }
  if (hasNew) {
    list.appendChild(frag)
  }
}

async function runUploadQueue() {
  if (state.uploading) return
  state.uploading = true
  state.uploadAutoScroll = true
  const skipExisting = $('chk-skip-existing').checked
  const active = getActiveProject()
  const batch = state.currentBatch || {
    startedAt: Date.now(),
    projectId: active ? active.id : '',
    projectName: active ? active.name : '',
    prefix: state.prefix,
    source: 'upload',
    excludedFiles: [],
  }
  state.currentBatch = batch

  let fallbackPerFileSkip = skipExisting

  if (skipExisting && state.uploadTasks.some((t) => t.status === 'pending')) {
    renderUploadSummary('正在比对远端文件列表...')
    try {
      const params = new URLSearchParams({ prefix: batch.prefix || '' })
      const data = await apiJson(`/api/objects-map?${params.toString()}`)
      if (data && data.objects && !data.truncated) {
        const remoteMap = data.objects
        for (const t of state.uploadTasks) {
          if (
            t.status === 'pending'
            && Object.prototype.hasOwnProperty.call(remoteMap, t.key)
            && Number(remoteMap[t.key]) === t.file.size
          ) {
            t.status = 'skipped'
            t.error = ''
            updateUploadTaskRow(t, false)
          }
        }
        fallbackPerFileSkip = false
        if (state.uploadAutoScroll) {
          const firstPending = state.uploadTasks.find((t) => t.status === 'pending')
          if (firstPending && firstPending._rowEl) {
            scrollUploadRowIntoView(firstPending._rowEl)
          } else {
            const list = $('upload-list')
            if (list) list.scrollTop = list.scrollHeight
          }
        }
      }
    } catch {
      fallbackPerFileSkip = true
    }
    renderUploadSummary()
  }

  const worker = async () => {
    while (true) {
      const task = state.uploadTasks.find((t) => t.status === 'pending')
      if (!task) break
      task.status = 'uploading'
      updateUploadTaskRow(task, true)
      renderUploadSummary()
      try {
        const params = new URLSearchParams({ key: task.key })
        if (fallbackPerFileSkip) params.set('skipExisting', '1')
        const res = await apiJson(`/api/upload?${params.toString()}`, {
          method: 'POST',
          headers: {
            'Content-Type': task.file.type || 'application/octet-stream',
            'X-File-Content-Type': task.file.type || '',
          },
          body: task.file,
        })
        task.status = res.skipped ? 'skipped' : 'done'
        task.error = ''
      } catch (err) {
        task.status = 'error'
        task.error = err.message
      }
      updateUploadTaskRow(task, true)
      renderUploadSummary()
    }
  }

  await Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, () => worker()))
  state.uploading = false
  renderUploadSummary()

  const doneTasks = state.uploadTasks.filter((t) => t.status === 'done')
  const skippedTasks = state.uploadTasks.filter((t) => t.status === 'skipped')
  const failedTasks = state.uploadTasks.filter((t) => t.status === 'error')
  const excludedFiles = batch.excludedFiles || []
  const uploadedBytes = doneTasks.reduce((sum, t) => sum + (t.file?.size || 0), 0)

  if (doneTasks.length || skippedTasks.length || failedTasks.length || excludedFiles.length) {
    const excludeToast = excludedFiles.length ? `，忽略 ${excludedFiles.length}` : ''
    const failToast = failedTasks.length ? `，失败 ${failedTasks.length}` : ''
    showToast(
      `上传完成：成功 ${doneTasks.length}，跳过 ${skippedTasks.length}${excludeToast}${failToast}`,
      failedTasks.length > 0,
    )
    apiJson('/api/upload-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: batch.projectId || '',
        projectName: batch.projectName || '',
        prefix: batch.prefix,
        source: batch.source,
        uploadedCount: doneTasks.length,
        uploadedBytes,
        skippedCount: skippedTasks.length,
        excludedCount: excludedFiles.length,
        failedCount: failedTasks.length,
        durationMs: Date.now() - batch.startedAt,
        uploadedFiles: doneTasks.slice(0, 200).map((t) => ({ key: t.key, size: t.file?.size || 0 })),
        uploadedFilesTruncated: doneTasks.length > 200,
        excludedFiles: excludedFiles.slice(0, 50),
        failedFiles: failedTasks.slice(0, 50).map((t) => ({ key: t.key, error: t.error || '' })),
      }),
    }).catch(() => {})
  }

  state.currentBatch = null
  await loadObjects(state.prefix)
}

/** ── 上传记录弹窗 ─────────────────────────────────────────── */

function formatDuration(ms) {
  const n = Number(ms) || 0
  if (n < 1000) return `${n} ms`
  return `${(n / 1000).toFixed(1)} s`
}

function stripTopFolder(relPath) {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '')
  const idx = clean.indexOf('/')
  return idx >= 0 ? clean.slice(idx + 1) : clean
}

function sourceLabel(source) {
  if (source === 'folder-contents') return '目录内容'
  if (source === 'folder') return '文件夹'
  if (source === 'drop') return '拖拽'
  if (source === 'files') return '文件'
  if (source === 'retry') return '重试'
  return source || '上传'
}

function closeHistoryModal() {
  $('history-modal').classList.add('hidden')
}

async function openHistoryModal() {
  const hasActive = Boolean(getActiveProject())
  $('history-scope-wrap').classList.toggle('hidden', !hasActive)
  $('history-modal').classList.remove('hidden')
  await loadUploadHistory()
}

async function loadUploadHistory() {
  const body = $('history-body')
  body.innerHTML = '<div class="empty-state">加载中...</div>'
  try {
    const params = new URLSearchParams({ limit: '100' })
    const active = getActiveProject()
    if (active && $('chk-history-current-project')?.checked) {
      params.set('projectId', active.id)
    }
    const data = await apiJson(`/api/upload-history?${params.toString()}`)
    renderUploadHistory(data.records || [])
  } catch (err) {
    body.innerHTML = `<div class="empty-state error-text">加载失败：${escapeHtml(err.message)}</div>`
  }
}

function renderUploadHistory(records) {
  const body = $('history-body')
  body.innerHTML = ''
  if (!records.length) {
    body.innerHTML = '<div class="empty-state">暂无上传记录</div>'
    return
  }

  const list = document.createElement('div')
  list.className = 'history-list'

  for (const r of records) {
    const card = document.createElement('div')
    card.className = 'history-card'

    const head = document.createElement('div')
    head.className = 'history-card-head'
    const projectBadge = r.projectName
      ? `<span class="badge ok">${escapeHtml(r.projectName)}</span>`
      : ''
    head.innerHTML = `
      <div class="history-meta">
        <span class="history-time">${escapeHtml(formatTime(r.createdAt))}</span>
        ${projectBadge}
        <span class="badge">${escapeHtml(sourceLabel(r.source))}</span>
        <span class="muted">用户: ${escapeHtml(r.username || '-')}</span>
        <span class="muted">目录: <code>${escapeHtml(r.prefix || '/')}</code></span>
        <span class="muted">耗时 ${escapeHtml(formatDuration(r.durationMs))}</span>
      </div>
      <button class="btn btn-sm btn-ghost">删除</button>
    `
    head.querySelector('button').onclick = async () => {
      try {
        await apiJson(`/api/upload-history/${encodeURIComponent(r.id)}`, { method: 'DELETE' })
        await loadUploadHistory()
      } catch (err) {
        showToast(err.message, true)
      }
    }
    card.appendChild(head)

    const stats = document.createElement('div')
    stats.className = 'history-stats'
    const pills = [
      `<span class="history-pill ok">新增/更新 ${Number(r.uploadedCount) || 0}（${escapeHtml(formatBytes(r.uploadedBytes))}）</span>`,
      `<span class="history-pill skip">跳过 ${Number(r.skippedCount) || 0}</span>`,
    ]
    if (Number(r.excludedCount) > 0) {
      pills.push(`<span class="history-pill exclude">忽略 ${Number(r.excludedCount)}</span>`)
    }
    if (Number(r.failedCount) > 0) {
      pills.push(`<span class="history-pill fail">失败 ${Number(r.failedCount)}</span>`)
    }
    stats.innerHTML = pills.join('')
    card.appendChild(stats)

    if (Array.isArray(r.uploadedFiles) && r.uploadedFiles.length > 0) {
      const details = document.createElement('details')
      details.className = 'history-files'
      const tail = r.uploadedFilesTruncated ? `（仅展示前 ${r.uploadedFiles.length} 个）` : ''
      details.innerHTML = `<summary>查看上传文件明细 (${Number(r.uploadedCount) || r.uploadedFiles.length})${tail}</summary>`
      const ul = document.createElement('ul')
      for (const f of r.uploadedFiles) {
        const li = document.createElement('li')
        li.textContent = `${f.key} (${formatBytes(f.size)})`
        ul.appendChild(li)
      }
      details.appendChild(ul)
      card.appendChild(details)
    }

    if (Array.isArray(r.excludedFiles) && r.excludedFiles.length > 0) {
      const details = document.createElement('details')
      details.className = 'history-files'
      details.innerHTML = `<summary>查看忽略文件 (${Number(r.excludedCount) || r.excludedFiles.length})</summary>`
      const ul = document.createElement('ul')
      for (const p of r.excludedFiles) {
        const li = document.createElement('li')
        li.textContent = p
        ul.appendChild(li)
      }
      details.appendChild(ul)
      card.appendChild(details)
    }

    if (Array.isArray(r.failedFiles) && r.failedFiles.length > 0) {
      const details = document.createElement('details')
      details.className = 'history-files'
      details.innerHTML = `<summary>查看失败文件 (${Number(r.failedCount) || r.failedFiles.length})</summary>`
      const ul = document.createElement('ul')
      for (const f of r.failedFiles) {
        const li = document.createElement('li')
        li.textContent = `${f.key} - ${f.error}`
        ul.appendChild(li)
      }
      details.appendChild(ul)
      card.appendChild(details)
    }

    list.appendChild(card)
  }

  body.appendChild(list)
}

async function readDroppedEntries(dataTransfer) {
  const items = Array.from(dataTransfer.items || [])
  const out = []

  const readEntry = (entry, prefix = '') =>
    new Promise((resolve) => {
      if (entry.isFile) {
        entry.file(
          (file) => {
            out.push({ file, relativePath: `${prefix}${file.name}` })
            resolve()
          },
          () => resolve(),
        )
      } else if (entry.isDirectory) {
        const reader = entry.createReader()
        const readAll = () => {
          reader.readEntries(
            async (entries) => {
              if (!entries.length) {
                resolve()
                return
              }
              for (const child of entries) {
                await readEntry(child, `${prefix}${entry.name}/`)
              }
              readAll()
            },
            () => resolve(),
          )
        }
        readAll()
      } else {
        resolve()
      }
    })

  const entries = items
    .map((it) => (typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null))
    .filter(Boolean)

  if (entries.length > 0) {
    for (const entry of entries) {
      await readEntry(entry, '')
    }
    return out
  }

  return Array.from(dataTransfer.files || []).map((file) => ({
    file,
    relativePath: file.webkitRelativePath || file.name,
  }))
}

/** ── 事件绑定 ─────────────────────────────────────────────── */

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  $('login-error').classList.add('hidden')
  const username = $('login-user').value.trim()
  const password = $('login-pass').value
  try {
    const data = await apiJson('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    state.token = data.token
    localStorage.setItem(TOKEN_KEY, data.token)
    $('login-pass').value = ''
    await initApp()
  } catch (err) {
    $('login-error').textContent = err.message
    $('login-error').classList.remove('hidden')
  }
})

$('btn-logout').addEventListener('click', async () => {
  try {
    await apiFetch('/api/logout', { method: 'POST' })
  } catch {
    // ignore
  }
  handleLogout()
})

$('prefix-form').addEventListener('submit', (e) => {
  e.preventDefault()
  loadObjects($('prefix-input').value)
})

$('btn-refresh').addEventListener('click', () => loadObjects(state.prefix))
$('btn-load-more').addEventListener('click', () => loadObjects(state.prefix, true))
$('btn-batch-delete').addEventListener('click', () => confirmDeleteFiles([...state.selected]))
$('btn-delete-prefix').addEventListener('click', () => confirmDeletePrefix(state.prefix))

$('filter-input').addEventListener('input', (e) => {
  state.filter = e.target.value
  renderList()
})

$('exclude-input').addEventListener('input', (e) => {
  const active = getActiveProject()
  if (!active || !active.exclude) {
    state.excludeRaw = e.target.value
    localStorage.setItem(EXCLUDE_KEY, state.excludeRaw)
  }
})

$('btn-add-project').addEventListener('click', () => openProjectModal(null))
$('btn-edit-project').addEventListener('click', () => {
  const active = getActiveProject()
  if (active) openProjectModal(active)
})
$('btn-delete-project').addEventListener('click', async () => {
  const active = getActiveProject()
  if (!active) return
  if (!window.confirm(`确定删除项目标签「${active.name}」（${active.prefix}）？\n（仅移除切换按钮，不会删除 R2 上的文件）`)) return
  try {
    const res = await apiJson(`/api/projects/${encodeURIComponent(active.id)}`, { method: 'DELETE' })
    state.projects = res.projects || []
    state.activeProjectId = ''
    localStorage.removeItem(ACTIVE_PROJECT_KEY)
    applyExcludeForActiveProject()
    renderProjectBar()
    showToast(`已删除项目 ${active.name}`)
    await loadObjects('')
  } catch (err) {
    showToast(err.message, true)
  }
})
$('project-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  try {
    const payload = {
      id: $('project-id').value.trim(),
      name: $('project-name').value.trim(),
      prefix: $('project-prefix').value.trim(),
      exclude: $('project-exclude').value.trim(),
    }
    const res = await apiJson('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    state.projects = res.projects || []
    closeProjectModal()
    showToast(`已保存项目 ${res.project.name}`)
    await selectProject(res.project.id)
  } catch (err) {
    showToast(err.message, true)
  }
})
$('project-close').addEventListener('click', closeProjectModal)
$('project-backdrop').addEventListener('click', closeProjectModal)

$('chk-all').addEventListener('change', (e) => {
  const files = getFilteredFiles()
  if (e.target.checked) files.forEach((f) => state.selected.add(f.key))
  else files.forEach((f) => state.selected.delete(f.key))
  renderList()
})

$('btn-upload-files').addEventListener('click', () => $('input-files').click())
$('btn-upload-folder').addEventListener('click', () => $('input-folder').click())
$('btn-upload-folder-contents').addEventListener('click', () => $('input-folder-contents').click())

$('input-files').addEventListener('change', (e) => {
  const files = Array.from(e.target.files || [])
  if (files.length) {
    enqueueUploads(files.map((file) => ({ file, relativePath: file.name })), 'files')
  }
  e.target.value = ''
})

$('input-folder').addEventListener('change', (e) => {
  const files = Array.from(e.target.files || [])
  if (files.length) {
    enqueueUploads(files.map((file) => ({ file, relativePath: file.webkitRelativePath || file.name })), 'folder')
  }
  e.target.value = ''
})

$('input-folder-contents').addEventListener('change', (e) => {
  const files = Array.from(e.target.files || [])
  if (files.length) {
    enqueueUploads(
      files.map((file) => ({
        file,
        relativePath: stripTopFolder(file.webkitRelativePath || file.name),
      })),
      'folder-contents',
    )
  }
  e.target.value = ''
})

$('btn-retry-failed').addEventListener('click', () => {
  for (const t of state.uploadTasks) {
    if (t.status === 'error' && !t.error.includes('超过单文件上限')) {
      t.status = 'pending'
      t.error = ''
    }
  }
  if (!state.currentBatch) {
    state.currentBatch = {
      startedAt: Date.now(),
      prefix: state.prefix,
      source: 'retry',
      excludedFiles: [],
    }
  }
  renderUploadPanel()
  runUploadQueue()
})

$('btn-clear-upload').addEventListener('click', () => {
  if (state.uploading) {
    showToast('当前仍有文件正在上传中', true)
    return
  }
  state.uploadTasks = []
  state.currentBatch = null
  $('upload-list').innerHTML = ''
  $('upload-panel').classList.add('hidden')
})

const uploadListEl = $('upload-list')
uploadListEl.addEventListener('wheel', (e) => {
  if (e.deltaY < 0) {
    state.uploadAutoScroll = false
  } else if (uploadListEl.scrollTop + uploadListEl.clientHeight >= uploadListEl.scrollHeight - 24) {
    state.uploadAutoScroll = true
  }
}, { passive: true })
uploadListEl.addEventListener('scroll', () => {
  if (uploadListEl.scrollTop + uploadListEl.clientHeight >= uploadListEl.scrollHeight - 24) {
    state.uploadAutoScroll = true
  }
}, { passive: true })
uploadListEl.addEventListener('touchstart', () => {
  state.uploadAutoScroll = false
}, { passive: true })

const dropZone = $('drop-zone')
;['dragenter', 'dragover'].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault()
    e.stopPropagation()
    dropZone.classList.add('dragover')
  })
})
;['dragleave', 'drop'].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault()
    e.stopPropagation()
    dropZone.classList.remove('dragover')
  })
})
dropZone.addEventListener('drop', async (e) => {
  const items = await readDroppedEntries(e.dataTransfer)
  if (items.length) enqueueUploads(items, 'drop')
})

$('btn-history').addEventListener('click', openHistoryModal)
$('history-refresh').addEventListener('click', loadUploadHistory)
$('chk-history-current-project').addEventListener('change', loadUploadHistory)
$('history-clear').addEventListener('click', async () => {
  if (!window.confirm('确定清空全部上传记录？')) return
  try {
    await apiJson('/api/upload-history/clear', { method: 'POST' })
    await loadUploadHistory()
    showToast('已清空上传记录')
  } catch (err) {
    showToast(err.message, true)
  }
})
$('history-close').addEventListener('click', closeHistoryModal)
$('history-backdrop').addEventListener('click', closeHistoryModal)

$('preview-close').addEventListener('click', closePreview)
$('preview-backdrop').addEventListener('click', closePreview)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closePreview()
    closeHistoryModal()
    closeProjectModal()
  }
})

initApp()
