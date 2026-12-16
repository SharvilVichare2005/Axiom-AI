@echo off
setlocal EnableExtensions
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo.
echo  ==============================================================
echo   AXIOM AI - Multi-Agent LangGraph Legal Contract Intelligence
echo   Department of CSE (AI/ML) - Kolhapur Institute of Technology
echo   Authors: Shardul Swami, Sharvil Vichare, et al.
echo  ==============================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js is missing. Run setup.bat after installing Node.js 24 or newer.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Dependencies are not installed. Run setup.bat first.
  pause
  exit /b 1
)
if not exist ".env" (
  echo .env is missing. Run setup.bat first.
  pause
  exit /b 1
)

where ollama >nul 2>&1
if errorlevel 1 (
  echo WARNING: Ollama is not installed. The web app will run in offline benchmark mode.
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:11434/api/tags | Out-Null; exit 0 } catch { exit 1 }"
  if errorlevel 1 (
    echo Starting local Ollama engine...
    start "Axiom Ollama" /min cmd /c ollama serve
    timeout /t 3 /nobreak >nul
  ) else (
    echo Ollama local engine is already online.
  )
)

echo Starting Axiom AI application servers...
start "Axiom AI" /D "%ROOT%" cmd /k "npm run dev"
timeout /t 5 /nobreak >nul
start "" "http://127.0.0.1:5173"

echo.
echo ==============================================================
echo  Axiom AI is running live at: http://127.0.0.1:5173
echo  API Backend listening at:    http://127.0.0.1:8787
echo  Zero cloud data leakage - 100% local private execution
echo ==============================================================
echo.
exit /b 0
echo Keep the Axiom AI terminal window open while using the app.
echo Close that window to stop the web and API servers.
echo Ollama may continue running in its minimized background window.
echo.
exit /b 0

