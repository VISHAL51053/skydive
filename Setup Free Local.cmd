@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Aer dependencies are missing. Run npm install first.
  pause
  exit /b 1
)
start "Aer free local setup" "node_modules\electron\dist\electron.exe" . --setup-free
