param([Parameter(Mandatory)][string]$Version,[Parameter(Mandatory)][string]$Feature)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if($Version -notmatch '^v\d+\.\d+\.\d+$'){throw 'Expected a version tag'}
function Invoke-ProjectGit {
 if(Test-Path .history){git --git-dir=.history --work-tree=. @args}else{git @args}
 if($LASTEXITCODE){throw "Git failed: $args"}
}
if(Invoke-ProjectGit tag --list $Version){throw 'Version already exists'}
& .\build-host.cmd
if($LASTEXITCODE){throw "Build failed"}
node launch.js --check
if($LASTEXITCODE){throw "Launcher failed"}
node --test test.js
if($LASTEXITCODE){throw 'Tests failed'}
Invoke-ProjectGit add -u
Invoke-ProjectGit add -- .gitignore *.ps1 *.cs *.js *.md *.cmd package.json distribution.json extension web
Invoke-ProjectGit commit -m "$Version $Feature"
Invoke-ProjectGit tag -a $Version -m $Feature
Invoke-ProjectGit bundle create "Limitly-$Version.bundle" --all
if((Invoke-ProjectGit remote) -contains 'origin'){
 node release.js publish
 if($LASTEXITCODE){Write-Warning 'Local checkpoint saved. Remote push pending.'}
}


