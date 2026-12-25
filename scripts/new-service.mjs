#!/usr/bin/env node
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const SERVICES_DIR = path.join(REPO_ROOT, 'services')
const TEMPLATE_DIR = path.join(REPO_ROOT, 'templates', 'service-template')
const CADDY_SITES_DIR = path.join(REPO_ROOT, 'caddy', 'sites')
const NGINX_SITES_DIR = path.join(REPO_ROOT, 'nginx', 'sites')
const require = createRequire(import.meta.url)

function printHelp() {
  console.log(`新 HTTP 服务骨架生成工具

用法:
  node scripts/new-service.mjs <service-name> --port <port> [--domain <domain>]

参数:
  <service-name>     服务名称（仅允许小写字母、数字、- 和 _）
  --port <port>      本地监听端口（1024-65535，自动检测与现有服务是否冲突）
  --domain <domain>  可选，Caddy 反代域名（默认 <service-name>.yourdomain.com）
  -h, --help         显示本帮助

示例:
  node scripts/new-service.mjs blog-api --port 3760 --domain blog-api.example.com`)
}

function parseArgs(argv) {
  let name = ''
  let port = ''
  let domain = ''
  let help = false

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      help = true
    } else if (arg === '--port' && i + 1 < argv.length) {
      port = argv[++i]
    } else if (arg.startsWith('--port=')) {
      port = arg.slice('--port='.length)
    } else if (arg === '--domain' && i + 1 < argv.length) {
      domain = argv[++i]
    } else if (arg.startsWith('--domain=')) {
      domain = arg.slice('--domain='.length)
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`)
    } else if (!name) {
      name = arg
    } else {
      throw new Error(`多余的参数: ${arg}`)
    }
  }

  return { name, port, domain, help }
}

function collectUsedPorts() {
  const used = new Map()
  if (!fs.existsSync(SERVICES_DIR)) return used

  for (const entry of fs.readdirSync(SERVICES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const ecoPath = path.join(SERVICES_DIR, entry.name, 'ecosystem.config.cjs')
    if (!fs.existsSync(ecoPath)) continue

    let cfg
    try {
      cfg = require(ecoPath)
    } catch (err) {
      console.warn(`警告: 读取 ${path.relative(REPO_ROOT, ecoPath)} 失败，已跳过端口检查: ${err.message}`)
      continue
    }

    for (const app of cfg.apps || []) {
      const env = app?.env || {}
      for (const [k, v] of Object.entries(env)) {
        if (/(^|_)PORT$/i.test(k)) {
          const p = Number(v)
          if (Number.isInteger(p) && p > 0) {
            used.set(p, `${entry.name}/${app.name || 'unnamed'} (${k})`)
          }
        }
      }
    }
  }

  return used
}

function renderTemplate(filePath, replacements) {
  let content = fs.readFileSync(filePath, 'utf8')
  for (const [key, value] of Object.entries(replacements)) {
    content = content.replaceAll(key, String(value))
  }
  return content
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  if (!opts.name || !opts.port) {
    printHelp()
    process.exitCode = 1
    return
  }

  if (!/^[a-z0-9][a-z0-9_-]*$/.test(opts.name)) {
    throw new Error(`服务名不合法: "${opts.name}"（仅允许小写字母、数字、- 和 _，且需以字母或数字开头）`)
  }

  const port = Number(opts.port)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`端口号不合法: "${opts.port}"（必须是 1024-65535 之间的整数）`)
  }

  const domain = (opts.domain || `${opts.name}.yourdomain.com`).trim()
  const targetDir = path.join(SERVICES_DIR, opts.name)
  const targetCaddy = path.join(CADDY_SITES_DIR, `${opts.name}.caddy.example`)
  const targetNginx = path.join(NGINX_SITES_DIR, `${opts.name}.conf.example`)

  if (fs.existsSync(targetDir)) {
    throw new Error(`服务目录已存在: services/${opts.name}`)
  }
  if (fs.existsSync(targetCaddy)) {
    throw new Error(`Caddy 模板已存在: caddy/sites/${opts.name}.caddy.example`)
  }
  if (fs.existsSync(targetNginx)) {
    throw new Error(`Nginx 模板已存在: nginx/sites/${opts.name}.conf.example`)
  }

  const usedPorts = collectUsedPorts()
  if (usedPorts.has(port)) {
    throw new Error(`端口 ${port} 已被占用: ${usedPorts.get(port)}`)
  }

  const replacements = {
    __SERVICE_NAME__: opts.name,
    __PORT__: port,
    __DOMAIN__: domain,
  }

  fs.mkdirSync(targetDir, { recursive: true })
  fs.mkdirSync(CADDY_SITES_DIR, { recursive: true })
  fs.mkdirSync(NGINX_SITES_DIR, { recursive: true })

  fs.writeFileSync(
    path.join(targetDir, 'ecosystem.config.cjs'),
    renderTemplate(path.join(TEMPLATE_DIR, 'ecosystem.config.cjs'), replacements),
    'utf8',
  )
  fs.writeFileSync(
    path.join(targetDir, '.env.example'),
    renderTemplate(path.join(TEMPLATE_DIR, '.env.example'), replacements),
    'utf8',
  )
  fs.writeFileSync(
    targetCaddy,
    renderTemplate(path.join(TEMPLATE_DIR, 'site.caddy.example'), replacements),
    'utf8',
  )
  fs.writeFileSync(
    targetNginx,
    renderTemplate(path.join(TEMPLATE_DIR, 'site.nginx.conf.example'), replacements),
    'utf8',
  )

  console.log(`已为新服务 "${opts.name}" 生成骨架（端口 ${port}，域名 ${domain}）：`)
  console.log(`  - services/${opts.name}/ecosystem.config.cjs`)
  console.log(`  - services/${opts.name}/.env.example`)
  console.log(`  - caddy/sites/${opts.name}.caddy.example`)
  console.log(`  - nginx/sites/${opts.name}.conf.example`)
  console.log('')
  console.log('后续步骤：')
  console.log(`  1. 将服务代码及依赖文件（如 package.json / package-lock.json）放入 services/${opts.name}/`)
  console.log(`  2. 检查并修改 services/${opts.name}/ecosystem.config.cjs 中的 script / interpreter / env`)
  console.log(`  3. 在 README.md 的「服务与端口台账」中登记 ${opts.name} (端口 ${port})`)
  console.log(`  4. 运行 git status 确认未误纳入 .env / 密钥 / node_modules / 运行数据`)
  console.log(`  5. 提交并推送后，在云服务器执行:`)
  console.log(`       ./scripts/deploy.sh ${opts.name}`)
  console.log(`     并复制 caddy/sites/${opts.name}.caddy.example 为 /etc/caddy/sites/${opts.name}.caddy 后重载 Caddy`)
}

try {
  main()
} catch (err) {
  console.error(`错误: ${err.message}`)
  process.exit(1)
}
