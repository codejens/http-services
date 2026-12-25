import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import { opsConfig } from './auth.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(__dirname, '..', '..')
export const SERVICES_DIR = path.join(REPO_ROOT, 'services')
export const DATA_DIR = process.env.OPS_DATA_DIR
  ? path.resolve(process.env.OPS_DATA_DIR)
  : path.join(__dirname, 'data')
export const REGISTRY_FILE = path.join(DATA_DIR, 'registry.json')
export const PROTECTED_APPS = new Set(['ops-panel'])

const require = createRequire(import.meta.url)

export function isValidName(name) {
  return /^[a-z0-9][a-z0-9_-]*$/.test(String(name || ''))
}

export function isValidPort(port) {
  const n = Number(port)
  return Number.isInteger(n) && n >= 1024 && n <= 65535
}

export function isValidDomain(domain) {
  const d = String(domain || '').trim()
  if (!d) return true
  if (d.length > 253) return false
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/.test(d)
}

function emptyRegistry() {
  return {
    settings: {
      proxyType: opsConfig.proxyType,
      caddySitesDir: opsConfig.caddySitesDir,
      caddyConfigFile: opsConfig.caddyConfigFile,
      nginxSitesDir: opsConfig.nginxSitesDir,
      useSudo: opsConfig.useSudo,
    },
    overrides: {}, // serviceName -> { apps: { appName: { port, portEnvKey, domain, script, interpreter, env } } }
    customServices: {}, // serviceName -> { name, cwd, apps: [...] }
  }
}

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

export function writeFileAtomic(filePath, content) {
  ensureDataDir()
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, content, 'utf8')
  fs.renameSync(tmp, filePath)
}

export function loadRegistry() {
  if (!fs.existsSync(REGISTRY_FILE)) return emptyRegistry()
  try {
    const raw = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'))
    const base = emptyRegistry()
    return {
      settings: { ...base.settings, ...(raw.settings || {}) },
      overrides: raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {},
      customServices: raw.customServices && typeof raw.customServices === 'object' ? raw.customServices : {},
    }
  } catch {
    return emptyRegistry()
  }
}

export function saveRegistry(reg) {
  writeFileAtomic(REGISTRY_FILE, JSON.stringify(reg, null, 2))
}

export function getSettings() {
  return loadRegistry().settings
}

export function updateSettings(patch = {}) {
  const reg = loadRegistry()
  const next = { ...reg.settings }
  if (patch.proxyType !== undefined) {
    if (!['caddy', 'nginx', 'none'].includes(patch.proxyType)) {
      throw new Error('proxyType 必须是 caddy / nginx / none')
    }
    next.proxyType = patch.proxyType
  }
  if (patch.caddySitesDir !== undefined) next.caddySitesDir = String(patch.caddySitesDir).trim()
  if (patch.caddyConfigFile !== undefined) next.caddyConfigFile = String(patch.caddyConfigFile).trim()
  if (patch.nginxSitesDir !== undefined) next.nginxSitesDir = String(patch.nginxSitesDir).trim()
  if (patch.useSudo !== undefined) next.useSudo = Boolean(patch.useSudo)
  reg.settings = next
  saveRegistry(reg)
  return next
}

function detectPortFromEnv(env = {}) {
  for (const key of ['PORT', 'SERVER_PORT', 'ADMIN_PORT', 'OPS_PORT']) {
    if (env[key] !== undefined && Number.isInteger(Number(env[key]))) {
      return { port: Number(env[key]), portEnvKey: key }
    }
  }
  for (const [key, val] of Object.entries(env)) {
    if (/(^|_)PORT$/i.test(key) && Number.isInteger(Number(val))) {
      return { port: Number(val), portEnvKey: key }
    }
  }
  return { port: null, portEnvKey: 'PORT' }
}

function loadEcoModule(ecoPath) {
  const resolved = path.resolve(ecoPath)
  delete require.cache[resolved]
  return require(resolved)
}

