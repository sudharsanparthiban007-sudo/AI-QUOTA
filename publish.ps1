$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$repo='https://github.com/sudharsanparthiban007-sudo/AI-QUOTA.git'
$git=@()
if(Test-Path .history){$git=@('--git-dir=.history','--work-tree=.')}
git @git push --atomic $repo main:refs/heads/main --follow-tags
if($LASTEXITCODE){throw 'Push failed. Local tags remain available. Do not force push.'}
$refs=git @git ls-remote --refs $repo refs/heads/main 'refs/tags/v*'
if($LASTEXITCODE){throw 'Could not verify remote'}
foreach($ref in (git @git for-each-ref '--format=%(objectname) %(refname)' refs/heads/main refs/tags)){
 if(($refs -replace '\s+',' ') -notcontains $ref){throw "Missing remote ref $ref"}
}
Write-Output 'Verified main and all version tags.'
