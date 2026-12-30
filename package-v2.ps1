$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$files='manifest.json','counter.js','dashboard.js','worker.js','options.html','options.js','popup.html','popup.js','scan.js','watch.js','codex.js','plan-worker.js','plan-panel.js','provider-panel.js','provider-read.js','provider-watch.js','provider-worker.js'
$paths=$files | ForEach-Object { Join-Path 'extension' $_ }
Compress-Archive -LiteralPath $paths -DestinationPath web/limitly-extension-v2.zip -Force
Compress-Archive -LiteralPath web/index.html,web/limitly-extension-v2.zip -DestinationPath limitly-v2.zip -Force
