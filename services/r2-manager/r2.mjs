import path from 'path'
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { isR2Configured, r2Config } from './auth.mjs'

let client = null

function getClient() {
  if (!isR2Configured()) {
    const err = new Error('R2 尚未配置，请先在 config.local.json 或环境变量中填写 endpoint、accessKeyId、secretAccessKey 和 bucket')
    err.status = 503
    throw err
  }
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: r2Config.r2.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: r2Config.r2.accessKeyId,
        secretAccessKey: r2Config.r2.secretAccessKey,
      },
    })
  }
  return client
}

export function normalizeKey(rawKey) {
  const cleaned = String(rawKey || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
    .trim()
  if (!cleaned) {
    throw new Error('对象路径 key 不能为空')
  }
  const parts = cleaned.split('/')
  if (parts.some((p) => p === '..' || p === '.')) {
    throw new Error(`非法的对象路径: ${rawKey}`)
  }
  return cleaned
}

export function normalizePrefix(rawPrefix) {
  const trimmed = String(rawPrefix || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
    .trim()
  if (!trimmed) return ''
  const parts = trimmed.split('/').filter(Boolean)
  if (parts.some((p) => p === '..' || p === '.')) {
    throw new Error(`非法的目录前缀: ${rawPrefix}`)
  }
  return `${parts.join('/')}/`
}

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.plist': 'application/xml; charset=utf-8',
  '.atlas': 'text/plain; charset=utf-8',
  '.skel': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.cconb': 'application/octet-stream',
}

export function guessContentType(key, fallback) {
  const ext = path.posix.extname(String(key || '').toLowerCase())
  if (ext && MIME_MAP[ext]) return MIME_MAP[ext]
  const fb = String(fallback || '').trim()
  if (fb && fb !== 'application/octet-stream') return fb
  return 'application/octet-stream'
}

export function buildPublicUrl(key) {
  const base = r2Config.r2.publicBaseUrl
  if (!base) return ''
  const encoded = key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
  return `${base}/${encoded}`
}

export async function listObjects({ prefix = '', continuationToken = '', maxKeys = 200 } = {}) {
  const s3 = getClient()
  const normPrefix = normalizePrefix(prefix)
  const limit = Math.min(Math.max(Number(maxKeys) || 200, 1), 1000)

  const res = await s3.send(
    new ListObjectsV2Command({
      Bucket: r2Config.r2.bucket,
      Prefix: normPrefix || undefined,
      Delimiter: '/',
      MaxKeys: limit,
      ContinuationToken: continuationToken || undefined,
    }),
  )

  const folders = (res.CommonPrefixes || [])
    .map((p) => p.Prefix)
    .filter(Boolean)
    .map((p) => ({
      prefix: p,
      name: p.slice(normPrefix.length).replace(/\/+$/, ''),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  const files = (res.Contents || [])
    .filter((obj) => obj.Key && obj.Key !== normPrefix)
    .map((obj) => ({
      key: obj.Key,
      name: obj.Key.slice(normPrefix.length),
      size: obj.Size ?? 0,
      lastModified: obj.LastModified ? obj.LastModified.toISOString() : '',
      etag: obj.ETag ? obj.ETag.replace(/^"|"$/g, '') : '',
      contentType: guessContentType(obj.Key),
      publicUrl: buildPublicUrl(obj.Key),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return {
    prefix: normPrefix,
    folders,
    files,
    isTruncated: Boolean(res.IsTruncated),
    nextToken: res.NextContinuationToken || '',
    publicBaseUrl: r2Config.r2.publicBaseUrl,
  }
}

export async function listAllObjectsMap(prefix = '', maxObjects = 50000) {
  const s3 = getClient()
  const normPrefix = normalizePrefix(prefix)
  const limit = Math.max(1, Number(maxObjects) || 50000)
  const objects = {}
  let total = 0
  let continuationToken

  do {
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: r2Config.r2.bucket,
        Prefix: normPrefix || undefined,
        MaxKeys: 1000,
        ContinuationToken: continuationToken,
      }),
    )
    const contents = res.Contents || []
    for (const obj of contents) {
      if (!obj.Key) continue
      objects[obj.Key] = obj.Size ?? 0
      total += 1
      if (total >= limit) {
        return {
          prefix: normPrefix,
          total,
          truncated: true,
          objects,
        }
      }
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (continuationToken)

  return {
    prefix: normPrefix,
    total,
    truncated: Boolean(continuationToken),
    objects,
  }
}

export async function uploadObject({ key, body, contentType, skipIfSameSize = false }) {
  const s3 = getClient()
  const normKey = normalizeKey(key)
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body || [])
  const finalType = guessContentType(normKey, contentType)

  if (skipIfSameSize) {
    try {
      const head = await s3.send(
        new HeadObjectCommand({
          Bucket: r2Config.r2.bucket,
          Key: normKey,
        }),
      )
      if (Number(head.ContentLength) === buf.length) {
        return {
          key: normKey,
          size: buf.length,
          contentType: head.ContentType || finalType,
          skipped: true,
          publicUrl: buildPublicUrl(normKey),
        }
      }
    } catch (err) {
      const code = err?.$metadata?.httpStatusCode
      if (code !== 404 && err?.name !== 'NotFound' && err?.name !== 'NoSuchKey') {
        throw err
      }
    }
  }

  await s3.send(
    new PutObjectCommand({
      Bucket: r2Config.r2.bucket,
      Key: normKey,
      Body: buf,
      ContentType: finalType,
      ContentLength: buf.length,
    }),
  )

  return {
    key: normKey,
    size: buf.length,
    contentType: finalType,
    skipped: false,
    publicUrl: buildPublicUrl(normKey),
  }
}

export async function deleteObjects(rawKeys) {
  const s3 = getClient()
  const keys = [...new Set((Array.isArray(rawKeys) ? rawKeys : []).map((k) => normalizeKey(k)))]
  if (keys.length === 0) {
    return { deleted: 0, errors: [] }
  }

  let deleted = 0
  const errors = []

  for (let i = 0; i < keys.length; i += 1000) {
    const chunk = keys.slice(i, i + 1000)
    const res = await s3.send(
      new DeleteObjectsCommand({
        Bucket: r2Config.r2.bucket,
        Delete: {
          Objects: chunk.map((Key) => ({ Key })),
          Quiet: false,
        },
      }),
    )
    deleted += (res.Deleted || []).length
    for (const err of res.Errors || []) {
      errors.push({
        key: err.Key,
        code: err.Code,
        message: err.Message,
      })
    }
  }

  return { deleted, errors }
}

export async function deletePrefix(rawPrefix) {
  const s3 = getClient()
  const normPrefix = normalizePrefix(rawPrefix)
  if (!normPrefix) {
    throw new Error('出于安全考虑，禁止按空前缀清空整个存储桶')
  }

  let continuationToken
  let deleted = 0
  const errors = []

  do {
    const listRes = await s3.send(
      new ListObjectsV2Command({
        Bucket: r2Config.r2.bucket,
        Prefix: normPrefix,
        MaxKeys: 1000,
        ContinuationToken: continuationToken,
      }),
    )
    const keys = (listRes.Contents || []).map((obj) => obj.Key).filter(Boolean)
    if (keys.length > 0) {
      const delRes = await s3.send(
        new DeleteObjectsCommand({
          Bucket: r2Config.r2.bucket,
          Delete: {
            Objects: keys.map((Key) => ({ Key })),
            Quiet: false,
          },
        }),
      )
      deleted += (delRes.Deleted || []).length
      for (const err of delRes.Errors || []) {
        errors.push({
          key: err.Key,
          code: err.Code,
          message: err.Message,
        })
      }
    }
    continuationToken = listRes.IsTruncated ? listRes.NextContinuationToken : undefined
  } while (continuationToken)

  return { prefix: normPrefix, deleted, errors }
}

export async function getObject(rawKey) {
  const s3 = getClient()
  const normKey = normalizeKey(rawKey)
  const res = await s3.send(
    new GetObjectCommand({
      Bucket: r2Config.r2.bucket,
      Key: normKey,
    }),
  )
  return {
    key: normKey,
    body: res.Body,
    contentType: res.ContentType || guessContentType(normKey),
    contentLength: res.ContentLength,
    lastModified: res.LastModified,
    etag: res.ETag,
  }
}
