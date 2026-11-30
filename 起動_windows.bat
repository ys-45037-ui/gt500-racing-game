@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   GT500 2025 Online Racer - Launcher
echo ==========================================
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 20以上をインストールしてください。
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo [ERROR] Node.js 20以上が必要です。
  node --version
  pause
  exit /b 1
)
start "" http://localhost:8080
echo ブラウザで http://localhost:8080 を開いています。
echo 終了するにはこのウィンドウで Ctrl+C を押してください。
node server.mjs
pause
