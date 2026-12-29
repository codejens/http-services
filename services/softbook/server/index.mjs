import crypto from 'crypto'
import express from 'express'
import fs from 'fs'
import multer from 'multer'
import path from 'path'
import { authMiddleware, code2Session, optionalAuth, signToken } from './auth.mjs'
import {
  AD_UNLOCK_DAILY_CAP,
  AD_UNLOCK_MS,
  INVITE_UNLOCK_MS,
  PLANS,
  serverConfig,
} from './config.mjs'
import {
  AVATAR_DIR,
  addQuestionNote,
  appendFeedback,
  createTeam,
  deleteQuestionNote,
  extendPaidVip,
  extendTempVip,
  getAdUnlockCount,
  getMembership,
  getOrder,
  getSyncDoc,
  getTeamById,
  getUserTeam,
  hasBeenInvited,
  incrementAdUnlock,
  joinTeam,
  leaveTeam,
  listAvailableSeasonIds,
  listHotWrong,
  listQuestionNotes,
  listRank,
  listRegionRank,
  listSeasonPersonalRank,
  markOrderPaid,
  patchSyncProfile,
  pokeTeamMember,
  recordInvite,
  recordQuestionStat,
  reportQuestionNote,
  saveOrder,
  saveSyncDoc,
  switchUserProvince,
  syncTeamCheckin,
  toggleNoteLike,
  upsertRank,
  upsertSeasonRank,
} from './store.mjs'
import { checkMsgSecurity } from './wxsec.mjs'
import { PROVINCES, extractClientIp, lookupIpProvince } from './region.mjs'
import { getSeasonForDate, parseSeasonMeta } from './seasons.mjs'
import { createJsapiOrder, decryptPayNotify, isWxPayConfigured } from './wxpay.mjs'

const ALLOWED_AVATAR_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif'])

function createRateLimiter({ windowMs, max, keyFn, message }) {
  const buckets = new Map()
  let lastCleanup = Date.now()
  return (req, res, next) => {
    const now = Date.now()
    if (now - lastCleanup > windowMs) {
      lastCleanup = now
      for (const [k, hits] of buckets.entries()) {
        const recent = hits.filter((ts) => now - ts < windowMs)
        if (recent.length) buckets.set(k, recent)
        else buckets.delete(k)
      }
    }
    const key = String(keyFn(req) || 'anonymous')
    const hits = (buckets.get(key) || []).filter((ts) => now - ts < windowMs)
    if (hits.length >= max) {
      buckets.set(key, hits)
      return res.status(429).json({ code: 429, msg: message || '请求过于频繁，请稍后再试' })
    }
    hits.push(now)
    buckets.set(key, hits)
    next()
  }
}

const loginLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  keyFn: (req) => extractClientIp(req) || req.ip || 'unknown',
  message: '登录请求过于频繁，请稍后再试',
})

const avatarLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  keyFn: (req) => req.openid || extractClientIp(req) || req.ip || 'unknown',
  message: '头像上传过于频繁，请稍后再试',
})

const feedLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 5,
  keyFn: (req) => extractClientIp(req) || req.ip || 'unknown',
  message: '反馈提交过于频繁，请稍后再试',
})

const statLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 200,
  keyFn: (req) => req.openid || extractClientIp(req) || req.ip || 'unknown',
  message: '统计上报过于频繁',
})

const noteLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 20,
  keyFn: (req) => req.openid || extractClientIp(req) || req.ip || 'unknown',
  message: '提交过于频繁，请稍后再试',
})

const app = express()
app.set('trust proxy', 1)
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

fs.mkdirSync(AVATAR_DIR, { recursive: true })
app.use('/uploads/avatars', express.static(AVATAR_DIR))

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
})

function todayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

app.get('/api/health', (_req, res) => {
  res.json({ code: 0, ok: true, time: Date.now() })
})

// ── 登录 ──────────────────────────────────────────────────

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  try {
    const { code } = req.body || {}
    const { openid } = await code2Session(code)
    const token = signToken(openid)
    res.json({ code: 0, token, openid })
  } catch (err) {
    res.status(400).json({ code: 1, msg: err?.message || '登录失败' })
  }
})

// ── 学习数据同步 ──────────────────────────────────────────

app.get('/api/sync', authMiddleware, (req, res) => {
  const doc = getSyncDoc(req.openid)
  res.json({ code: 0, data: doc })
})

app.put('/api/sync', authMiddleware, (req, res) => {
  saveSyncDoc(req.openid, req.body)
  res.json({ code: 0, ok: true })
})

