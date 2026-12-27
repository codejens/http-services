# HTTP Services Deploy Repository

用于集中部署多个 HTTP 服务（Node.js / Express + PM2 + Caddy / Nginx）的统一私有仓库。

## 服务与端口台账

| 服务目录 | PM2 进程名 | 监听端口 | 域名示例 | 说明 |
| --- | --- | --- | --- | --- |
| `services/ops-panel` | `ops-panel` | `3750` | `ops.yourdomain.com` | 多服务 Web 管理面板（PM2 / Caddy / Nginx） |
| `services/softbook` | `softbook-api` | `3752` | `api.yourdomain.com` | SoftBook 小程序后端 API |
| `services/softbook` | `softbook-admin` | `3751` | `admin.yourdomain.com` | SoftBook 题库管理后台 |
| `services/linxi` | `linxi-api` | `3753` | `linxi-api.ccgame.de5.net` | Linxi 小程序后端 API |
| `services/linxi` | `linxi-admin` | `3754` | `linxi-admin.ccgame.de5.net` | Linxi 后台管理与试卷导入 |
| `services/r2-manager` | `r2-manager` | `3755` | `r2.ccgame.de5.net` | Cloudflare R2 资源管理站点（浏览 / 上传 / 删除） |
| `services/res-config` | `res-config` | `3756` | `res.ccgame.de5.net` | 多项目热更资源配置后台（MD5 Manifest / 秒级回滚） |

> 后续新增或下线服务时，请同步更新上表，避免端口冲突。

## 目录结构

```text
.
├── caddy/
│   ├── Caddyfile.example               # 统一 Caddy 入口模板（import ./sites/*.caddy）
│   └── sites/
│       ├── ops-panel.caddy.example     # 运维面板 Caddy 反代模板
│       └── softbook.caddy.example      # 单个服务的域名与反代模板
├── nginx/
│   └── sites/
│       ├── ops-panel.conf.example      # 运维面板 Nginx 反代模板
│       └── softbook.conf.example       # SoftBook Nginx 反代模板
├── docs/
│   └── ADD_SERVICE.md                  # 新增、更新、回滚与下线服务完整流程
├── scripts/
│   ├── deploy.sh                       # 按服务拉取、按需装依赖并重载 PM2
│   ├── local-dev.mjs                   # 本地测试服务启动 / 自动重启 / 停止脚本
│   ├── new-service.mjs                 # 新服务骨架生成与端口冲突检测工具
│   └── sync-service.mjs                # 从各业务项目编译并同步产物到本仓库
├── sync-sources.json                   # 服务名与本地源码项目映射注册表
├── templates/
│   └── service-template/               # 新服务 PM2 / Caddy / Nginx / .env 模板
├── ecosystem.config.cjs                # 自动扫描并汇总 services/*/ecosystem.config.cjs
├── start-local.bat                     # Windows 双击启动 / 自动重启全部本地测试服务
├── stop-local.bat                      # Windows 双击停止全部本地测试服务
├── .gitattributes                      # 强制 *.sh 使用 LF 换行符
├── .gitignore                          # 忽略依赖、密钥、本地配置与运行数据
└── services/
    ├── ops-panel/                      # 多服务 Web 管理面板 (3750)
    └── softbook/                       # SoftBook 小程序后端 (3752) + 管理后台 (3751)
        ├── ecosystem.config.cjs
        ├── package.json
        ├── package-lock.json
        ├── server/
        ├── admin/
        └── scripts/
```

## 云服务器首次部署

```bash
# 1. 拉取仓库（建议设为私有仓库 + 只读 Deploy Key）
git clone <你的私有仓库地址> /srv/apps
cd /srv/apps
chmod +x scripts/deploy.sh

# 2. 准备仓库外配置与数据目录（避免 git pull / reset 误删）
mkdir -p /srv/configs/softbook /srv/data/softbook/{server,uploads,admin}
cp services/softbook/server/config.example.json /srv/configs/softbook/server.config.local.json
cp services/softbook/admin/config.example.json /srv/configs/softbook/admin.config.local.json
# 按需编辑上述配置文件，并在 services/softbook/ecosystem.config.cjs 中取消注释外置环境变量

# 3. 安装依赖并启动服务
./scripts/deploy.sh softbook
pm2 startup   # 按终端提示执行一次以开启开机自启

# 4. 配置反向代理（Caddy 与 Nginx 二选一即可）
# 4a. Caddy（推荐，自动申请 HTTPS 证书）
sudo mkdir -p /etc/caddy/sites
sudo cp caddy/Caddyfile.example /etc/caddy/Caddyfile
sudo cp caddy/sites/softbook.caddy.example /etc/caddy/sites/softbook.caddy
# 修改 /etc/caddy/sites/softbook.caddy 中的域名后：
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy

# 4b. Nginx（若服务器已使用 Nginx）
# sudo cp nginx/sites/softbook.conf.example /etc/nginx/conf.d/softbook.conf
# 修改域名并配置 HTTPS（如 certbot --nginx）后：
# sudo nginx -t && sudo systemctl reload nginx
```

