import express from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  authMiddleware,
  clearLoginFailure,
  createSession,
  destroySession,
  extractToken,
  isLoginLocked,
  opsConfig,
  recordLoginFailure,
  verifyLogin,
  verifyToken,
} from './auth.mjs'
import { deployServices, getGitStatus } from './deployer.mjs'
import { listProcesses, readAppLogs, runAppAction, startOrReloadEcosystem } from './pm2.mjs'
import { applyProxyConfig, previewProxyConfigs, testAndReloadProxy } from './proxy.mjs'
import {
  createCustomService,
  deleteCustomService,
  findAppByName,
  getService,
  getSettings,
  listServices,
  updateServiceApp,
  updateSettings,
} from './registry.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
app.set('trust proxy', 1)
app.use(express.json({ limit: '2mb' }))

function sendErr(res, err, status = 400) {
  res.status(status).json({ ok: false, msg: String(err?.message || err) })
}

/** ── 公开接口 ─────────────────────────────────────────────── */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ops-panel', time: Date.now() })
})

app.post('/api/login', (req, res) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown'
  if (isLoginLocked(ip)) {
    return res.status(429).json({ ok: false, msg: '失败次数过多，请 10 分钟后再试' })
  }
  const { username, password } = req.body || {}
  if (!verifyLogin(username, password)) {
    recordLoginFailure(ip)
    return res.status(401).json({ ok: false, msg: '用户名或密码错误' })
  }
  clearLoginFailure(ip)
  const session = createSession(username)
  res.json({ ok: true, token: session.token, exp: session.exp, username })
})

app.get('/api/me', (req, res) => {
  const session = verifyToken(extractToken(req))
  if (!session) return res.status(401).json({ ok: false, msg: '未登录' })
  res.json({ ok: true, username: session.username })
})

app.use(express.static(path.join(__dirname, 'public')))

/** ── 以下接口需登录 ───────────────────────────────────────── */

app.use('/api', authMiddleware)

app.post('/api/logout', (req, res) => {
  destroySession(extractToken(req))
  res.json({ ok: true })
})

app.get('/api/overview', async (_req, res) => {
  try {
    const [git, pm2] = await Promise.all([getGitStatus(), listProcesses()])
    const procMap = new Map(pm2.processes.map((p) => [p.name, p]))
    const services = listServices().map((svc) => ({
      ...svc,
      apps: svc.apps.map((a) => ({
        ...a,
        runtime: procMap.get(a.name) || {
          name: a.name,
          status: pm2.pm2Available ? 'not_started' : 'unknown',
          pid: 0,
          memory: 0,
          cpu: 0,
          restarts: 0,
          uptimeMs: 0,
        },
      })),
    }))
    res.json({
      ok: true,
      git,
      pm2Available: pm2.pm2Available,
      pm2Error: pm2.error || '',
      settings: getSettings(),
      services,
    })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post('/api/services', async (req, res) => {
  try {
    const { applyProxy = false, startNow = false, ...payload } = req.body || {}
    const svc = createCustomService(payload)
    const results = { service: svc, pm2: null, proxy: null }

    if (startNow) {
      results.pm2 = await startOrReloadEcosystem(svc.effectiveEcoPath).catch((e) => ({
        error: e.message,
      }))
    }
    if (applyProxy) {
      results.proxy = await applyProxyConfig(svc, getSettings()).catch((e) => ({
        error: e.message,
      }))
    }
    res.json({ ok: true, ...results })
  } catch (err) {
    sendErr(res, err, 400)
  }
})

app.put('/api/services/:service/apps/:app', async (req, res) => {
  try {
    const { service, app: appName } = req.params
    const { reloadNow = false, applyProxy = false, ...patch } = req.body || {}
    const updated = updateServiceApp(service, appName, patch)
    const results = { service: updated, pm2: null, proxy: null }

    if (reloadNow) {
      results.pm2 = await startOrReloadEcosystem(updated.effectiveEcoPath).catch((e) => ({
        error: e.message,
      }))
    }
    if (applyProxy) {
      results.proxy = await applyProxyConfig(updated, getSettings()).catch((e) => ({
        error: e.message,
      }))
    }
    res.json({ ok: true, ...results })
  } catch (err) {
    sendErr(res, err, 400)
  }
})

app.delete('/api/services/:service', async (req, res) => {
  try {
    const { deletePm2 = true } = req.body || {}
    const result = deleteCustomService(req.params.service)
    if (deletePm2) {
      for (const appName of result.apps) {
        await runAppAction(appName, 'delete').catch(() => {})
      }
    }
    res.json({ ok: true, ...result })
  } catch (err) {
    sendErr(res, err, 400)
  }
})

app.post('/api/apps/:app/:action', async (req, res) => {
  try {
    const { app: appName, action } = req.params
    const found = findAppByName(appName)
    if (!found) {
      return res.status(404).json({ ok: false, msg: `未找到进程: ${appName}` })
    }
    let result
    if (action === 'start') {
      result = await startOrReloadEcosystem(found.service.effectiveEcoPath)
    } else {
      result = await runAppAction(appName, action)
    }
    res.json({ ok: true, output: (result.stdout || result.stderr || '').trim() })
  } catch (err) {
    sendErr(res, err, 400)
  }
})

app.get('/api/apps/:app/logs', async (req, res) => {
  try {
    const logs = await readAppLogs(req.params.app, req.query.lines || 120)
    res.json({ ok: true, ...logs })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post('/api/deploy', async (req, res) => {
  try {
    const { mode = 'changed', service = '' } = req.body || {}
    const result = await deployServices({ mode, serviceName: service })
    res.json(result)
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.get('/api/services/:service/proxy-preview', (req, res) => {
  const svc = getService(req.params.service)
  if (!svc) return res.status(404).json({ ok: false, msg: '未找到服务' })
  res.json({
    ok: true,
    service: svc.name,
    activeProxyType: getSettings().proxyType,
    configs: previewProxyConfigs(svc),
  })
})

app.post('/api/services/:service/proxy-apply', async (req, res) => {
  try {
    const svc = getService(req.params.service)
    if (!svc) return res.status(404).json({ ok: false, msg: '未找到服务' })
    const result = await applyProxyConfig(svc, getSettings())
    res.json(result)
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.get('/api/settings', (_req, res) => {
  res.json({ ok: true, settings: getSettings() })
})

app.put('/api/settings', (req, res) => {
  try {
    const settings = updateSettings(req.body || {})
    res.json({ ok: true, settings })
  } catch (err) {
    sendErr(res, err, 400)
  }
})

app.post('/api/proxy/reload', async (_req, res) => {
  try {
    const result = await testAndReloadProxy(getSettings())
    res.json(result)
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.listen(opsConfig.port, opsConfig.host, () => {
  console.log(`[ops-panel] listening on http://${opsConfig.host}:${opsConfig.port}`)
  if (opsConfig.password === 'change-me') {
    console.warn('[ops-panel] 警告: 当前仍在使用默认密码 "change-me"，线上请务必通过 config.local.json 或 OPS_PASS 修改！')
  }
})
