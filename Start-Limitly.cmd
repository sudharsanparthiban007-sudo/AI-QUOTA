@echo off
cd /d "%~dp0"
title Limitly - Keep this window open
where node >nul 2>&1 || goto missing
call build-host.cmd
if errorlevel 1 goto failed
node launch.js
if errorlevel 1 goto failed
exit /b
:missing
echo Node.js was not found. Install Node.js 26 to run Limitly.
:failed
echo Limitly could not start. Please share the error above.
pause

