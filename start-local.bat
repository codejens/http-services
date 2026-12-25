@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================
echo   本地测试服务 - 启动 / 自动重启
echo ========================================
node scripts/local-dev.mjs start
echo.
pause