app.patch('/api/sync/profile', authMiddleware, (req, res) => {
  const profile = req.body?.profile
  if (!profile || typeof profile !== 'object') {
    return res.status(400).json({ code: 1, msg: '缺少 profile 参数' })
  }
  patchSyncProfile(req.openid, profile)
  res.json({ code: 0, ok: true })
})

// ── 头像上传 ──────────────────────────────────────────────

app.post('/api/upload/avatar', authMiddleware, avatarLimiter, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ code: 1, msg: '请选择图片文件' })
  }
  const rawExt = path.extname(req.file.originalname || '').toLowerCase()
  const ext = ALLOWED_AVATAR_EXT.has(rawExt) ? rawExt : '.png'
  const filename = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`
  fs.mkdirSync(AVATAR_DIR, { recursive: true })
  fs.writeFileSync(path.join(AVATAR_DIR, filename), req.file.buffer)

  const base = serverConfig.publicBaseUrl || `${req.protocol}://${req.get('host')}`
  res.json({ code: 0, url: `${base}/uploads/avatars/${filename}` })
})

// ── 排行榜 ────────────────────────────────────────────────

app.post('/api/rank', authMiddleware, (req, res) => {
  const body = req.body || {}
  upsertRank(req.openid, body)
  const currentSeason = getSeasonForDate(new Date(), serverConfig.examSchedule)
  const ipProvince = lookupIpProvince(extractClientIp(req))
  const seasonRes = upsertSeasonRank(currentSeason.id, req.openid, body, ipProvince)
  res.json({
    code: 0,
    ok: true,
    season: currentSeason,
    province: seasonRes.record.province,
    provinceSwitched: seasonRes.record.provinceSwitched,
    seasonCorrect: seasonRes.record.seasonCorrect,
    acceptedDelta: seasonRes.acceptedDelta,
    dailyRemaining: seasonRes.dailyRemaining,
  })
})

app.get('/api/rank', optionalAuth, (req, res) => {
  const board = String(req.query.board || 'correct')
  const reqSeasonId = String(req.query.season || '').trim()
  const schedule = serverConfig.examSchedule
  const currentSeason = getSeasonForDate(new Date(), schedule)

  if (reqSeasonId || board === 'correct') {
    const activeSeason = parseSeasonMeta(reqSeasonId, schedule, currentSeason.id) || currentSeason
    const seasonBoard = board === 'score' ? 'score' : 'correct'
    const rows = listSeasonPersonalRank(activeSeason.id, seasonBoard, 50, req.openid || '')
    const seasons = listAvailableSeasonIds(currentSeason.id)
      .map((id) => parseSeasonMeta(id, schedule, currentSeason.id))
      .filter(Boolean)
    return res.json({ code: 0, data: rows, season: activeSeason, seasons })
  }

  const rows = listRank(board, 50).map((row) => ({
    nick: row.nick,
    avatar: row.avatar,
    bestScore: row.bestScore,
    bestTimeMs: row.bestTimeMs,
    mockCount: row.mockCount,
    totalAnswered: row.totalAnswered,
    updatedAt: row.updatedAt,
    isMe: Boolean(req.openid && row.openid === req.openid),
  }))
  res.json({ code: 0, data: rows })
})

app.get('/api/rank/region', optionalAuth, (req, res) => {
  const schedule = serverConfig.examSchedule
  const currentSeason = getSeasonForDate(new Date(), schedule)
  const reqSeasonId = String(req.query.season || '').trim()
  const activeSeason = parseSeasonMeta(reqSeasonId, schedule, currentSeason.id) || currentSeason
  const metric = ['correct', 'avg', 'pass'].includes(String(req.query.metric || ''))
    ? String(req.query.metric)
    : 'correct'
  const ipProvince = lookupIpProvince(extractClientIp(req))
  const { list, myRegion } = listRegionRank(activeSeason.id, metric, req.openid || '', ipProvince)
  const seasons = listAvailableSeasonIds(currentSeason.id)
    .map((id) => parseSeasonMeta(id, schedule, currentSeason.id))
    .filter(Boolean)

  res.json({
    code: 0,
    data: {
      season: activeSeason,
      seasons,
      metric,
      list,
      myRegion,
      provinces: PROVINCES,
    },
  })
})

app.post('/api/rank/province', authMiddleware, (req, res) => {
  try {
    const currentSeason = getSeasonForDate(new Date(), serverConfig.examSchedule)
    const ipProvince = lookupIpProvince(extractClientIp(req))
    const result = switchUserProvince(currentSeason.id, req.openid, req.body?.province, ipProvince)
    res.json({
      code: 0,
      ok: true,
      province: result.record.province,
      provinceSwitched: result.record.provinceSwitched,
      msg: result.msg,
    })
  } catch (err) {
    res.status(err?.statusCode || 400).json({ code: 1, msg: err?.message || '切换省份失败' })
  }
})

