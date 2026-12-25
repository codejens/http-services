#!/usr/bin/env node
import fs from 'fs'
import path from 'path'
import { execSync, execFileSync } from 'child_process'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const SERVICES_DIR = path.join(REPO_ROOT, 'services')
const CONFIG_PATH = path.join(REPO_ROOT, 'sync-sources.json')
const LOCAL_CONFIG_PATH = path.join(REPO_ROOT, 'sync-sources.local.json')

function printHelp() {
  console.log(`多项目 HTTP 服务编译同步工具

用法:
  node scripts/sync-service.mjs --list
  node scripts/sync-service.mjs <service-name> [选项]

选项:
  --list               列出所有已在 sync-sources.json 注册的服务
  --dry-run            仅预览构建、清理与拷贝操作，不修改文件也不操作 Git
  --no-build           跳过 buildCommand
  --commit             仅暂存并提交 services/<service-name>
  --push               提交 services/<service-name> 并执行 git push（隐含 --commit）
  -m, --message <msg>  自定义提交信息
  -h, --help           显示本帮助

示例:
  node scripts/sync-service.mjs --list
  node scripts/sync-service.mjs softbook --dry-run
  node scripts/sync-service.mjs softbook --push`)
}

function parseArgs(argv) {
  const opts = {
    service: '',
    list: false,
    dryRun: false,
    noBuild: false,
    commit: false,
    push: false,
    message: '',
    help: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      opts.help = true
    } else if (arg === '--list') {
      opts.list = true
    } else if (arg === '--dry-run') {
      opts.dryRun = true
    } else if (arg === '--no-build') {
      opts.noBuild = true
    } else if (arg === '--commit') {
      opts.commit = true
    } else if (arg === '--push') {
      opts.push = true
      opts.commit = true
    } else if ((arg === '-m' || arg === '--message') && i + 1 < argv.length) {
      opts.message = argv[++i]
    } else if (arg.startsWith('--message=')) {
      opts.message = arg.slice('--message='.length)
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`)
    } else if (!opts.service) {
      opts.service = arg
    } else {
      throw new Error(`多余的参数: ${arg}`)
    }
  }

  return opts
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`未找到配置文件: ${CONFIG_PATH}`)
  }

  const base = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
  const merged = { ...(base.services || {}) }

  if (fs.existsSync(LOCAL_CONFIG_PATH)) {
    const local = JSON.parse(fs.readFileSync(LOCAL_CONFIG_PATH, 'utf8'))
    Object.assign(merged, local.services || {})
  }

  return merged
}

function normalizePosix(relPath) {
  return relPath.replaceAll('\\', '/').replace(/^\.\/+/, '').replace(/\/+$/, '')
}

function isForbiddenSecretName(baseName) {
  if (baseName === '.env') return true
  if (baseName.startsWith('.env.') && baseName !== '.env.example') return true
  if (baseName.endsWith('.local.json')) return true
  if (baseName.endsWith('.pem') || baseName.endsWith('.key')) return true
  return false
}

function matchesDefaultIgnore(baseName) {
  if (baseName === 'node_modules' || baseName === '.git') return true
  if (baseName === '.venv' || baseName === '__pycache__') return true
  if (baseName === 'uploads' || baseName === 'data') return true
  if (baseName.startsWith('tmpclaude-')) return true
  if (baseName.endsWith('.log')) return true
  if (isForbiddenSecretName(baseName)) return true
  return false
}

function matchesExclude(relPosix, baseName, excludeList) {
  for (const raw of excludeList || []) {
    const pattern = normalizePosix(String(raw))
    if (!pattern) continue
    if (pattern.endsWith('*')) {
      const prefix = pattern.slice(0, -1)
      if (relPosix.startsWith(prefix) || baseName.startsWith(prefix)) return true
    } else if (pattern.startsWith('*.')) {
      const suffix = pattern.slice(1)
      if (baseName.endsWith(suffix)) return true
    } else if (relPosix === pattern || relPosix.startsWith(`${pattern}/`) || baseName === pattern) {
      return true
    }
  }
  return false
}

function shouldProtectTarget(baseName, relFromServiceRoot, explicitEcosystem) {
  if (baseName === 'node_modules') return true
  if (baseName === 'data' || baseName === 'uploads') return true
  if (baseName === '.env' || (baseName.startsWith('.env.') && baseName !== '.env.example')) return true
  if (baseName.endsWith('.local.json')) return true
  if (relFromServiceRoot === 'ecosystem.config.cjs' && !explicitEcosystem) return true
  return false
}

function normalizeIncludeEntry(entry) {
  if (typeof entry === 'string') {
    const norm = normalizePosix(entry)
    return { from: norm, to: norm }
  }
  if (entry && typeof entry === 'object' && entry.from) {
    const from = normalizePosix(String(entry.from))
    const to = normalizePosix(String(entry.to || entry.from))
    return { from, to }
  }
  throw new Error(`无效的 include 配置项: ${JSON.stringify(entry)}`)
}

function cleanDirectoryContents(targetDir, serviceRoot, explicitEcosystem, dryRun, stats) {
  if (!fs.existsSync(targetDir)) return
  for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
    const fullPath = path.join(targetDir, entry.name)
    const relFromServiceRoot = normalizePosix(path.relative(serviceRoot, fullPath))
    if (shouldProtectTarget(entry.name, relFromServiceRoot, explicitEcosystem)) {
      stats.protected += 1
      continue
    }
    if (dryRun) {
      console.log(`  [dry-run][clean] ${relFromServiceRoot}`)
    } else {
      fs.rmSync(fullPath, { recursive: true, force: true })
    }
    stats.cleaned += 1
  }
}

function copyDirectoryRecursive(srcDir, destDir, srcRelBase, destRelBase, excludeList, dryRun, stats) {
  if (!dryRun) {
    fs.mkdirSync(destDir, { recursive: true })
  }

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcRel = srcRelBase ? `${srcRelBase}/${entry.name}` : entry.name
    const destRel = destRelBase ? `${destRelBase}/${entry.name}` : entry.name

    if (matchesDefaultIgnore(entry.name) || matchesExclude(srcRel, entry.name, excludeList)) {
      stats.skipped += 1
      continue
    }

    const srcPath = path.join(srcDir, entry.name)
    const destPath = path.join(destDir, entry.name)

    if (entry.isDirectory()) {
      copyDirectoryRecursive(srcPath, destPath, srcRel, destRel, excludeList, dryRun, stats)
    } else if (entry.isFile()) {
      if (dryRun) {
        console.log(`  [dry-run][copy] ${srcRel} -> ${destRel}`)
      } else {
        fs.mkdirSync(path.dirname(destPath), { recursive: true })
        fs.copyFileSync(srcPath, destPath)
      }
      stats.copied += 1
    }
  }
}

function getSourceGitInfo(sourceDir) {
  try {
    const topLevel = execFileSync('git', ['-C', sourceDir, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const hash = execFileSync('git', ['-C', sourceDir, 'rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const subject = execFileSync('git', ['-C', sourceDir, 'log', '-1', '--pretty=%s'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const repoName = path.basename(topLevel)
    return { repoName, hash, subject }
  } catch {
    return null
  }
}

function runGit(args, options = {}) {
  return execFileSync('git', ['-C', REPO_ROOT, ...args], {
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  })
}

function listServices(services) {
  const names = Object.keys(services).sort((a, b) => a.localeCompare(b))
  if (names.length === 0) {
    console.log('未在 sync-sources.json 中注册任何服务。')
    return
  }

  console.log('已注册的 HTTP 服务同步源:\n')
  for (const name of names) {
    const cfg = services[name]
    const resolvedSource = path.resolve(REPO_ROOT, cfg.sourceDir || '')
    const sourceExists = fs.existsSync(resolvedSource)
    const targetExists = fs.existsSync(path.join(SERVICES_DIR, name))
    console.log(`- ${name}${cfg.description ? `  (${cfg.description})` : ''}`)
    console.log(`  目标目录: services/${name} ${targetExists ? '[已存在]' : '[未创建]'}`)
    console.log(`  源码目录: ${resolvedSource} ${sourceExists ? '[已存在]' : '[不存在]'}`)
    console.log(`  构建命令: ${cfg.buildCommand ? cfg.buildCommand : '(无)'}`)
    console.log('')
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  const services = loadConfig()

  if (opts.list) {
    listServices(services)
    return
  }

  if (!opts.service) {
    printHelp()
    process.exitCode = 1
    return
  }

  const cfg = services[opts.service]
  if (!cfg) {
    const available = Object.keys(services).sort().join(', ') || '(无)'
    throw new Error(`未在 sync-sources.json 中找到服务 "${opts.service}"。已注册: ${available}`)
  }

  const serviceRel = `services/${opts.service}`
  const serviceRoot = path.join(SERVICES_DIR, opts.service)
  if (!fs.existsSync(serviceRoot)) {
    throw new Error(
      `目标目录不存在: ${serviceRel}\n` +
        `请先运行: node scripts/new-service.mjs ${opts.service} --port <port> --domain <domain>`
    )
  }

  if (!cfg.sourceDir) {
    throw new Error(`服务 "${opts.service}" 缺少 sourceDir 配置`)
  }
  const sourceDir = path.resolve(REPO_ROOT, cfg.sourceDir)
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`源码目录不存在: ${sourceDir}`)
  }

  const includes = (cfg.include || []).map(normalizeIncludeEntry)
  if (includes.length === 0) {
    throw new Error(`服务 "${opts.service}" 的 include 列表为空`)
  }

  // 在修改任何文件前校验所有源路径是否存在
  const missingSources = []
  for (const item of includes) {
    const srcPath = path.join(sourceDir, item.from)
    if (!fs.existsSync(srcPath)) {
      missingSources.push(item.from)
    }
  }
  if (missingSources.length > 0 && (!cfg.buildCommand || opts.noBuild)) {
    throw new Error(`源码目录中缺少以下路径:\n  - ${missingSources.join('\n  - ')}`)
  }

  const buildCommand = (cfg.buildCommand || '').trim()
  const buildCwd = cfg.buildCwd ? path.resolve(sourceDir, cfg.buildCwd) : sourceDir

  if (buildCommand && !opts.noBuild) {
    console.log(`[1/4] 执行构建命令 (cwd: ${buildCwd}):`)
    console.log(`      ${buildCommand}`)
    if (opts.dryRun) {
      console.log('      [dry-run] 跳过实际执行构建')
    } else {
      execSync(buildCommand, { cwd: buildCwd, stdio: 'inherit' })
    }
  } else {
    console.log(`[1/4] 跳过构建${buildCommand && opts.noBuild ? ' (--no-build)' : ' (未配置 buildCommand)'}`)
  }

  // 构建后再次确认所有 include 源路径存在（非 dry-run 时）
  if (!opts.dryRun) {
    const stillMissing = includes
      .filter((item) => !fs.existsSync(path.join(sourceDir, item.from)))
      .map((item) => item.from)
    if (stillMissing.length > 0) {
      throw new Error(`构建后源码目录仍缺少以下路径:\n  - ${stillMissing.join('\n  - ')}`)
    }
  }

  const explicitEcosystem = includes.some((item) => item.to === 'ecosystem.config.cjs')
  const stats = { copied: 0, skipped: 0, cleaned: 0, protected: 0 }

  console.log(`[2/4] 同步文件: ${sourceDir} -> ${serviceRel}`)
  for (const item of includes) {
    const srcPath = path.join(sourceDir, item.from)
    const destPath = path.join(serviceRoot, item.to)

    if (!fs.existsSync(srcPath)) {
      // 仅在 dry-run 且存在 buildCommand 时可能尚未生成
      console.log(`  [dry-run][pending-build] ${item.from} -> ${item.to}`)
      continue
    }

    const stat = fs.statSync(srcPath)
    if (stat.isDirectory()) {
      if (cfg.cleanTargets) {
        cleanDirectoryContents(destPath, serviceRoot, explicitEcosystem, opts.dryRun, stats)
      }
      copyDirectoryRecursive(srcPath, destPath, item.from, item.to, cfg.exclude || [], opts.dryRun, stats)
    } else if (stat.isFile()) {
      const baseName = path.basename(srcPath)
      if (isForbiddenSecretName(baseName)) {
        throw new Error(`拒绝同步敏感文件: ${item.from}`)
      }
      if (opts.dryRun) {
        console.log(`  [dry-run][copy] ${item.from} -> ${item.to}`)
      } else {
        fs.mkdirSync(path.dirname(destPath), { recursive: true })
        fs.copyFileSync(srcPath, destPath)
      }
      stats.copied += 1
    }
  }

  console.log(
    `      统计: 拷贝 ${stats.copied} 个文件，忽略 ${stats.skipped} 项` +
      (cfg.cleanTargets ? `，清理 ${stats.cleaned} 项，保留受保护 ${stats.protected} 项` : '')
  )

  console.log(`[3/4] 检查 Git 变更 (${serviceRel}):`)
  if (opts.dryRun) {
    console.log('      [dry-run] 未修改工作区文件，跳过 Git 状态检查与提交/推送')
    return
  }

  const statusOut = runGit(['status', '-s', '--', serviceRel]).trim()
  if (!statusOut) {
    console.log('      无变更。')
  } else {
    console.log(statusOut)
    const diffStat = runGit(['diff', '--stat', '--', serviceRel]).trim()
    if (diffStat) {
      console.log('\n' + diffStat)
    }
  }

  if (!opts.commit && !opts.push) {
    console.log('\n[4/4] 完成（仅同步本地文件，未提交）。')
    console.log(`      如需提交并推送: node scripts/sync-service.mjs ${opts.service} --push`)
    return
  }

  if (!statusOut) {
    console.log('\n[4/4] 无变更，跳过提交。')
    return
  }

  // 检查变更中是否混入敏感文件
  const forbiddenHits = []
  for (const line of statusOut.split(/\r?\n/)) {
    const rawPath = line.slice(3).trim().replace(/^"(.*)"$/, '$1')
    const filePath = rawPath.includes(' -> ') ? rawPath.split(' -> ').pop() : rawPath
    const baseName = path.basename(filePath)
    if (isForbiddenSecretName(baseName)) {
      forbiddenHits.push(filePath)
    }
  }
  if (forbiddenHits.length > 0) {
    throw new Error(`检测到疑似敏感文件，已中止提交:\n  - ${forbiddenHits.join('\n  - ')}`)
  }

  let commitMsg = opts.message.trim()
  if (!commitMsg) {
    const gitInfo = getSourceGitInfo(sourceDir)
    if (gitInfo) {
      commitMsg = `sync(${opts.service}): from ${gitInfo.repoName} (${gitInfo.hash}) - ${gitInfo.subject}`
    } else {
      commitMsg = `sync(${opts.service}): update build artifacts`
    }
  }

  console.log(`\n[4/4] 提交变更: ${commitMsg}`)
  runGit(['add', '--', serviceRel], { inherit: true })
  runGit(['commit', '-m', commitMsg, '--', serviceRel], { inherit: true })

  if (opts.push) {
    console.log('      正在推送到远端仓库...')
    runGit(['push'], { inherit: true })
    console.log('      推送完成！请在云服务器执行: ./scripts/deploy.sh --changed')
  }
}

try {
  main()
} catch (err) {
  console.error(`\n错误: ${err.message}`)
  process.exit(1)
}
