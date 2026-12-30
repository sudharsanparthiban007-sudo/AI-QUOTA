@echo off
cd /d "%~dp0"
node native.js "%~1" "%LOCALAPPDATA%\Limitly\bridge.json"
