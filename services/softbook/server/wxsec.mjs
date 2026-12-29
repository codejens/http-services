import { serverConfig } from './config.mjs'

let tokenCache = { token: '', expireAt: 0 }

// 本地基础敏感词兜底（仅做明显违法违规词拦截，生产环境配合微信 msgSecCheck v2）
const LOCAL_BLOCK_WORDS = ['代考', '包过', '卖答案', '枪手', '办证', '加微信买题']

async function getAccessToken() {
  if (tokenCache.token && Date.now() < tokenCache.expireAt) {
    return tokenCache.token
  }
  const { wxAppId, wxAppSecret } = serverConfig
  if (!wxAppId || !wxAppSecret) return ''

  const url = new URL('https://api.weixin.qq.com/cgi-bin/token')
  url.searchParams.set('grant_type', 'client_credential')
  url.searchParams.set('appid', wxAppId)
  url.searchParams.set('secret', wxAppSecret)

  const res = await fetch(url)
  const data = await res.json()
  if (data && data.access_token) {
    const ttl = Math.max(60, (Number(data.expires_in) || 7200) - 300)
    tokenCache = { token: data.access_token, expireAt: Date.now() + ttl * 1000 }
    return data.access_token
  }
  return ''
}

/**
 * 校验用户发布文本的内容安全性（微信 msgSecCheck v2 + 本地基础词拦截）。
 * @param {string} content
 * @param {string} openid
 * @param {number} scene 1资料 2评论 3论坛 4社交日志
 * @returns {Promise<{ok: boolean, msg?: string}>}
 */
export async function checkMsgSecurity(content, openid, scene = 2) {
  const text = String(content || '').trim()
  if (!text) return { ok: false, msg: '内容不能为空' }
  const lower = text.toLowerCase()
  for (const w of LOCAL_BLOCK_WORDS) {
    if (lower.includes(w)) {
      return { ok: false, msg: '内容包含违规或广告信息，请修改后重试' }
    }
  }

  const { wxAppId, wxAppSecret, devMode } = serverConfig
  if (!wxAppId || !wxAppSecret) {
    if (devMode) return { ok: true }
    return { ok: true }
  }

  try {
    const token = await getAccessToken()
    if (!token) {
      return devMode
        ? { ok: true }
        : { ok: false, msg: '内容安全校验暂不可用，请稍后重试' }
    }
    const url = `https://api.weixin.qq.com/wxa/msg_sec_check?access_token=${encodeURIComponent(token)}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: 2,
        scene,
        openid: String(openid || ''),
        content: text,
      }),
    })
    const data = await res.json()
    if (data && data.errcode === 0 && data.result && data.result.suggest !== 'pass') {
      return { ok: false, msg: '内容包含违规或敏感信息，请修改后重试' }
    }
    return { ok: true }
  } catch (err) {
    console.warn('[wxsec] msg_sec_check error:', err?.message || err)
    return devMode
      ? { ok: true }
      : { ok: false, msg: '内容安全校验暂不可用，请稍后重试' }
  }
}