// ── 会员体系 ──────────────────────────────────────────────

app.get('/api/vip', authMiddleware, (req, res) => {
  res.json({ code: 0, data: getMembership(req.openid) })
})

app.post('/api/vip/grant-ad', authMiddleware, (req, res) => {
  const day = todayKey()
  const count = getAdUnlockCount(req.openid, day)
  if (count >= AD_UNLOCK_DAILY_CAP) {
    return res.json({ code: 0, ok: false, msg: '今日解锁次数已用完' })
  }
  const nextCount = incrementAdUnlock(req.openid, day)
  const tempExpireAt = extendTempVip(req.openid, AD_UNLOCK_MS)
  res.json({
    code: 0,
    ok: true,
    tempExpireAt,
    remaining: AD_UNLOCK_DAILY_CAP - nextCount,
  })
})

app.post('/api/vip/accept-invite', authMiddleware, (req, res) => {
  const inviter = String(req.body?.inviter || '').trim()
  if (!inviter || inviter === req.openid) {
    return res.json({ code: 0, ok: false, msg: '无效邀请' })
  }
  if (hasBeenInvited(req.openid)) {
    return res.json({ code: 0, ok: false, msg: '该用户已被邀请过' })
  }
  recordInvite(inviter, req.openid)
  extendTempVip(inviter, INVITE_UNLOCK_MS)
  res.json({ code: 0, ok: true })
})

app.post('/api/vip/create-order', authMiddleware, async (req, res) => {
  const plan = String(req.body?.plan || '')
  const conf = PLANS[plan]
  if (!conf) {
    return res.json({ code: 0, ok: false, msg: '套餐不存在' })
  }
  if (!isWxPayConfigured()) {
    return res.json({ code: 0, ok: false, msg: '服务端暂未配置微信支付，请先通过看广告或邀请解锁' })
  }
  const outTradeNo = `vip${Date.now()}${Math.floor(Math.random() * 1000)}`
  saveOrder({
    outTradeNo,
    openid: req.openid,
    plan,
    days: conf.days,
    fee: conf.fee,
    paid: false,
    createdAt: Date.now(),
  })
  try {
    const payment = await createJsapiOrder({
      outTradeNo,
      description: conf.body,
      totalFee: conf.fee,
      openid: req.openid,
    })
    res.json({ code: 0, ok: true, payment, outTradeNo })
  } catch (err) {
    res.json({ code: 0, ok: false, msg: err?.message || '下单失败' })
  }
})

app.post('/api/vip/pay-callback', (req, res) => {
  try {
    const tx = decryptPayNotify(req.body)
    if (tx.trade_state !== 'SUCCESS') {
      return res.status(200).json({ code: 'SUCCESS', message: '成功' })
    }
    const order = getOrder(tx.out_trade_no)
    if (order && !order.paid) {
      markOrderPaid(order.outTradeNo)
      extendPaidVip(order.openid, order.days, order.plan)
    }
    res.status(200).json({ code: 'SUCCESS', message: '成功' })
  } catch (err) {
    res.status(500).json({ code: 'FAIL', message: err?.message || '处理失败' })
  }
})

// ── 全站高频易错题 ────────────────────────────────────────

app.post('/api/questions/stat', statLimiter, optionalAuth, (req, res) => {
  const { kmId, paperId, paperQIndex, isCorrect } = req.body || {}
  recordQuestionStat(kmId, paperId, paperQIndex, Boolean(isCorrect))
  res.json({ code: 0, ok: true })
})

app.get('/api/questions/hot-wrong', (req, res) => {
  const kmId = String(req.query?.kmId || '').trim()
  const limit = Number(req.query?.limit) || 50
  const list = listHotWrong(kmId, limit)
  res.json({ code: 0, list })
})

// ── 考友口诀 / 笔记 ──────────────────────────────────────

app.get('/api/notes', optionalAuth, (req, res) => {
  const qKey = String(req.query?.qKey || '').trim()
  const list = listQuestionNotes(qKey, req.openid || '')
  res.json({ code: 0, list })
})

app.post('/api/notes', noteLimiter, authMiddleware, async (req, res) => {
  try {
    const { qKey, content, nickName, avatarUrl } = req.body || {}
    const sec = await checkMsgSecurity(content, req.openid, 2)
    if (!sec.ok) {
      return res.status(400).json({ code: 1, msg: sec.msg || '内容包含违规信息' })
    }
    const note = addQuestionNote(qKey, {
      openid: req.openid,
      nickName,
      avatarUrl,
      content,
    })
    res.json({ code: 0, ok: true, note })
  } catch (err) {
    res.status(err?.statusCode || 400).json({ code: 1, msg: err?.message || '发布失败' })
  }
})

