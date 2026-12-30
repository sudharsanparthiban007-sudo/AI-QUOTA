@echo off
cd /d "%~dp0"
call build-host.cmd
if errorlevel 1 goto failed
start "Limitly background - Ctrl+C to stop" /min node launch.js --background
exit /b
:failed
echo Limitly could not start. Check Node.js 26 and .NET Framework.
pause
exit /b 1
