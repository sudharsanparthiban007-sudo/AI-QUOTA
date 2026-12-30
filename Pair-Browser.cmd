@echo off
cd /d "%~dp0"
call build-host.cmd
if errorlevel 1 goto end
node pair.js
:end
pause