app.post('/api/notes/:id/like', authMiddleware, (req, res) => {
  const result = toggleNoteLike(req.body?.qKey, req.params.id, req.openid)
  if (!result) return res.status(404).json({ code: 1, msg: '笔记不存在' })
  res.json({ code: 0, ...result })
})

app.post('/api/notes/:id/report', authMiddleware, (req, res) => {
  const result = reportQuestionNote(req.body?.qKey, req.params.id, req.openid)
  if (!result) return res.status(404).json({ code: 1, msg: '笔记不存在' })
  res.json({ code: 0, ...result })
})

app.post('/api/notes/:id/delete', authMiddleware, (req, res) => {
  const ok = deleteQuestionNote(req.body?.qKey, req.params.id, req.openid)
  if (!ok) return res.status(404).json({ code: 1, msg: '笔记不存在或无权删除' })
  res.json({ code: 0, ok: true })
})

// ── 3~5 人备考冲刺小队 ────────────────────────────────────

app.get('/api/team/my', authMiddleware, (req, res) => {
  res.json({ code: 0, team: getUserTeam(req.openid) })
})

app.get('/api/team/preview', optionalAuth, (req, res) => {
  const team = getTeamById(req.query?.teamId, req.openid || '')
  if (!team) return res.status(404).json({ code: 1, msg: '小队不存在或已解散' })
  res.json({ code: 0, team })
})

app.post('/api/team/create', noteLimiter, authMiddleware, async (req, res) => {
  try {
    const { name, subject, nickName, avatarUrl } = req.body || {}
    const sec = await checkMsgSecurity(name, req.openid, 2)
    if (!sec.ok) {
      return res.status(400).json({ code: 1, msg: sec.msg || '队名包含违规信息' })
    }
    const team = createTeam(req.openid, { name, subject, nickName, avatarUrl })
    res.json({ code: 0, ok: true, team })
  } catch (err) {
    res.status(err?.statusCode || 400).json({ code: 1, msg: err?.message || '创建失败' })
  }
})

app.post('/api/team/join', authMiddleware, (req, res) => {
  try {
    const { teamId, nickName, avatarUrl } = req.body || {}
    const team = joinTeam(teamId, req.openid, { nickName, avatarUrl })
    res.json({ code: 0, ok: true, team })
  } catch (err) {
    res.status(err?.statusCode || 400).json({ code: 1, msg: err?.message || '加入失败' })
  }
})

app.post('/api/team/leave', authMiddleware, (req, res) => {
  const result = leaveTeam(req.openid)
  res.json({ code: 0, ...result })
})

app.post('/api/team/checkin', authMiddleware, (req, res) => {
  const { todayCount, nickName, avatarUrl } = req.body || {}
  const team = syncTeamCheckin(req.openid, todayCount, nickName, avatarUrl)
  res.json({ code: 0, team })
})

app.post('/api/team/poke', authMiddleware, (req, res) => {
  try {
    const team = pokeTeamMember(req.openid, req.body?.targetOpenid)
    res.json({ code: 0, ok: true, team })
  } catch (err) {
    res.status(err?.statusCode || 400).json({ code: 1, msg: err?.message || '提醒失败' })
  }
})

// ── 留言反馈 ──────────────────────────────────────────────

app.post('/api/feed/add', feedLimiter, optionalAuth, (req, res) => {
  const content = String(req.body?.content || '').trim()
  if (!content) {
    return res.status(400).json({ code: 1, msg: '请填写留言内容' })
  }
  if (content.length > 1000) {
    return res.status(400).json({ code: 1, msg: '留言内容不能超过 1000 字' })
  }
  appendFeedback({
    tel: String(req.body?.tel || '').trim().slice(0, 100),
    content,
    id: req.body?.id ? String(req.body.id).slice(0, 64) : '',
    tihao: req.body?.tihao ? String(req.body.tihao).slice(0, 32) : '',
    title: req.body?.title ? String(req.body.title).slice(0, 200) : '',
    openid: req.openid || String(req.body?.openid || '').slice(0, 64),
    createdAt: Date.now(),
  })
  res.json({ code: 0, ok: true })
})

app.use((err, _req, res, _next) => {
  res.status(500).json({ code: 1, msg: err?.message || '服务器内部错误' })
})

export { app }

if (process.env.NO_AUTO_LISTEN !== '1') {
  app.listen(serverConfig.port, () => {
    console.log(`SoftBook API 服务已启动: http://0.0.0.0:${serverConfig.port}`)
  })
}
