@echo off
cd /d "%~dp0"
if not exist installed.json exit /b 1
echo Close Limitly and unpair the browser first. Your database and credentials stay on this PC.
choice /m "Remove this installed version"
if errorlevel 2 exit /b
node install.js --remove
