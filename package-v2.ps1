$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$version=(Get-Content -Raw package.json | ConvertFrom-Json).version
if($version -ne (Get-Content -Raw extension/manifest.json | ConvertFrom-Json).version){throw 'Extension version mismatch'}
$name="Limitly-Extension-v$version.zip"
if(!(Get-Content -Raw web/index.html).Contains("/$name")){throw 'Stale download link'}
$paths=(Get-Content -Raw distribution.json | ConvertFrom-Json) | Where-Object { $_ -like 'extension/*' }
Compress-Archive -LiteralPath $paths -DestinationPath "web/$name" -Force
Compress-Archive -LiteralPath @('web/index.html',"web/$name") -DestinationPath "Limitly-Web-v$version.zip" -Force
