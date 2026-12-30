# Single public index, no package download, no shared config write.
if(!$VerifyUv -or !$SkipPublic -or !$fixture -or !$proc -or $uvFile -ne (Join-Path $fixture 'roaming/uv/uv.toml')){throw 'Use smoke.ps1 -SkipPublic -VerifyUv'}
function PreviewUv {
 Click '切换 uv 默认索引';Click '预览变更';Click '授权以上范围'
 $until=(Get-Date).AddSeconds(8)
 do {
  $button=AllElements|Where-Object {$_.Current.Name -eq '确认写入' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button -and $_.Current.IsEnabled}
  if($button){return}
  Start-Sleep -Milliseconds 200
 } while((Get-Date) -lt $until)
 throw 'Missing uv confirmation'
}
function HashUv { (Get-FileHash -LiteralPath $uvFile).Hash }
$original=HashUv
Click '开发工具';Click '软件源中心'
Expect '切换 uv 默认索引'
PreviewUv
if((HashUv) -ne $original){throw 'Preview wrote uv.toml'}
Capture '03-uv-preview'
[IO.File]::AppendAllText($uvFile,"`r`n# external")
$external=HashUv
Click '确认写入'
if((HashUv) -ne $external){throw 'External bytes changed'}
Expect '来源已变化，请重新扫描'
Click '取消';Click '重新扫描';PreviewUv;Click '确认写入'
$expected=$uvOriginal.Replace('https://pypi.org/simple/','https://pypi.tuna.tsinghua.edu.cn/simple/')+"`r`n# external"
if([Convert]::ToBase64String([IO.File]::ReadAllBytes($uvFile)) -cne [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($expected))){throw 'Unexpected uv edit'}
Click '变更记录';Click '撤销';Click '确认撤销'
Expect '已撤销，文件回读一致。'
if((HashUv) -ne $external){throw 'uv original bytes not restored'}
Click '开发工具';Click '软件源中心';PreviewUv;Click '确认写入'
if((HashUv) -eq $external){throw 'Second switch not applied'}
Click '变更记录';Click '撤销'
[IO.File]::AppendAllText($uvFile,"`r`n# external before undo")
$edited=HashUv
Click '确认撤销';Expect '配置已在外部变更，已阻止覆盖。请重新扫描。'
if((HashUv) -ne $edited){throw 'Undo replaced external bytes'}
if((Test-Path "$fixture/.npmrc") -or (Test-Path "$env:APPDATA/pip/pip.ini") -or (Get-Content "$fixture/.gitconfig" -Raw) -cne $before){throw 'Unrelated file changed'}
'Offline uv passed (preview, external edit, rescan, switch, byte undo, undo guard)'
