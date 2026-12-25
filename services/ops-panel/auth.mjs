import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const SERVICE_DIR = __dirname
export const REPO_ROOT = path.resolve(__dirname, '..', '..')

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return {}
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function loadConfig() {
  const exampleFile = path.join(__dirname, 'config.example.json')
  const localFile = process.env.OPS_CONFIG_FILE
    ? path.resolve(process.env.OPS_CONFIG_FILE)
    : path.join(__dirname, 'config.local.json')
  const example = readJsonIfExists(exampleFile)
  const local = readJsonIfExists(localFile)
  const cfg = { ...example, ...local }

  return {
    port: Number(process.env.OPS_PORT || process.env.PORT || cfg.port || 3750),
    host: String(process.env.OPS_HOST || cfg.host || '127.0.0.1'),
    username: String(process.env.OPS_USER || cfg.username || 'admin'),
    password: String(process.env.OPS_PASS || cfg.password || 'change-me'),
    sessionHours: Number(process.env.OPS_SESSION_HOURS || cfg.sessionHours || 24),
    proxyType: ['caddy', 'nginx', 'none'].includes(cfg.proxyType) ? cfg.proxyType : 'caddy',
    caddySitesDir: String(cfg.caddySitesDir || '/etc/caddy/sites'),
    caddyConfigFile: String(cfg.caddyConfigFile || '/etc/caddy/Caddyfile'),
    nginxSitesDir: String(cfg.nginxSitesDir || '/etc/nginx/conf.d'),
    useSudo: Boolean(cfg.useSudo),
  }
}

export const opsConfig = loadConfig()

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
    // Perform a dummy compare to keep timing flatter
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
  return safeEqual(username, opsConfig.username) && safeEqual(password, opsConfig.password)
}

export function createSession(username) {
  cleanupSessions()
  const token = crypto.randomBytes(32).toString('hex')
  const exp = Date.now() + opsConfig.sessionHours * 3600 * 1000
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
  req.opsUser = session.username
  next()
}
