$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$version=(Get-Content -Raw package.json | ConvertFrom-Json).version
if($version -ne (Get-Content -Raw extension/manifest.json | ConvertFrom-Json).version){throw 'Extension version mismatch'}
$name="Limitly-Extension-v$version.zip"
if(!(Get-Content -Raw web/index.html).Contains("/$name")){throw 'Stale download link'}
node build-web.js
if($LASTEXITCODE){throw 'Build failed'}
Compress-Archive -LiteralPath @("dist/index.html","dist/$name","dist/manifest.webmanifest","dist/icon-192.png","dist/icon-512.png","dist/sw.js","dist/mobile.js","dist/transfer.js","dist/drive.js","dist/google.html") -DestinationPath "Limitly-Web-v$version.zip" -Force
