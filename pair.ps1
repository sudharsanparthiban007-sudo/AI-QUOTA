param([Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId,[ValidateSet('Chrome','Brave','Edge')][string]$Browser='Brave',[switch]$Unpair)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$vendor=@{Chrome='Google\Chrome'; Brave='BraveSoftware\Brave-Browser'; Edge='Microsoft\Edge'}[$Browser]
$key="HKCU:\Software\$vendor\NativeMessagingHosts\app.limitly.bridge"
if($Unpair){
 if(Test-Path $key){Remove-Item -LiteralPath $key}
 return
}
node --input-type=module -e "import {paths} from './desktop.js';paths()"
if($LASTEXITCODE){throw 'Could not initialize the local configuration'}
$dir=Join-Path $env:LOCALAPPDATA 'Limitly'
$path=Join-Path $dir 'bridge.json'
$config=Get-Content $path -Raw | ConvertFrom-Json
$config.origin="chrome-extension://$ExtensionId/"
$manifest=Join-Path $dir 'app.limitly.bridge.json'
$utf8=New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($path,($config|ConvertTo-Json),$utf8)
$hostConfig=@{name='app.limitly.bridge';description='Limitly local usage relay';path=(Resolve-Path .\LimitlyHost.exe).Path;type='stdio';allowed_origins=@($config.origin)}
[IO.File]::WriteAllText($manifest,($hostConfig|ConvertTo-Json),$utf8)
New-Item -Path $key -Force | Out-Null
Set-Item -Path $key -Value $manifest
Write-Output 'Paired. Enable the Windows connection in extension options.'

