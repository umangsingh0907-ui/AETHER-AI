@echo off
setlocal
cd /d "%~dp0"
set "runtime=node"
where node.exe >nul 2>nul
if errorlevel 1 (
  for /d %%D in ("%USERPROFILE%\.produck\app\*") do if exist "%%D\node.exe" set "runtime=%%D\node.exe"
)
"%runtime%" server.mjs
if errorlevel 1 pause
