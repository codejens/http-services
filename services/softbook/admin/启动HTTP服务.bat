@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================
echo 启动题库管理后台
echo 当前目录: %CD%
echo ========================================
echo.

:: 检查 Node.js 是否安装
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 错误: 未找到 Node.js，请先安装 Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

:: 检查依赖（express 等）
if not exist "..\node_modules\express" (
    echo 正在安装依赖...
    cd /d "%~dp0.."
    call npm install
    cd /d "%~dp0"
)

echo 正在启动后台服务...
echo 端口: 3751
echo 访问地址: http://localhost:3751
echo 登录页:   http://localhost:3751/login.html
echo.
echo 默认账号见 config.local.json 或 config.example.json
echo 本地配置一般为: admin / admin123
echo.
echo 按 Ctrl+C 停止服务器
echo ========================================
echo.

node server.mjs
