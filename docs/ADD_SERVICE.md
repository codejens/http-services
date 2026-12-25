# 新增与运维 HTTP 服务标准流程

本仓库用于集中管理单台云服务器上的多个 HTTP 服务。后续每接入一个新服务，按以下闭环流程操作即可。

---

## 1. 接入前准备

### 1.1 命名规范
- 服务目录名（`services/<name>`）、PM2 进程名、Caddy 站点文件名保持一致，统一使用 **小写字母、数字、`-`、`_`**（如 `blog-api`、`tools_web`）。
- 一个项目包含多个独立 HTTP 进程时，可放在同一服务目录的 `ecosystem.config.cjs` 的 `apps` 数组中（参考 `services/softbook/ecosystem.config.cjs`），分别指定不同端口。

### 1.2 端口分配约定
- 所有服务仅监听本机 `127.0.0.1` 或内网端口，**不要直接向公网放行服务端口**，统一由 Caddy 监听 `80/443` 反向代理。
- 新增服务前先查看 [README.md](../README.md) 中的「服务与端口台账」；`scripts/new-service.mjs` 也会自动扫描现有 `services/*/ecosystem.config.cjs` 检查端口冲突。

### 1.3 禁止提交到 Git 的内容
- 密钥与本地配置：`.env`、`config.local.json`、`llm.local.json`、`*.pem`、`*.key`
- 依赖与构建缓存：`node_modules/`、Python `.venv/`、`__pycache__/`
- 运行期数据：数据库文件、用户上传目录（如 `uploads/`）、日志、大体积静态资源（建议走对象存储/CDN）

---

## 2. 本地接入步骤

### 2.1 生成服务骨架（推荐）

在仓库根目录执行：

```bash
node scripts/new-service.mjs <service-name> --port <port> --domain <domain>
# 示例：
node scripts/new-service.mjs blog-api --port 3760 --domain blog-api.example.com
```

脚手架会自动校验命名与端口冲突，并基于 `templates/service-template/` 生成：
- `services/<service-name>/ecosystem.config.cjs`
- `services/<service-name>/.env.example`
- `caddy/sites/<service-name>.caddy.example`

> 如需手动创建，可复制 `templates/service-template/` 下对应文件并替换 `__SERVICE_NAME__`、`__PORT__`、`__DOMAIN__` 占位符。

### 2.2 放入服务代码与启动配置

将构建/运行所需文件放入 `services/<service-name>/`，按语言调整 `ecosystem.config.cjs`：

| 技术栈 | `script` / `interpreter` 示例 | 依赖处理 |
| --- | --- | --- |
| **Node.js** | `script: 'server/index.mjs'`（默认 Node 解释器） | 保留 `package.json` 与 `package-lock.json`，`deploy.sh` 会自动按需执行 `npm ci --omit=dev` |
| **Python** | `script: 'app.py'`, `interpreter: '/srv/apps/services/<name>/.venv/bin/python'` | 首次在服务器手动创建 venv 并 `pip install -r requirements.txt` |
| **Go / Rust 等二进制** | `script: './app'`, `interpreter: 'none'` | 若体积较大，建议走 Release 下载或 rsync，不把二进制长期塞进 Git 历史 |

### 2.3 配置外置目录（推荐）

不要依赖仓库目录存放生产密钥与持久数据。建议统一放在仓库外的：
- 配置：`/srv/configs/<service-name>/`（如 `.env`、`config.local.json`）
- 数据：`/srv/data/<service-name>/`（如 `data/`、`uploads/`、SQLite 文件）

在 `services/<service-name>/ecosystem.config.cjs` 的 `env` 中通过环境变量指向这些路径。

### 2.4 本地验证

```bash
# 确认根目录 PM2 汇总已自动识别新服务且路径/端口正确
node -e "console.log(JSON.stringify(require('./ecosystem.config.cjs'), null, 2))"

# 确认没有把密钥、node_modules 或数据文件纳入暂存区
git status
```

并在 [README.md](../README.md) 的「服务与端口台账」中登记该服务。

---

## 3. 首次上线云服务器

```bash
# 1. 本地提交并推送到私有仓库后，登录云服务器
cd /srv/apps

# 2. 准备外置配置与数据目录
mkdir -p /srv/configs/<service-name> /srv/data/<service-name>
cp services/<service-name>/.env.example /srv/configs/<service-name>/.env
# 编辑 /srv/configs/<service-name>/.env（填入真实密钥）

# 3. 拉取代码、按需装依赖并启动 PM2 进程
./scripts/deploy.sh <service-name>

# 4. 配置域名反代（确认 DNS A 记录已指向服务器 IP）
sudo cp caddy/sites/<service-name>.caddy.example /etc/caddy/sites/<service-name>.caddy
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy

# 5. 健康检查
curl -I http://127.0.0.1:<port>/
curl -I https://<domain>/
```

---

## 4. 日常更新与快速回滚

### 4.1 日常更新
本地把新版部署文件更新到 `services/<service-name>/`，提交并推送后，在云服务器执行：

```bash
cd /srv/apps
./scripts/deploy.sh --changed         # 自动识别本次 commit 涉及的服务并只重载它们
# 或者显式指定服务：
./scripts/deploy.sh <service-name>
```

> 仅当 `node_modules` 缺失或 `package.json` / `package-lock.json` 发生变动时，`deploy.sh` 才会重新执行 `npm ci --omit=dev`。

### 4.2 快速回滚

```bash
# 方式一（推荐）：在本地仓库 revert 出问题的提交并推送，再在服务器执行：
./scripts/deploy.sh <service-name>

# 方式二（紧急临时查看/回退）：
git log -n 5 --oneline
# 确认目标 commit 后按需回退并重载对应服务，事后再同步到 Git 远端
```

---

## 5. 服务停用与下线流程

1. 停止并移除 PM2 进程：
   ```bash
   pm2 delete <pm2-app-name>
   pm2 save
   ```
2. 移除 Caddy 站点配置并重载：
   ```bash
   sudo rm /etc/caddy/sites/<service-name>.caddy
   sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
   ```
3. 如需归档，先备份 `/srv/data/<service-name>/` 与 `/srv/configs/<service-name>/`。
4. 在 Git 仓库中删除 `services/<service-name>/`、`caddy/sites/<service-name>.caddy.example`，并从 [README.md](../README.md) 的台账中移除。

---

## 6. 上线前 Checklist

- [ ] 服务名符合小写规范，端口已通过脚本校验且已在 `README.md` 台账登记
- [ ] `services/<name>/ecosystem.config.cjs` 的 `cwd`、`script`、`interpreter`、`PORT` 正确
- [ ] 密钥、`.env`、`config.local.json`、`node_modules`、数据目录均未进入 Git
- [ ] 云服务器已创建 `/srv/configs/<name>` 和 `/srv/data/<name>`（如启用外置目录）
- [ ] DNS 解析已生效，`caddy validate` 通过且 `systemctl reload caddy` 成功
- [ ] `pm2 status` 显示 `online`，本地 `127.0.0.1:<port>` 与公网 `https://<domain>` 均可访问
- [ ] `pm2 save` 已执行，确保服务器重启后自动拉起
