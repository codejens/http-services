import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { r2Config } from './auth.mjs'
import { normalizePrefix } from './r2.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function getProjectsFilePath() {
  const dataDir = process.env.R2_DATA_DIR
    ? path.resolve(process.env.R2_DATA_DIR)
    : path.join(__dirname, 'data')
  return path.join(dataDir, 'projects.json')
}

function makeProjectId(name) {
  const slug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  const suffix = crypto.randomBytes(3).toString('hex')
  return slug ? `${slug}-${suffix}` : `proj-${suffix}`
}

function normalizeProjectItem(item) {
  if (!item || typeof item !== 'object') return null
  const name = String(item.name || '').trim()
  const rawPrefix = String(item.prefix || '').trim()
  if (!name || !rawPrefix) return null
  let prefix = ''
  try {
    prefix = normalizePrefix(rawPrefix)
  } catch {
    return null
  }
  if (!prefix) return null
  const id = String(item.id || '').trim() || makeProjectId(name)
  const exclude = String(item.exclude || '').trim()
  return { id, name, prefix, exclude }
}

function readProjectsFromDisk() {
  const filePath = getProjectsFilePath()
  if (!fs.existsSync(filePath)) {
    const seeded = (Array.isArray(r2Config.projects) ? r2Config.projects : [])
      .map(normalizeProjectItem)
      .filter(Boolean)
    return seeded
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeProjectItem).filter(Boolean)
  } catch {
    return []
  }
}

function writeProjectsToDisk(projects) {
  const filePath = getProjectsFilePath()
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(projects, null, 2), 'utf8')
  fs.renameSync(tmpPath, filePath)
}

export function listProjects() {
  return readProjectsFromDisk()
}

export function saveProject({ id = '', name = '', prefix = '', exclude = '' } = {}) {
  const cleanName = String(name || '').trim()
  if (!cleanName) {
    throw new Error('项目名称不能为空')
  }
  const cleanPrefix = normalizePrefix(prefix)
  if (!cleanPrefix) {
    throw new Error('项目目录前缀不能为空，例如 sgslg/h5/')
  }
  const cleanExclude = String(exclude || '').trim()
  const cleanId = String(id || '').trim()

  const projects = readProjectsFromDisk()
  const dup = projects.find((p) => p.prefix === cleanPrefix && p.id !== cleanId)
  if (dup) {
    throw new Error(`前缀 "${cleanPrefix}" 已被项目 "${dup.name}" 使用`)
  }

  let project
  const existingIdx = cleanId ? projects.findIndex((p) => p.id === cleanId) : -1
  if (existingIdx >= 0) {
    project = {
      id: projects[existingIdx].id,
      name: cleanName,
      prefix: cleanPrefix,
      exclude: cleanExclude,
    }
    projects[existingIdx] = project
  } else {
    project = {
      id: cleanId || makeProjectId(cleanName),
      name: cleanName,
      prefix: cleanPrefix,
      exclude: cleanExclude,
    }
    projects.push(project)
  }

  writeProjectsToDisk(projects)
  return { project, projects }
}

export function deleteProject(id) {
  const target = String(id || '').trim()
  if (!target) {
    return { deleted: false, projects: readProjectsFromDisk() }
  }
  const projects = readProjectsFromDisk()
  const next = projects.filter((p) => p.id !== target)
  const deleted = next.length !== projects.length
  if (deleted) {
    writeProjectsToDisk(next)
  }
  return { deleted, projects: next }
}
