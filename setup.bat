@echo off
setlocal EnableExtensions
set "ROOT=%~dp0"
cd /d "%ROOT%"

echo.
echo  ==========================================
echo   AXIOM AI - First-Time Setup
echo  ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js was not found. Install Node.js 24 or newer, then rerun setup.bat.
  echo Download: https://nodejs.org/
  pause
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js with npm, then rerun setup.bat.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%V in ('node -p "process.versions.node"') do set "NODE_MAJOR=%%V"
if %NODE_MAJOR% LSS 24 (
  echo ERROR: This project requires Node.js 24 or newer. Current version:
  node --version
  pause
  exit /b 1
)

echo [1/4] Checking project configuration...
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  if errorlevel 1 (
    echo ERROR: Could not create .env from .env.example.
    pause
    exit /b 1
  )
  echo Created .env with local development defaults.
) else (
  echo Existing .env found; leaving it unchanged.
)
if not exist "data" mkdir "data"
if not exist "data\uploads" mkdir "data\uploads"

echo.
echo [2/4] Installing application dependencies...
npm ci
if errorlevel 1 (
  echo ERROR: Dependency installation failed.
  pause
  exit /b 1
)

echo.
echo [3/4] Checking Ollama...
set "OLLAMA_MODEL=llama3.1:latest"
set "OLLAMA_DRAFT_MODEL=qwen2.5:7b-instruct"
for /f "usebackq tokens=1,* delims==" %%A in (".env") do if /i "%%A"=="OLLAMA_MODEL" set "OLLAMA_MODEL=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (".env") do if /i "%%A"=="OLLAMA_DRAFT_MODEL" set "OLLAMA_DRAFT_MODEL=%%B"
where ollama >nul 2>&1
if errorlevel 1 goto OllamaMissing
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:11434/api/tags | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  echo Starting Ollama in the background...
  start "Axiom Ollama" /min cmd /c ollama serve
  timeout /t 3 /nobreak >nul
)
echo Pulling the configured chat model: %OLLAMA_MODEL%
ollama pull "%OLLAMA_MODEL%"
if errorlevel 1 echo WARNING: Model download failed. Run ollama pull %OLLAMA_MODEL% later.
if /i not "%OLLAMA_DRAFT_MODEL%"=="%OLLAMA_MODEL%" (
  echo Pulling the drafting model: %OLLAMA_DRAFT_MODEL%
  ollama pull "%OLLAMA_DRAFT_MODEL%"
  if errorlevel 1 echo WARNING: Drafting model download failed. Run ollama pull %OLLAMA_DRAFT_MODEL% later.
)
goto SetupDone

:OllamaMissing
echo Ollama was not found. The app can start, but local AI review will be unavailable.
echo Install Ollama from https://ollama.com/download, then rerun setup.bat.

:SetupDone
echo.
echo [4/4] Setup complete.
echo Run start.bat whenever you want to launch Axiom AI.
echo The app opens at http://127.0.0.1:5173
echo.
pause
exit /b 0
