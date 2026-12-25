module.exports = {
  apps: [
    {
      name: 'linxi-api',
      script: 'dist/src/index.js',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3753,
        HOST: '127.0.0.1',
        OPS_DESC: 'Linxi 小程序后端 API',
        // 可选：将配置与运行数据外置到仓库外目录，避免 git pull/reset 误删
        // ENV_FILE: '/srv/configs/linxi/.env',
        // DATABASE_URL: 'file:/srv/data/linxi/dev.db',
        // UPLOAD_DIR: '/srv/data/linxi/uploads',
      },
    },
    {
      name: 'linxi-admin',
      script: 'admin/svc-ui.mjs',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        ADMIN_PORT: 3754,
        ADMIN_HOST: '127.0.0.1',
        LINXI_API_URL: 'http://127.0.0.1:3753',
        NO_OPEN: '1',
        OPS_DESC: 'Linxi 后台管理与试卷导入',
        // 可选：将导入历史记录外置到仓库外目录
        // ADMIN_DATA_DIR: '/srv/data/linxi/admin',
      },
    },
  ],
}
