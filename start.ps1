# Axiom AI - PowerShell Launcher
$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host " ==============================================================" -ForegroundColor Cyan
Write-Host "  AXIOM AI - Multi-Agent LangGraph Legal Contract Intelligence" -ForegroundColor White
Write-Host "  Department of CSE (AI/ML) - Kolhapur Institute of Technology" -ForegroundColor Yellow
Write-Host "  Authors: Shardul Swami, Sharvil Vichare, et al." -ForegroundColor Yellow
Write-Host " ==============================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Verify Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: Node.js is missing. Please install Node.js 20 or newer." -ForegroundColor Red
    pause
    exit 1
}

# 2. Check Ollama
if (Get-Command ollama -ErrorAction SilentlyContinue) {
    try {
        $null = Invoke-WebRequest -Uri "http://127.0.0.1:11434/api/tags" -UseBasicParsing -TimeoutSec 2
        Write-Host "Ollama local AI engine is online." -ForegroundColor Green
    } catch {
        Write-Host "Starting Ollama in background..." -ForegroundColor Yellow
        Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Minimized
        Start-Sleep -Seconds 3
    }
} else {
    Write-Host "Ollama not detected. Running in offline benchmark mode." -ForegroundColor Yellow
}

# 3. Start development servers
Write-Host "Launching Axiom AI servers..." -ForegroundColor Cyan
Start-Process cmd -ArgumentList "/k npm run dev" -WorkingDirectory $PSScriptRoot

Start-Sleep -Seconds 4

# 4. Open browser
Start-Process "http://127.0.0.1:5173"

Write-Host ""
Write-Host "==============================================================" -ForegroundColor Green
Write-Host " Axiom AI is live at: http://127.0.0.1:5173" -ForegroundColor White
Write-Host " API Backend listening at: http://127.0.0.1:8787" -ForegroundColor White
Write-Host "==============================================================" -ForegroundColor Green
Write-Host ""
