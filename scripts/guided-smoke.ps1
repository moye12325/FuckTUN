# Disposable fixture only; never operate on a live profile.
if(!$VerifyGuided -or !$SkipPublic -or !$fixture -or !$proc){throw 'Use smoke.ps1 -SkipPublic -VerifyGuided'}
$file=Join-Path $fixture '.gitconfig'
$hash=(Get-FileHash -LiteralPath $file).Hash
# WM_CLOSE and the answer are scoped to our own disposable process.
function Answer-ExitPrompt([ValidateSet(6,7)][int]$Answer){
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ExitCheck {
 [DllImport("user32.dll")]public static extern IntPtr GetDlgItem(IntPtr window,int id);
 [DllImport("user32.dll")]public static extern IntPtr GetLastActivePopup(IntPtr window);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr window,uint msg,IntPtr a,IntPtr b);
}
"@
 $owner=$proc.MainWindowHandle
 if(!$proc.CloseMainWindow()){throw 'Cannot request close'}
 $until=(Get-Date).AddSeconds(6)
 do {
  Start-Sleep -Milliseconds 200
  if($proc.HasExited){throw 'Closed without backup reminder'}
  $dlg=[ExitCheck]::GetLastActivePopup($owner)
  $targetPid=[uint32]0
  $null=[ExitCheck]::GetWindowThreadProcessId($dlg,[ref]$targetPid)
  $button=[ExitCheck]::GetDlgItem($dlg,$Answer)
  $ok=$dlg -ne $owner -and $targetPid -eq $proc.Id -and $button -ne [IntPtr]::Zero
 } until($ok -or (Get-Date) -gt $until)
 if(!$ok -or ![ExitCheck]::PostMessage($dlg,273,$Answer,$button)){throw 'No scoped exit prompt'}
 return $owner
}

if($GuidedCase -ne 'Standard'){
 Click '设置 GitHub 代理'; Click '禁用此站代理'; Click '预览修改'
 if($GuidedCase -eq 'Cancel'){
  Click '返回调整'; Click '取消'
  if(!$proc.CloseMainWindow() -or !$proc.WaitForExit(6000)){throw 'Unexpected backup after cancel'}
  if((Get-FileHash -LiteralPath $file).Hash -ne $hash){throw 'Preview persisted'}
  'Offline guided cancel passed (clean exit, original bytes)'
  return
 }
 Click '授权以上范围';Click '应用并检查'; Expect '设置已保存'
 $changed=(Get-FileHash -LiteralPath $file).Hash
 $saved=Get-Content -LiteralPath $file -Raw
 $expected=$before.Replace('http://127.0.0.1:40123','')
 if($hash -eq $changed -or ($saved -replace '\s+', ' ').Trim() -cne ($expected -replace '\s+', ' ').Trim()){
  throw 'Expected only the GitHub proxy to be cleared'
 }
 Click '返回首页'; Expect '不使用代理' 2
 Click '设置 GitHub 代理'; Click '禁用此站代理'; Expect '与当前规则相同，无需写入。'
 $buttons=@(AllElements|Where-Object {$_.Current.Name -eq '预览修改' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button})
 if($buttons.Count -ne 1 -or $buttons[0].Current.IsEnabled){throw 'Duplicate write not blocked'}
 Click '取消'; Click '重新扫描'; Expect '不使用代理' 2
 $point=Join-Path $fixture '.fucktun-recovery-v1'
 if(Test-Path -LiteralPath $point){throw 'Unexpected automatic recovery'}
 Click '变更记录'; Click '退出后保留恢复点'; Click '确认保留'; Expect '恢复点已保存'
 if(!(Test-Path -LiteralPath $point -PathType Leaf)){throw 'Missing opt-in point'}
 $null=Answer-ExitPrompt 6 # IDYES
 if(!$proc.WaitForExit(6000)){throw 'Confirmation did not exit'}
 if((Get-FileHash -LiteralPath $file).Hash -ne $changed){throw 'Saved bytes changed after rescan or exit'}
 # Restart only our isolated app, using the same synthetic user and WebView directory.
 if($env:USERPROFILE -ne $fixture -or $env:HOME -ne $fixture -or $env:APPDATA -ne (Join-Path $fixture 'roaming')){throw 'Fixture changed'}
 $proc=Start-Process -FilePath (Resolve-Path -LiteralPath $Executable) -WindowStyle Hidden -PassThru
 $deadline=(Get-Date).AddSeconds(25)
 do {
  Start-Sleep -Milliseconds 250
  $proc.Refresh()
  if($proc.HasExited){throw 'Restart failed'}
 } while(!$proc.MainWindowHandle -and (Get-Date) -lt $deadline)
 if(!$proc.MainWindowHandle){throw 'Missing restarted window'}
 $uia=[System.Windows.Automation.AutomationElement]::FromHandle($proc.MainWindowHandle)
 Expect '不使用代理' 2
 Start-Sleep -Milliseconds 800
 Click '变更记录';Click '预览恢复'
 if(!(AllElements|Where-Object {$_.Current.Name -eq '确认恢复' -and !$_.Current.IsEnabled})){throw 'Missing restore approval gate'}
 Click '授权以上范围';Click '确认恢复';Expect '已恢复原设置，文件回读一致。'
 if((Get-FileHash -LiteralPath $file).Hash -ne $hash -or (Test-Path -LiteralPath $point)){throw 'Restore mismatch or point remains'}
 'Offline restart recovery passed (opt-in, scope approval, original bytes, point cleared)'
 'Offline guided confirm passed (disable, duplicate prevention, rescan, explicit exit)'
 return
}

