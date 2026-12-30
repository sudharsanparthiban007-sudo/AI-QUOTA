@echo off
cd /d "%~dp0"
node release.js publish
if errorlevel 1 echo No force push was attempted. Check GitHub login and network access.
pause
