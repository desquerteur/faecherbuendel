@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0pipeline\setup.ps1"
if errorlevel 1 (
  echo Setup failed. Read the error above, then press a key to close.
  pause >nul
)
