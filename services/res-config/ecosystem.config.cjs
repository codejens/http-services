module.exports = {
  apps: [
    {
      name: 'res-config',
      script: 'dist/index.js',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
        PORT: 3756,
        HOST: '127.0.0.1',
        OPS_DESC: '多项目热更资源配置后台',
        // 推荐：将配置与运行数据外置到仓库外目录，避免 git pull/reset 冲突或误删
        // ENV_FILE: '/srv/configs/res-config/.env',
        // DATA_FILE: '/srv/data/res-config/db.json',
      },
    },
  ],
}
