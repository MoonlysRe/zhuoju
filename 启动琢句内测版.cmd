@echo off
setlocal
cd /d "%~dp0"
title Zhuoju Local Beta

where node >nul 2>&1
if errorlevel 1 (
    echo.
    echo Node.js 22 was not found. Install Node.js and try again.
    echo.
    pause
    exit /b 1
)

node "%~dp0scripts\beta-launcher.mjs"
set "exit_code=%errorlevel%"

if not "%exit_code%"=="0" (
    echo.
    echo Zhuoju Local Beta failed to start. See the error above.
    echo.
    pause
)

exit /b %exit_code%
