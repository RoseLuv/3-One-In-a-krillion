@echo off
rem Runs start.ps1. The execution policy is bypassed for this one process only.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if errorlevel 1 pause
