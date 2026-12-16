@echo off
setlocal
cd /d "%~dp0"
title Axiom AI - Gmail setup
python.exe "Setup Gmail.pyw"
if errorlevel 1 (
  echo Opening terminal setup instead.
  node --env-file-if-exists=.env --import tsx server/setup-gmail.ts
  pause
)
