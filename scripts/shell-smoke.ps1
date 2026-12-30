# Dot-sourced only inside the synthetic smoke worker. Never source the profile.
if(!$VerifyShell -or !$SkipPublic -or !$fixture -or !$proc -or $profileFile -ne (Join-Path $fixture '.bashrc')){throw 'Use smoke.ps1 -SkipPublic -VerifyShell'}
function HashProfile { (Get-FileHash -LiteralPath $profileFile -Algorithm SHA256).Hash }
$original=HashProfile
function ApplyGitBash {
 Click 'Git Bash · 托管代理'
 Expect 'Git Bash · 代理环境'
 if((HashProfile) -ne $original){throw 'Preview modified profile'}
 if((AllElements).Current.Name -match 'private-canary|ft-smoke-'){throw 'Unexpected profile disclosure'}
 Click '应用并检查'
 Expect 'Git Bash · 更新托管'
 $text=[IO.File]::ReadAllText($profileFile)
 if(!$text.StartsWith("# synthetic private-canary.invalid`n# keep without final newline`n") -or
    !$text.Contains("export HTTPS_PROXY='http://127.0.0.1:7897'") -or
    !$text.Contains("export NO_PROXY='localhost,127.0.0.1,::1")){throw 'Unexpected managed block'}
}
ApplyGitBash
Click '变更记录';Click '撤销';Click '确认撤销'
Expect '已撤销，文件回读一致。如涉及 Clash 请重载。'
if((HashProfile) -ne $original){throw 'Profile bytes not restored'}
Click '首页';ApplyGitBash
Click '变更记录';Click '撤销'
[IO.File]::AppendAllText($profileFile,"# external edit`n")
$external=HashProfile
Click '确认撤销';Expect '配置已在外部变更，已阻止覆盖。请重新扫描。'
if((HashProfile) -ne $external){throw 'External edit overwritten'}
if((Get-Content "$fixture/.gitconfig" -Raw) -cne $before -or (Get-Content "$dir/profiles/X.yaml" -Raw) -cne $beforeClash){throw 'Unrelated file changed'}
'Offline shell passed (Git Bash, preview, write, byte undo, external edit)'
