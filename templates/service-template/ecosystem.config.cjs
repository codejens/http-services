module.exports = {
  apps: [
    {
      name: '__SERVICE_NAME__',
      script: 'index.mjs', // 按实际入口修改（如 server.js、dist/main.js、app.py、./app）
      // Python / Go / 二进制服务可取消注释并调整 interpreter：
      // interpreter: 'python3', // 或 '/srv/apps/services/__SERVICE_NAME__/.venv/bin/python'
      // interpreter: 'none',    // Go / Rust 编译产物等可执行二进制
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: __PORT__,
        // 可选：在 ops-panel 面板中自动显示的域名与服务说明
        // OPS_DOMAIN: '__SERVICE_NAME__.yourdomain.com',
        // OPS_DESC: '服务用途说明',
        // 推荐：将密钥与运行数据外置到仓库外目录，避免 git pull/reset 误删
        // CONFIG_FILE: '/srv/configs/__SERVICE_NAME__/config.local.json',
        // DATA_DIR: '/srv/data/__SERVICE_NAME__/data',
      },
    },
  ],
}
