@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Aer is not installed. Run npm install and npm run setup:local first.
  pause
  exit /b 1
)
start "Aer" "node_modules\electron\dist\electron.exe" .
