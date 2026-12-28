import express from 'express'
import path from 'path'
import { Readable } from 'stream'
import { fileURLToPath } from 'url'
import {
  authMiddleware,
  clearLoginFailure,
  createSession,
  destroySession,
  extractToken,
  isLoginLocked,
  isR2Configured,
  r2Config,
  recordLoginFailure,
  verifyLogin,
  verifyToken,
} from './auth.mjs'
import {
  deleteObjects,
  deletePrefix,
  getObject,
  listAllObjectsMap,
  listObjects,
  uploadObject,
} from './r2.mjs'
import {
  addUploadHistory,
  clearUploadHistory,
  deleteUploadHistory,
  listUploadHistory,
} from './history.mjs'
import {
  deleteProject,
  listProjects,
  saveProject,
} from './projects.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
app.set('trust proxy', 1)

function sendErr(res, err, fallbackStatus = 400) {
  const status = err?.status || err?.$metadata?.httpStatusCode || fallbackStatus
  const httpStatus = status >= 400 && status <= 599 ? status : fallbackStatus
  res.status(httpStatus).json({ ok: false, msg: String(err?.message || err) })
}

/** ── 公开接口 ─────────────────────────────────────────────── */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'r2-manager', time: Date.now() })
})

app.post('/api/login', express.json({ limit: '16kb' }), (req, res) => {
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

app.get('/api/status', (_req, res) => {
  let endpointHost = ''
  if (r2Config.r2.endpoint) {
    try {
      endpointHost = new URL(r2Config.r2.endpoint).host
    } catch {
      endpointHost = r2Config.r2.endpoint
    }
  }
  res.json({
    ok: true,
    configured: isR2Configured(),
    bucket: r2Config.r2.bucket || '',
    endpointHost,
    publicBaseUrl: r2Config.r2.publicBaseUrl || '',
    maxFileSizeMB: r2Config.maxFileSizeMB,
  })
})

app.get('/api/objects', async (req, res) => {
  try {
    const prefix = String(req.query.prefix || '')
    const continuationToken = String(req.query.token || '')
    const maxKeys = Number(req.query.limit || 200)
    const data = await listObjects({ prefix, continuationToken, maxKeys })
    res.json({ ok: true, ...data })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.get('/api/objects-map', async (req, res) => {
  try {
    const prefix = String(req.query.prefix || '')
    const data = await listAllObjectsMap(prefix)
    res.json({ ok: true, ...data })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.get('/api/projects', (_req, res) => {
  try {
    res.json({ ok: true, projects: listProjects() })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post('/api/projects', express.json({ limit: '64kb' }), (req, res) => {
  try {
    const result = saveProject(req.body || {})
    res.json({ ok: true, ...result })
  } catch (err) {
    sendErr(res, err, 400)
  }
})

app.delete('/api/projects/:id', (req, res) => {
  try {
    const result = deleteProject(req.params.id)
    res.json({ ok: true, ...result })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.get('/api/upload-history', (req, res) => {
  try {
    const limit = Number(req.query.limit || 50)
    const projectId = String(req.query.projectId || '')
    res.json({ ok: true, records: listUploadHistory(limit, projectId) })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post('/api/upload-history', express.json({ limit: '512kb' }), (req, res) => {
  try {
    const record = addUploadHistory({ ...(req.body || {}), username: req.r2User })
    res.json({ ok: true, record })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.delete('/api/upload-history/:id', (req, res) => {
  try {
    const deleted = deleteUploadHistory(req.params.id)
    res.json({ ok: true, deleted })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post('/api/upload-history/clear', (_req, res) => {
  try {
    clearUploadHistory()
    res.json({ ok: true })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post(
  '/api/upload',
  express.raw({ type: () => true, limit: `${r2Config.maxFileSizeMB}mb` }),
  async (req, res) => {
    try {
      const key = String(req.query.key || '')
      if (!key) return res.status(400).json({ ok: false, msg: '缺少参数 key' })
      const skipIfSameSize =
        req.query.skipExisting === '1' || req.query.skipExisting === 'true'
      const contentType = String(
        req.headers['x-file-content-type'] || req.headers['content-type'] || '',
      )
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
      const result = await uploadObject({ key, body, contentType, skipIfSameSize })
      res.json({ ok: true, ...result })
    } catch (err) {
      sendErr(res, err, 500)
    }
  },
)

app.post('/api/delete', express.json({ limit: '2mb' }), async (req, res) => {
  try {
    const keys = req.body?.keys
    if (!Array.isArray(keys) || keys.length === 0) {
      return res.status(400).json({ ok: false, msg: '请提供要删除的 keys 数组' })
    }
    const result = await deleteObjects(keys)
    res.json({ ok: true, ...result })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.post('/api/delete-prefix', express.json({ limit: '64kb' }), async (req, res) => {
  try {
    const prefix = String(req.body?.prefix || '')
    const result = await deletePrefix(prefix)
    res.json({ ok: true, ...result })
  } catch (err) {
    sendErr(res, err, 500)
  }
})

app.get('/api/object', async (req, res) => {
  try {
    const key = String(req.query.key || '')
    if (!key) return res.status(400).json({ ok: false, msg: '缺少参数 key' })
    const download = req.query.download === '1' || req.query.download === 'true'
    const obj = await getObject(key)
    res.setHeader('Content-Type', obj.contentType)
    if (obj.contentLength != null) {
      res.setHeader('Content-Length', String(obj.contentLength))
    }
    if (download) {
      const fileName = path.posix.basename(obj.key)
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      )
    }
    if (!obj.body) {
      return res.end()
    }
    if (typeof obj.body.pipe === 'function') {
      obj.body.on('error', (err) => {
        if (!res.headersSent) sendErr(res, err, 500)
        else res.end()
      })
      obj.body.pipe(res)
    } else if (typeof obj.body.transformToWebStream === 'function') {
      Readable.fromWeb(obj.body.transformToWebStream()).pipe(res)
    } else {
      const bytes = await obj.body.transformToByteArray()
      res.end(Buffer.from(bytes))
    }
  } catch (err) {
    sendErr(res, err, 500)
  }
})

// Catch payload-too-large and other express errors as JSON
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      ok: false,
      msg: `文件超过单文件大小限制 (${r2Config.maxFileSizeMB} MB)`,
    })
  }
  sendErr(res, err, 500)
})

app.listen(r2Config.port, r2Config.host, () => {
  console.log(
    `[r2-manager] listening on http://${r2Config.host}:${r2Config.port} (configured=${isR2Configured()}, bucket=${r2Config.r2.bucket || '-'})`,
  )
})
