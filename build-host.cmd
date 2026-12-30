@echo off
cd /d "%~dp0"
"%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /out:LimitlyHost.exe /r:System.Security.dll LimitlyHost.cs
if errorlevel 1 exit /b 1
node -e "require('fs').writeFileSync('node.path',process.execPath)"
exit /b %errorlevel%
