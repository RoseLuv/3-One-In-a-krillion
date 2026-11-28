@echo off
rem Creates a fresh demo event filled with test data (rooms, sessions, materials, speakers).
rem Every run makes a NEW event, so nothing existing is overwritten.
rem Optional: pass the manager email, e.g.  seed-demo.cmd you@yourdomain.org
setlocal
set "MANAGER=%~1"
if "%MANAGER%"=="" set "MANAGER=admin@gmail.com"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ^
  "if (-not (Test-Path '%~dp0backend\.venv\Scripts\python.exe')) { Write-Host 'No virtual environment found. Run start.cmd first.' -ForegroundColor Red; exit 1 }" ^
  "if (-not (Test-Path '%~dp0backend\.env')) { Write-Host 'No backend\.env found. Run start.cmd first.' -ForegroundColor Red; exit 1 }" ^
  "Set-Location '%~dp0backend'; & .\.venv\Scripts\python.exe -m app.cli seed-demo --manager %MANAGER%"
if errorlevel 1 pause
endlocal
