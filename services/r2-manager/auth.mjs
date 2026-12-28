import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const SERVICE_DIR = __dirname

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return {}
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function loadConfig() {
  const exampleFile = path.join(__dirname, 'config.example.json')
  const localFile = process.env.R2_CONFIG_FILE
    ? path.resolve(process.env.R2_CONFIG_FILE)
    : path.join(__dirname, 'config.local.json')
  const example = readJsonIfExists(exampleFile)
  const local = readJsonIfExists(localFile)
  const cfg = {
    ...example,
    ...local,
    r2: {
      ...(example.r2 || {}),
      ...(local.r2 || {}),
    },
  }

  const maxFileSizeMB = Number(process.env.R2_MAX_FILE_SIZE_MB || cfg.maxFileSizeMB || 100)
  const publicBaseUrl = String(process.env.R2_PUBLIC_BASE_URL ?? cfg.r2.publicBaseUrl ?? '')
    .trim()
    .replace(/\/+$/, '')

  return {
    port: Number(process.env.R2_PORT || process.env.PORT || cfg.port || 3755),
    host: String(process.env.R2_HOST || cfg.host || '127.0.0.1'),
    username: String(process.env.R2_USER || cfg.username || 'admin'),
    password: String(process.env.R2_PASS || cfg.password || 'change-me'),
    sessionHours: Number(process.env.R2_SESSION_HOURS || cfg.sessionHours || 24),
    maxFileSizeMB: Number.isFinite(maxFileSizeMB) && maxFileSizeMB > 0 ? maxFileSizeMB : 100,
    configFile: localFile,
    projects: Array.isArray(cfg.projects) ? cfg.projects : [],
    r2: {
      endpoint: String(process.env.R2_ENDPOINT ?? cfg.r2.endpoint ?? '').trim().replace(/\/+$/, ''),
      accessKeyId: String(process.env.R2_ACCESS_KEY_ID ?? cfg.r2.accessKeyId ?? '').trim(),
      secretAccessKey: String(process.env.R2_SECRET_ACCESS_KEY ?? cfg.r2.secretAccessKey ?? '').trim(),
      bucket: String(process.env.R2_BUCKET ?? cfg.r2.bucket ?? '').trim(),
      publicBaseUrl,
    },
  }
}

export const r2Config = loadConfig()

export function isR2Configured() {
  const { endpoint, accessKeyId, secretAccessKey, bucket } = r2Config.r2
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) return false
  if (endpoint.includes('<account-id>')) return false
  return true
}

const sessions = new Map()
const failedAttempts = new Map() // ip -> { count, lockedUntil }
const MAX_FAILS = 8
const LOCK_MS = 10 * 60 * 1000

function cleanupSessions() {
  const now = Date.now()
  for (const [token, s] of sessions.entries()) {
    if (s.exp < now) sessions.delete(token)
  }
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8')
  const bb = Buffer.from(String(b || ''), 'utf8')
  if (ba.length !== bb.length) {
    crypto.timingSafeEqual(ba, ba)
    return false
  }
  return crypto.timingSafeEqual(ba, bb)
}

export function isLoginLocked(ip) {
  const rec = failedAttempts.get(ip)
  if (!rec) return false
  if (rec.lockedUntil && rec.lockedUntil > Date.now()) return true
  if (rec.lockedUntil && rec.lockedUntil <= Date.now()) {
    failedAttempts.delete(ip)
  }
  return false
}

export function recordLoginFailure(ip) {
  const rec = failedAttempts.get(ip) || { count: 0, lockedUntil: 0 }
  rec.count += 1
  if (rec.count >= MAX_FAILS) {
    rec.lockedUntil = Date.now() + LOCK_MS
  }
  failedAttempts.set(ip, rec)
}

export function clearLoginFailure(ip) {
  failedAttempts.delete(ip)
}

export function verifyLogin(username, password) {
  return safeEqual(username, r2Config.username) && safeEqual(password, r2Config.password)
}

export function createSession(username) {
  cleanupSessions()
  const token = crypto.randomBytes(32).toString('hex')
  const exp = Date.now() + r2Config.sessionHours * 3600 * 1000
  sessions.set(token, { username, exp })
  return { token, exp }
}

export function verifyToken(token) {
  if (!token) return null
  const session = sessions.get(token)
  if (!session) return null
  if (session.exp < Date.now()) {
    sessions.delete(token)
    return null
  }
  return session
}

export function destroySession(token) {
  if (token) sessions.delete(token)
}

export function extractToken(req) {
  const header = req.headers.authorization || ''
  return header.startsWith('Bearer ') ? header.slice(7).trim() : ''
}

export function authMiddleware(req, res, next) {
  const session = verifyToken(extractToken(req))
  if (!session) {
    return res.status(401).json({ ok: false, msg: '未登录或会话已过期' })
  }
  req.r2User = session.username
  next()
}