Expect '下载慢？先看看工具怎么连接'; Expect '检查所选站点' 0
Expect '不使用代理'; Expect 'GitHub 用的是 40123，Clash 设置的是 7897。'; Capture '01-home'
Click '本次忽略'; Expect '核对 GitHub 设置' 0
Click '设置 GitHub 代理'; Click '使用本地代理'; Capture '02-guide';Click '预览修改';Capture '03-preview'; Click '返回调整'
if((Get-FileHash -LiteralPath $file).Hash -ne $hash){throw 'Preview changed the file'}
Click '预览修改'; Click '授权以上范围';Click '应用并检查'; Expect '设置已保存'
if((Get-Content -LiteralPath $file -Raw) -notmatch '127.0.0.1:7897' -or (Get-Content -LiteralPath $file -Raw) -notmatch 'gitlab\.com/"\]\s+proxy =\s*$'){throw 'Unexpected host change'}
Click '复核 Git 设置'; Expect '隔离复核一致'; Expect '实际路径未确认'
Capture '04-result'
$owner=Answer-ExitPrompt 7 # IDNO
Start-Sleep -Milliseconds 500
if($proc.HasExited -or [ExitCheck]::GetLastActivePopup($owner) -ne $owner){throw 'Cannot cancel exit'}
Click '撤销本次修改';Click '确认撤销';Expect '已撤销 GitHub 修改，文件回读一致。'
if((Get-FileHash -LiteralPath $file).Hash -ne $hash){throw 'Undo mismatch'}
Click '设置 GitHub 代理'; Click '使用本地代理'; Click '预览修改'
'; external' | Add-Content -LiteralPath $file
$changed=(Get-FileHash -LiteralPath $file).Hash
Click '授权以上范围';Click '应用并检查'
if((Get-FileHash -LiteralPath $file).Hash -ne $changed){throw 'Overwrote external changes'}
Expect '来源已变化，请重新扫描'
Expect '设置已保存' 0
Click '返回调整';Click '重新扫描';Click '禁用此站代理';Click '预览修改';Click '授权以上范围';Click '应用并检查';Expect '设置已保存'
'; changed before undo' | Add-Content -LiteralPath $file
$changed=(Get-FileHash -LiteralPath $file).Hash
Click '撤销本次修改';Click '确认撤销';Expect '配置已在外部变更，已阻止覆盖。请重新扫描。'
if((Get-FileHash -LiteralPath $file).Hash -ne $changed){throw 'Undo overwrote external changes'}
# Both hosts should become opaque rather than exposing an unsupported endpoint.
@('[http "https://github.com/"]',' proxy = http://protected.invalid:9999','[http "https://gitlab.com/"]',' proxy = http://protected.invalid:9999') | Set-Content -LiteralPath $file
$protected=(Get-FileHash -LiteralPath $file).Hash
Click '重新扫描';Expect '配置受保护或可能被覆盖，请先查看配置检查。';Expect '需手动核对' 2
if(AllElements|Where-Object {$_.Current.Name -like '*protected.invalid*'}){throw 'Unredacted proxy'}
foreach($label in @('使用本地代理','禁用此站代理','预览修改')){
 $buttons=@(AllElements|Where-Object {$_.Current.Name -eq $label -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button})
 if($buttons.Count -ne 1 -or $buttons[0].Current.IsEnabled){throw 'Protected edits not disabled'}
}
if((Get-FileHash -LiteralPath $file).Hash -ne $protected){throw 'Protected config changed'}
'Offline guided Git passed (preview, apply, GitLab, replay, close reminder, undo, external edits)'
