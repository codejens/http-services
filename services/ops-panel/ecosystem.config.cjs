module.exports = {
  apps: [
    {
      name: 'ops-panel',
      script: 'server.mjs',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production',
        OPS_PORT: 3750,
        OPS_HOST: '127.0.0.1',
        OPS_DESC: '多服务运维管理面板',
        // 推荐：将面板配置与运行时注册表外置到仓库外目录，避免 git pull/reset 冲突
        // OPS_CONFIG_FILE: '/srv/configs/ops-panel/config.local.json',
        // OPS_DATA_DIR: '/srv/configs/ops-panel',
      },
    },
  ],
}
