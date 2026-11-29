@echo off
setlocal
title ContextChamber build
cd /d "%~dp0"

rem ---------------------------------------------------------------------------
rem  ContextChamber - install everything, then build the static app.
rem
rem  Output lands in dist\. Serve it with "%PM% run preview" or any static
rem  file server; the app itself is a single page with no backend.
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

echo.
echo   Installing dependencies with %PM% ...
echo.
call %PM% install
if errorlevel 1 goto fail

echo.
echo   Type-checking and building ...
echo.
call %PM% run build
if errorlevel 1 goto fail

echo.
echo   Build complete.
echo   The app is in dist\index.html and dist\assets\.
echo   To look at it:  %PM% run preview
echo.
pause
exit /b 0

:fail
echo.
echo   Build failed. Scroll up for the first error above this line.
echo.
pause
exit /b 1