> 若不外置配置/数据目录，仍可直接将配置放到 `services/softbook/server/config.local.json` 和 `services/softbook/admin/config.local.json`（均已被 `.gitignore` 忽略），服务会自动回退到默认目录。

## 本地一键测试（Windows）

无需手动输入命令，直接在仓库根目录双击即可：
- **启动 / 自动重启**：双击 `start-local.bat`（自动检测并安装缺失依赖；若服务已在运行，会自动结束旧进程并重新启动；日志输出到 `.local-dev/logs/`）。
- **停止全部服务**：双击 `stop-local.bat`。

| 服务 | 本地访问地址 | 说明 |
| --- | --- | --- |
| `ops-panel` | `http://127.0.0.1:3750` | 默认账号密码 `admin` / `change-me` |
| `softbook-admin` | `http://127.0.0.1:3751` | 题库管理后台 |
| `softbook-api` | `http://127.0.0.1:3752/api/health` | 默认已注入 `DEV_MODE=true` |
| `r2-manager` | `http://127.0.0.1:3755` | 默认账号密码 `admin` / `change-me` |

## 日常更新部署

### 本地编译同步并推送

各业务项目仍在各自独立目录开发，完成后在本仓库执行统一同步脚本（映射关系见 `sync-sources.json`）：

```bash
node scripts/sync-service.mjs --list               # 查看已注册的服务同步源
node scripts/sync-service.mjs softbook --dry-run   # 预览同步内容
node scripts/sync-service.mjs softbook             # 执行同步并查看 git diff
node scripts/sync-service.mjs softbook --push      # 同步、提交并推送到远端
```

### 云服务器拉取并重启

```bash
cd /srv/apps

./scripts/deploy.sh --list       # 查看所有可部署服务
./scripts/deploy.sh --changed    # 拉取更新，仅重载本次 commit 涉及的服务
./scripts/deploy.sh softbook     # 拉取更新，只部署 softbook
./scripts/deploy.sh --all        # 拉取更新，部署所有服务
```

脚本仅在目标服务缺少 `node_modules` 或其 `package.json` / `package-lock.json` 发生变化时才执行 `npm ci --omit=dev`，并使用 `pm2 startOrReload` 只重载受影响的服务进程。

## Web 管理面板（`services/ops-panel`）

内置轻量级 Web 管理面板（默认端口 `3750`，仅监听 `127.0.0.1`），**同时兼容 Caddy 与 Nginx**：
- 实时查看 PM2 进程状态、内存/CPU、运行时长与日志
- 支持添加自定义服务、修改端口/域名/环境变量（写入外置运行时目录，不改动 Git 跟踪文件，避免 `git pull` 冲突）
- 支持网页一键「拉取更新并重启」及反代配置预览、校验、自动回滚与重载

### 启用面板

```bash
cd /srv/apps
mkdir -p /srv/configs/ops-panel
cp services/ops-panel/config.example.json /srv/configs/ops-panel/config.local.json
# 务必修改 password 为强密码，并按服务器实际情况设置 proxyType: "caddy" 或 "nginx"
# 在 services/ops-panel/ecosystem.config.cjs 中取消注释 OPS_CONFIG_FILE / OPS_DATA_DIR
./scripts/deploy.sh ops-panel
```

然后按你使用的反向代理配置域名访问（务必开启 HTTPS）：
- **Caddy**：复制 `caddy/sites/ops-panel.caddy.example` → `/etc/caddy/sites/ops-panel.caddy` 并重载 Caddy
- **Nginx**：复制 `nginx/sites/ops-panel.conf.example` → `/etc/nginx/conf.d/ops-panel.conf` 并配置 HTTPS 后重载 Nginx

> 若面板以非 `root` 用户运行且希望在网页里一键重载 Caddy/Nginx，可在面板设置中勾选 `useSudo`，并配置最小化 `sudoers`（仅放行校验与重载命令）：
> ```text
> deploy ALL=(root) NOPASSWD: /usr/bin/caddy validate *, /usr/sbin/nginx -t, /usr/bin/systemctl reload caddy, /usr/bin/systemctl reload nginx
> ```

## 如何新增一个 HTTP 服务

完整闭环流程（含 Node.js / Python / Go 配置、首次上线、回滚、下线与 Checklist）请见 **[docs/ADD_SERVICE.md](docs/ADD_SERVICE.md)**。

快速开始：

```bash
# 1. 自动校验端口冲突并生成 PM2 / .env.example / Caddy 骨架
node scripts/new-service.mjs <service-name> --port <port> --domain <domain>

# 2. 将服务代码放入 services/<service-name>/，检查并更新上方「服务与端口台账」
# 3. 推送到私有仓库后，在云服务器执行：
./scripts/deploy.sh <service-name>
# 4. 复制 caddy/sites/<service-name>.caddy.example 到 /etc/caddy/sites/<service-name>.caddy 并重载 Caddy
```