function parseProxyDomainsFallback() {
  // Read domain hints from caddy/sites/*.caddy(.example) and nginx/sites/*.conf(.example)
  const hints = new Map() // port -> domain

  const caddyDir = path.join(REPO_ROOT, 'caddy', 'sites')
  if (fs.existsSync(caddyDir)) {
    for (const file of fs.readdirSync(caddyDir)) {
      if (!file.endsWith('.caddy.example') && !file.endsWith('.caddy')) continue
      const text = fs.readFileSync(path.join(caddyDir, file), 'utf8')
      const blockRe = /^([a-zA-Z0-9.-]+)\s*\{([^}]*)\}/gm
      for (const m of text.matchAll(blockRe)) {
        const domain = m[1]
        const body = m[2]
        const proxyMatch = body.match(/reverse_proxy\s+(?:127\.0\.0\.1|localhost):(\d+)/)
        if (proxyMatch) {
          hints.set(Number(proxyMatch[1]), domain)
        }
      }
    }
  }

  const nginxDir = path.join(REPO_ROOT, 'nginx', 'sites')
  if (fs.existsSync(nginxDir)) {
    for (const file of fs.readdirSync(nginxDir)) {
      if (!file.endsWith('.conf.example') && !file.endsWith('.conf')) continue
      const text = fs.readFileSync(path.join(nginxDir, file), 'utf8')
      // Split by top-level "server {" blocks to handle nested "location {" safely
      const chunks = text.split(/(?=^\s*server\s*\{)/m)
      for (const chunk of chunks) {
        if (!/^\s*server\s*\{/.test(chunk)) continue
        const serverNameMatch = chunk.match(/^\s*server_name\s+([^;\s]+)/m)
        const proxyMatch = chunk.match(/proxy_pass\s+https?:\/\/(?:127\.0\.0\.1|localhost):(\d+)/)
        if (serverNameMatch && proxyMatch) {
          const port = Number(proxyMatch[1])
          if (!hints.has(port)) {
            hints.set(port, serverNameMatch[1])
          }
        }
      }
    }
  }

  return hints
}

function legacyRuntimeEcoPathFor(serviceName) {
  return path.join(DATA_DIR, `runtime-ecosystem.${serviceName}.cjs`)
}

export function runtimeEcoPathFor(serviceName) {
  return path.join(DATA_DIR, `runtime-${serviceName}.config.cjs`)
}

function cleanupLegacyRuntimeEco(serviceName) {
  const legacyPath = legacyRuntimeEcoPathFor(serviceName)
  if (fs.existsSync(legacyPath)) {
    try {
      fs.unlinkSync(legacyPath)
    } catch {
      // ignore
    }
  }
}

export function writeRuntimeEcosystem(service) {
  const apps = service.apps.map((app) => {
    const entry = {
      name: app.name,
      script: app.script,
      cwd: app.cwd || service.cwd,
      exec_mode: app.exec_mode || 'fork',
      instances: app.instances || 1,
      autorestart: app.autorestart !== false,
      max_memory_restart: app.max_memory_restart || '300M',
      env: { ...(app.env || {}) },
    }
    if (app.interpreter) {
      entry.interpreter = app.interpreter
    }
    if (app.port && app.portEnvKey) {
      entry.env[app.portEnvKey] = app.port
    }
    return entry
  })

  const content = `// Auto-generated by ops-panel. Do not commit to git.\nmodule.exports = ${JSON.stringify({ apps }, null, 2)}\n`
  const filePath = runtimeEcoPathFor(service.name)
  writeFileAtomic(filePath, content)
  cleanupLegacyRuntimeEco(service.name)
  return filePath
}

export function listServices() {
  const reg = loadRegistry()
  const domainHints = parseProxyDomainsFallback()
  const services = []
  const seenNames = new Set()

  // 1. Scan Git-managed services/*/ecosystem.config.cjs
  if (fs.existsSync(SERVICES_DIR)) {
    const entries = fs
      .readdirSync(SERVICES_DIR, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      const name = entry.name
      const svcDir = path.join(SERVICES_DIR, name)
      const ecoPath = path.join(svcDir, 'ecosystem.config.cjs')
      if (!fs.existsSync(ecoPath)) continue

      let cfg
      try {
        cfg = loadEcoModule(ecoPath)
      } catch (err) {
        services.push({
          name,
          source: 'git',
          cwd: svcDir,
          gitEcoPath: ecoPath,
          effectiveEcoPath: ecoPath,
          hasOverride: false,
          loadError: err.message,
          apps: [],
        })
        seenNames.add(name)
        continue
      }

      const svcOverride = reg.overrides[name]?.apps || {}
      let hasOverride = false

      const apps = (cfg.apps || []).map((raw) => {
        const baseEnv = { ...(raw.env || {}) }
        const { port: basePort, portEnvKey: basePortKey } = detectPortFromEnv(baseEnv)
        const ov = svcOverride[raw.name] || null
        if (ov) hasOverride = true

        const mergedEnv = ov?.env ? { ...baseEnv, ...ov.env } : baseEnv
        const portEnvKey = ov?.portEnvKey || basePortKey
        const port = ov?.port !== undefined && ov?.port !== null ? Number(ov.port) : basePort
        if (port !== null && portEnvKey) {
          mergedEnv[portEnvKey] = port
        }

        const domain =
          ov?.domain !== undefined
            ? String(ov.domain).trim()
            : String(baseEnv.OPS_DOMAIN || baseEnv.DOMAIN || '').trim() || domainHints.get(basePort) || ''

        const description = String(raw.description || baseEnv.OPS_DESC || '').trim()

        return {
          name: raw.name,
          service: name,
          description,
          script: ov?.script || raw.script,
          interpreter: ov?.interpreter !== undefined ? ov.interpreter : raw.interpreter || '',
          cwd: raw.cwd || svcDir,
          exec_mode: raw.exec_mode || 'fork',
          instances: raw.instances || 1,
          autorestart: raw.autorestart !== false,
          max_memory_restart: raw.max_memory_restart || '300M',
          port,
          portEnvKey,
          domain,
          env: mergedEnv,
          basePort,
          protected: PROTECTED_APPS.has(raw.name),
          hasOverride: Boolean(ov),
        }
      })

      seenNames.add(name)
      const runtimePath = runtimeEcoPathFor(name)
      services.push({
        name,
        source: 'git',
        cwd: svcDir,
        gitEcoPath: ecoPath,
        effectiveEcoPath: hasOverride && fs.existsSync(runtimePath) ? runtimePath : ecoPath,
        hasOverride,
        apps,
      })
    }
  }

  // 2. Append panel-created custom services
  for (const [name, custom] of Object.entries(reg.customServices)) {
    if (seenNames.has(name)) continue
    const runtimePath = runtimeEcoPathFor(name)
    const apps = (custom.apps || []).map((app) => ({
      ...app,
      service: name,
      cwd: app.cwd || custom.cwd,
      port: app.port !== undefined && app.port !== null ? Number(app.port) : null,
      portEnvKey: app.portEnvKey || 'PORT',
      domain: String(app.domain || '').trim(),
      env: { ...(app.env || {}) },
      protected: PROTECTED_APPS.has(app.name),
      hasOverride: false,
    }))
    services.push({
      name,
      source: 'custom',
      cwd: custom.cwd,
      gitEcoPath: null,
      effectiveEcoPath: runtimePath,
      hasOverride: false,
      apps,
    })
  }

  return services
}

export function getService(serviceName) {
  return listServices().find((s) => s.name === serviceName) || null
}

export function collectUsedPorts(exclude = null) {
  const map = new Map() // port -> "service/app"
  for (const svc of listServices()) {
    for (const app of svc.apps) {
      if (!app.port) continue
      if (exclude && exclude.service === svc.name && exclude.app === app.name) continue
      map.set(Number(app.port), `${svc.name}/${app.name}`)
    }
  }
  return map
}

export function findAppByName(appName) {
  for (const svc of listServices()) {
    const app = svc.apps.find((a) => a.name === appName)
    if (app) return { service: svc, app }
  }
  return null
}

export function createCustomService(payload) {
  const name = String(payload?.name || '').trim()
  const appName = String(payload?.appName || name).trim()
  const script = String(payload?.script || 'index.mjs').trim()
  const interpreter = String(payload?.interpreter || '').trim()
  const port = Number(payload?.port)
  const portEnvKey = String(payload?.portEnvKey || 'PORT').trim() || 'PORT'
  const domain = String(payload?.domain || '').trim()
  const customCwd = String(payload?.cwd || '').trim()
  const extraEnv = payload?.env && typeof payload.env === 'object' ? payload.env : {}

  if (!isValidName(name)) {
    throw new Error('服务名不合法（仅允许小写字母、数字、- 和 _，且需以字母或数字开头）')
  }
  if (!isValidName(appName)) {
    throw new Error('PM2 进程名不合法（仅允许小写字母、数字、- 和 _）')
  }
  if (!isValidPort(port)) {
    throw new Error('端口必须是 1024-65535 之间的整数')
  }
  if (!isValidDomain(domain)) {
    throw new Error('域名格式不合法')
  }
  if (!/^[A-Z_][A-Z0-9_]*$/.test(portEnvKey)) {
    throw new Error('端口环境变量名不合法（示例：PORT / SERVER_PORT）')
  }
  if (!script) {
    throw new Error('启动脚本路径不能为空')
  }
  if (PROTECTED_APPS.has(appName)) {
    throw new Error(`进程名 "${appName}" 为系统保留名称`)
  }

  const existingServices = listServices()
  if (existingServices.some((s) => s.name === name)) {
    throw new Error(`服务 "${name}" 已存在`)
  }
  if (existingServices.some((s) => s.apps.some((a) => a.name === appName))) {
    throw new Error(`PM2 进程名 "${appName}" 已被占用`)
  }

  const usedPorts = collectUsedPorts()
  if (usedPorts.has(port)) {
    throw new Error(`端口 ${port} 已被占用: ${usedPorts.get(port)}`)
  }

  const cwd = customCwd ? path.resolve(customCwd) : path.join(SERVICES_DIR, name)
  const env = {
    NODE_ENV: 'production',
    ...Object.fromEntries(
      Object.entries(extraEnv).map(([k, v]) => [String(k), String(v)]),
    ),
    [portEnvKey]: port,
  }

  const reg = loadRegistry()
  reg.customServices[name] = {
    name,
    cwd,
    createdAt: new Date().toISOString(),
    apps: [
      {
        name: appName,
        script,
        interpreter,
        cwd,
        exec_mode: 'fork',
        instances: 1,
        autorestart: true,
        max_memory_restart: '300M',
        port,
        portEnvKey,
        domain,
        env,
      },
    ],
  }
  saveRegistry(reg)

  const svc = getService(name)
  writeRuntimeEcosystem(svc)
  return getService(name)
}

export function updateServiceApp(serviceName, appName, patch = {}) {
  const svc = getService(serviceName)
  if (!svc) throw new Error(`未找到服务: ${serviceName}`)
  const app = svc.apps.find((a) => a.name === appName)
  if (!app) throw new Error(`未找到进程: ${serviceName}/${appName}`)

  const nextPort = patch.port !== undefined && patch.port !== '' ? Number(patch.port) : app.port
  const nextPortEnvKey =
    patch.portEnvKey !== undefined ? String(patch.portEnvKey).trim() || app.portEnvKey : app.portEnvKey
  const nextDomain = patch.domain !== undefined ? String(patch.domain).trim() : app.domain
  const nextScript = patch.script !== undefined ? String(patch.script).trim() || app.script : app.script
  const nextInterpreter =
    patch.interpreter !== undefined ? String(patch.interpreter).trim() : app.interpreter

  if (nextPort !== null && !isValidPort(nextPort)) {
    throw new Error('端口必须是 1024-65535 之间的整数')
  }
  if (!isValidDomain(nextDomain)) {
    throw new Error('域名格式不合法')
  }
  if (!/^[A-Z_][A-Z0-9_]*$/.test(nextPortEnvKey)) {
    throw new Error('端口环境变量名不合法')
  }

  if (nextPort !== null) {
    const usedPorts = collectUsedPorts({ service: serviceName, app: appName })
    if (usedPorts.has(nextPort)) {
      throw new Error(`端口 ${nextPort} 已被占用: ${usedPorts.get(nextPort)}`)
    }
  }

  const nextEnv =
    patch.env && typeof patch.env === 'object'
      ? Object.fromEntries(Object.entries(patch.env).map(([k, v]) => [String(k), String(v)]))
      : { ...(app.env || {}) }
  if (nextPort !== null) {
    nextEnv[nextPortEnvKey] = nextPort
  }

  const reg = loadRegistry()
  if (svc.source === 'custom') {
    const target = reg.customServices[serviceName]
    const idx = target.apps.findIndex((a) => a.name === appName)
    if (idx < 0) throw new Error(`未找到自定义进程: ${appName}`)
    target.apps[idx] = {
      ...target.apps[idx],
      port: nextPort,
      portEnvKey: nextPortEnvKey,
      domain: nextDomain,
      script: nextScript,
      interpreter: nextInterpreter,
      env: nextEnv,
    }
  } else {
    if (!reg.overrides[serviceName]) reg.overrides[serviceName] = { apps: {} }
    if (!reg.overrides[serviceName].apps) reg.overrides[serviceName].apps = {}
    reg.overrides[serviceName].apps[appName] = {
      port: nextPort,
      portEnvKey: nextPortEnvKey,
      domain: nextDomain,
      script: nextScript,
      interpreter: nextInterpreter,
      env: nextEnv,
      updatedAt: new Date().toISOString(),
    }
  }

  saveRegistry(reg)
  const updated = getService(serviceName)
  writeRuntimeEcosystem(updated)
  return getService(serviceName)
}

export function deleteCustomService(serviceName) {
  const reg = loadRegistry()
  if (!reg.customServices[serviceName]) {
    throw new Error('仅支持删除通过面板新增的自定义服务（Git 管理服务请在仓库中删除）')
  }
  const apps = (reg.customServices[serviceName].apps || []).map((a) => a.name)
  delete reg.customServices[serviceName]
  saveRegistry(reg)

  const runtimePath = runtimeEcoPathFor(serviceName)
  if (fs.existsSync(runtimePath)) {
    try {
      fs.unlinkSync(runtimePath)
    } catch {
      // ignore
    }
  }
  cleanupLegacyRuntimeEco(serviceName)
  return { deletedService: serviceName, apps }
}
