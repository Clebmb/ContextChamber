@echo off
setlocal
title ContextChamber
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem  ContextChamber - start the local app.
rem
rem  Installs the dependencies the first time, then serves the app at
rem  http://127.0.0.1:5187 - open that address in your browser.
rem
rem  Needs Bun (https://bun.sh) or Node.js 20+ (https://nodejs.org).
rem ---------------------------------------------------------------------------

set "PM="
where bun >nul 2>nul && set "PM=bun"
if not defined PM where npm >nul 2>nul && set "PM=npm"

if not defined PM (
  echo.
  echo   Neither Bun nor Node.js was found on PATH.
  echo.
  echo   Install one of them, then run this file again:
  echo     Bun   https://bun.sh
  echo     Node  https://nodejs.org
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo.
  echo   First run: installing dependencies with %PM% ...
  echo.
  call %PM% install
  if errorlevel 1 (
    echo.
    echo   Dependency install failed. Scroll up for the reason.
    pause
    exit /b 1
  )
)

echo.
echo   ContextChamber is starting.
echo   Open  http://127.0.0.1:5187  in your browser.
echo   Keep this window open while you use the app; Ctrl+C stops it.
echo.

call %PM% run dev -- --port 5187 --strictPort

echo.
echo   The server has stopped.
pause
