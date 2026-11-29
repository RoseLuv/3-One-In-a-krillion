@echo off
setlocal
set "MANAGER=%~1"
if "%MANAGER%"=="" set "MANAGER=admin@gmail.com"

if not exist "%~dp0backend\.venv\Scripts\python.exe" (
  echo No backend virtual environment found. Run start.cmd first.
  exit /b 1
)
if not exist "%~dp0backend\.env" (
  echo No backend\.env found. Run start.cmd first.
  exit /b 1
)

pushd "%~dp0backend"
".venv\Scripts\python.exe" -m app.cli seed-tech-forward --manager "%MANAGER%"
set "RESULT=%ERRORLEVEL%"
popd
if not "%RESULT%"=="0" pause
exit /b %RESULT%
