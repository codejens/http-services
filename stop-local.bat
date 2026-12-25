@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================
echo   本地测试服务 - 停止
echo ========================================
node scripts/local-dev.mjs stop
echo.
pause
