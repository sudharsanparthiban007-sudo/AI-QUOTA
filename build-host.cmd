@echo off
setlocal
cd /d "%~dp0"
node windows-runtime.js
if errorlevel 1 exit /b 1
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
 echo Install .NET Framework 4.8.1 and its compiler first.
 exit /b 1
)
"%CSC%" /nologo /platform:anycpu /target:exe /out:LimitlyHost.exe /r:System.Security.dll LimitlyHost.cs
if errorlevel 1 exit /b 1
node -e "require('fs').writeFileSync('node.path',process.execPath)"
exit /b %errorlevel%
