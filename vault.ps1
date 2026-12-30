param([ValidatePattern('^[a-f0-9]{64}$')][string]$Id,[ValidateSet('save','read','clear')][string]$Operation)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$folder=Join-Path $env:LOCALAPPDATA 'Limitly'
[IO.Directory]::CreateDirectory($folder) | Out-Null
$path=Join-Path $folder "$Id.dpapi"
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
switch($Operation){
 'save' {
  $bytes=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd())
  [IO.File]::WriteAllBytes($path,[Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope))
 }
 'read' {
  $bytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($path),$null,$scope)
  [Console]::Write([Text.Encoding]::UTF8.GetString($bytes))
 }
 'clear' {if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path}}
}
