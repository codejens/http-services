module.exports = {
  apps: [
    {
      name: 'softbook-api',
      script: 'server/index.mjs',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        SERVER_PORT: 3752,
        OPS_DESC: 'SoftBook 小程序后端 API',
        // 可选：将配置与运行数据外置到仓库外目录，避免 git pull/reset 误删
        // SERVER_CONFIG_FILE: '/srv/configs/softbook/server.config.local.json',
        // SERVER_DATA_DIR: '/srv/data/softbook/server',
        // SERVER_UPLOAD_DIR: '/srv/data/softbook/uploads',
      },
    },
    {
      name: 'softbook-admin',
      script: 'admin/server.mjs',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        ADMIN_PORT: 3751,
        OPS_DESC: 'SoftBook 题库管理后台',
        // 可选：将配置与运行数据外置到仓库外目录
        // ADMIN_CONFIG_FILE: '/srv/configs/softbook/admin.config.local.json',
        // LLM_CONFIG_FILE: '/srv/configs/softbook/llm.local.json',
        // ADMIN_DATA_DIR: '/srv/data/softbook/admin',
      },
    },
  ],
}
