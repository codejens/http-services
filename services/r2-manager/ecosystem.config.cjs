module.exports = {
  apps: [
    {
      name: 'r2-manager',
      script: 'server.mjs',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        R2_PORT: 3755,
        R2_HOST: '127.0.0.1',
        R2_DESC: 'Cloudflare R2 资源管理站点',
        // 推荐：将配置外置到仓库外目录，避免 git pull/reset 冲突
        // R2_CONFIG_FILE: '/srv/configs/r2-manager/config.local.json',
      },
    },
  ],
}
