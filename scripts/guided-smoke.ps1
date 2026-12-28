# Disposable fixture only; never operate on a live profile.
if(!$VerifyGuided -or !$SkipPublic -or !$fixture -or !$proc){throw 'Use smoke.ps1 -SkipPublic -VerifyGuided'}
$file=Join-Path $fixture '.gitconfig'
$hash=(Get-FileHash -LiteralPath $file).Hash
Capture '01-home'
Click '设置 GitHub 代理'; Click '使用本地代理'; Capture '02-guide';Click '预览修改';Capture '03-preview'; Click '返回调整'
if((Get-FileHash -LiteralPath $file).Hash -ne $hash){throw 'Preview changed the file'}
Click '预览修改'; Click '应用并检查'; Expect '设置已保存'
if((Get-Content -LiteralPath $file -Raw) -notmatch '127.0.0.1:7897' -or (Get-Content -LiteralPath $file -Raw) -notmatch 'gitlab\.com/"\]\s+proxy =\s*$'){throw 'Unexpected host change'}
Click '复核 Git 设置'; Expect '隔离复核一致'; Expect '实际路径未确认'
Capture '04-result';Click '撤销本次修改';Click '确认撤销';Expect '已撤销，文件回读一致。如涉及 Clash 请重载。'
if((Get-FileHash -LiteralPath $file).Hash -ne $hash){throw 'Undo mismatch'}
Click '设置 GitHub 代理'; Click '使用本地代理'; Click '预览修改'
'; external' | Add-Content -LiteralPath $file
$changed=(Get-FileHash -LiteralPath $file).Hash
Click '应用并检查'
if((Get-FileHash -LiteralPath $file).Hash -ne $changed){throw 'Overwrote external changes'}
Expect '来源已变化，请重新扫描'
Expect '设置已保存' 0
'Offline guided Git passed (preview, apply, GitLab, replay, undo, external edit)'
