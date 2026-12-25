import { execFile } from 'child_process'
import fs from 'fs'
import path from 'path'

function runCmd(cmd, args, { useSudo = false, timeout = 20000 } = {}) {
  const bin = useSudo ? 'sudo' : cmd
  const finalArgs = useSudo ? ['-n', cmd, ...args] : args
  return new Promise((resolve, reject) => {
    execFile(bin, finalArgs, { timeout, maxBuffer: 2 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || stdout || err.message || '').trim()
        return reject(new Error(msg || `${bin} ${finalArgs.join(' ')} 执行失败`))
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') })
    })
  })
}

export function renderCaddyConfig(service) {
  const domainApps = (service.apps || []).filter((a) => a.domain && a.port)
  if (!domainApps.length) {
    return `# 服务 ${service.name} 暂无配置域名与端口的进程\n`
  }
  const blocks = domainApps.map(
    (app) => `# ${service.name}/${app.name} (port ${app.port})
${app.domain} {
    encode gzip
    reverse_proxy 127.0.0.1:${app.port}
}`,
  )
  return `${blocks.join('\n\n')}\n`
}

export function renderNginxConfig(service) {
  const domainApps = (service.apps || []).filter((a) => a.domain && a.port)
  if (!domainApps.length) {
    return `# 服务 ${service.name} 暂无配置域名与端口的进程\n`
  }
  const blocks = domainApps.map(
    (app) => `# ${service.name}/${app.name} (port ${app.port})
server {
    listen 80;
    server_name ${app.domain};

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:${app.port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}`,
  )
  return `${blocks.join('\n\n')}\n`
}

export function previewProxyConfigs(service) {
  return {
    caddy: renderCaddyConfig(service),
    nginx: renderNginxConfig(service),
  }
}

export async function testAndReloadProxy(settings) {
  const type = settings.proxyType
  const useSudo = Boolean(settings.useSudo)

  if (type === 'none') {
    return { ok: true, output: '当前为仅预览模式（none），跳过反代重载。' }
  }

  if (type === 'caddy') {
    const validate = await runCmd('caddy', ['validate', '--config', settings.caddyConfigFile], { useSudo })
    const reload = await runCmd('systemctl', ['reload', 'caddy'], { useSudo })
    return {
      ok: true,
      output: [validate.stdout, validate.stderr, reload.stdout, reload.stderr].filter(Boolean).join('\n').trim() || 'Caddy 校验并重载成功',
    }
  }

  if (type === 'nginx') {
    const test = await runCmd('nginx', ['-t'], { useSudo })
    const reload = await runCmd('systemctl', ['reload', 'nginx'], { useSudo })
    return {
      ok: true,
      output: [test.stdout, test.stderr, reload.stdout, reload.stderr].filter(Boolean).join('\n').trim() || 'Nginx 校验并重载成功',
    }
  }

  throw new Error(`不支持的反代类型: ${type}`)
}

export async function applyProxyConfig(service, settings) {
  const type = settings.proxyType
  if (type === 'none') {
    return {
      ok: true,
      written: false,
      msg: '当前反代模式为「仅预览（none）」，未写入磁盘文件',
      preview: previewProxyConfigs(service),
    }
  }

  const isCaddy = type === 'caddy'
  const dir = isCaddy ? settings.caddySitesDir : settings.nginxSitesDir
  const fileName = `${service.name}.${isCaddy ? 'caddy' : 'conf'}`
  const targetFile = path.join(dir, fileName)
  const content = isCaddy ? renderCaddyConfig(service) : renderNginxConfig(service)

  const domainApps = (service.apps || []).filter((a) => a.domain && a.port)
  if (!domainApps.length) {
    throw new Error(`服务 "${service.name}" 没有同时配置域名和端口的进程，无法生成反代配置`)
  }

  const existed = fs.existsSync(targetFile)
  const backup = existed ? fs.readFileSync(targetFile, 'utf8') : null

  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(targetFile, content, 'utf8')

  try {
    const result = await testAndReloadProxy(settings)
    return {
      ok: true,
      written: true,
      targetFile,
      proxyType: type,
      output: result.output,
    }
  } catch (err) {
    // 校验或重载失败时自动回滚原文件
    try {
      if (existed && backup !== null) {
        fs.writeFileSync(targetFile, backup, 'utf8')
      } else if (fs.existsSync(targetFile)) {
        fs.unlinkSync(targetFile)
      }
    } catch {
      // ignore rollback error
    }
    throw new Error(`已自动回滚 ${targetFile}：${err.message}`)
  }
}
