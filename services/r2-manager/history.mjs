import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MAX_HISTORY = 200
const MAX_UPLOADED_FILES = 200
const MAX_EXCLUDED_FILES = 50
const MAX_FAILED_FILES = 50

function getHistoryFilePath() {
  const dataDir = process.env.R2_DATA_DIR
    ? path.resolve(process.env.R2_DATA_DIR)
    : path.join(__dirname, 'data')
  return path.join(dataDir, 'upload-history.json')
}

function readRecords() {
  const filePath = getHistoryFilePath()
  if (!fs.existsSync(filePath)) return []
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeRecords(records) {
  const filePath = getHistoryFilePath()
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), 'utf8')
  fs.renameSync(tmpPath, filePath)
}

function toNonNegInt(value) {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function listUploadHistory(limit = 50, projectId = '') {
  const n = Math.min(Math.max(Math.floor(Number(limit) || 50), 1), MAX_HISTORY)
  const targetProject = String(projectId || '').trim()
  const records = readRecords()
  const filtered = targetProject
    ? records.filter((r) => String(r.projectId || '') === targetProject)
    : records
  return filtered.slice(0, n)
}

export function addUploadHistory(entry = {}) {
  const rawUploaded = Array.isArray(entry.uploadedFiles) ? entry.uploadedFiles : []
  const uploadedFiles = rawUploaded.slice(0, MAX_UPLOADED_FILES).map((item) => ({
    key: String(item?.key || ''),
    size: toNonNegInt(item?.size),
  })).filter((item) => item.key)

  const uploadedCount = toNonNegInt(entry.uploadedCount)
  const uploadedFilesTruncated = Boolean(
    entry.uploadedFilesTruncated
      || rawUploaded.length > MAX_UPLOADED_FILES
      || uploadedCount > uploadedFiles.length,
  )

  const rawExcluded = Array.isArray(entry.excludedFiles) ? entry.excludedFiles : []
  const excludedFiles = rawExcluded
    .slice(0, MAX_EXCLUDED_FILES)
    .map((v) => String(v || ''))
    .filter(Boolean)

  const rawFailed = Array.isArray(entry.failedFiles) ? entry.failedFiles : []
  const failedFiles = rawFailed.slice(0, MAX_FAILED_FILES).map((item) => ({
    key: String(item?.key || ''),
    error: String(item?.error || ''),
  })).filter((item) => item.key)

  const record = {
    id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString('hex'),
    createdAt: new Date().toISOString(),
    username: String(entry.username || 'admin'),
    projectId: String(entry.projectId || ''),
    projectName: String(entry.projectName || ''),
    prefix: String(entry.prefix || ''),
    source: String(entry.source || 'upload'),
    uploadedCount,
    uploadedBytes: toNonNegInt(entry.uploadedBytes),
    skippedCount: toNonNegInt(entry.skippedCount),
    excludedCount: toNonNegInt(entry.excludedCount),
    failedCount: toNonNegInt(entry.failedCount),
    durationMs: toNonNegInt(entry.durationMs),
    uploadedFiles,
    uploadedFilesTruncated,
    excludedFiles,
    failedFiles,
  }

  const records = readRecords()
  records.unshift(record)
  if (records.length > MAX_HISTORY) {
    records.length = MAX_HISTORY
  }
  writeRecords(records)
  return record
}

export function deleteUploadHistory(id) {
  const target = String(id || '').trim()
  if (!target) return false
  const records = readRecords()
  const next = records.filter((r) => r.id !== target)
  if (next.length === records.length) return false
  writeRecords(next)
  return true
}

export function clearUploadHistory() {
  writeRecords([])
}
