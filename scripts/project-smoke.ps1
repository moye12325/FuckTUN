# Invoked by smoke.ps1 -SkipPublic -VerifyProject inside a fresh fixture.
if(!$VerifyProject -or !$SkipPublic -or !$fixture -or !$proc){throw 'Use smoke.ps1 -SkipPublic -VerifyProject'}
$a=Join-Path $fixture 'private-canary-project'
$b=Join-Path $fixture 'projectB'
foreach($p in @($a,$b)){
 New-Item -ItemType Directory $p | Out-Null
 '{}'|Set-Content "$p/package.json"
}
"registry=https://registry.npmjs.org/`nhttps-proxy=http://127.0.0.1:7890"|Set-Content "$fixture/.npmrc"
'registry=https://registry.npmmirror.com/'|Set-Content "$a/.npmrc"
$g=Join-Path $fixture 'git-only'
$h=Join-Path $fixture 'git-hidden'
foreach($path in @($g,$h)){
 New-Item -ItemType Directory -Path "$path/.git" -Force|Out-Null
 'ref: refs/heads/canary'|Set-Content "$path/.git/HEAD"
}
$origin='[remote "origin"]'
$origin,' url = https://github.com/test/canary.git','[http "https://github.com/"]',' proxy ='|Set-Content "$g/.git/config"
$origin,' url = https://canary@private.invalid/private'|Set-Content "$h/.git/config"
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ProjectDialog {
 [DllImport("user32.dll", CharSet=CharSet.Unicode, EntryPoint="SendMessageW")]private static extern IntPtr ReadText(IntPtr window,uint msg,IntPtr a,System.Text.StringBuilder value);
 public static bool Matches(IntPtr edit, string path) {
   var text=new System.Text.StringBuilder(path.Length+2);
   ReadText(edit,13,(IntPtr)text.Capacity,text);
   return text.ToString()==path;
 }
 [DllImport("user32.dll")]public static extern IntPtr GetDlgItem(IntPtr window,int id);
 [DllImport("user32.dll")]public static extern IntPtr GetLastActivePopup(IntPtr window);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)]public static extern IntPtr SendMessage(IntPtr window,uint msg,IntPtr a,string value);
 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr window,uint msg,IntPtr a,IntPtr b);
}
"@
function PickFixture([string]$button,[string]$path){
 $owner=$proc.MainWindowHandle
 Click $button
 $until=(Get-Date).AddSeconds(6)
 do {
   Start-Sleep -Milliseconds 250
   $dlg=[ProjectDialog]::GetLastActivePopup($owner)
   $targetPid=[uint32]0
   $null=[ProjectDialog]::GetWindowThreadProcessId($dlg,[ref]$targetPid)
   $ok=$dlg -ne $owner -and $targetPid -eq $proc.Id -and [ProjectDialog]::GetDlgItem($dlg,1) -ne [IntPtr]::Zero
 } until($ok -or (Get-Date) -gt $until)
 if(!$ok){throw 'Missing modal'}
 if($path){
    $edit=[ProjectDialog]::GetDlgItem($dlg,1152)
    if($edit -eq [IntPtr]::Zero){throw 'Missing folder input'}
    Start-Sleep -Milliseconds 500
    # WM_SETTEXT targets only the isolated app's native folder edit.
    if([ProjectDialog]::SendMessage($edit,12,0,$path) -eq [IntPtr]::Zero){throw 'Cannot enter folder'}
    Start-Sleep -Milliseconds 250
    if(![ProjectDialog]::Matches($edit,$path)){throw 'Folder edit did not retain synthetic path'}
 }
 $id=if($path){1}else{2}
 $btn=[ProjectDialog]::GetDlgItem($dlg,$id)
 if($btn -eq [IntPtr]::Zero -or ![ProjectDialog]::PostMessage($dlg,273,$id,$btn)){throw 'Missing dialog button'}
 Start-Sleep -Milliseconds 1000
 if($path -and [ProjectDialog]::GetLastActivePopup($owner) -eq $dlg){
   # Some shell versions enter the folder before accepting it.
   if(!([System.Windows.Automation.AutomationElement]::FromHandle($dlg).FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition).Current.Name -match [regex]::Escape((Split-Path -Leaf $path)))){throw 'Fixture not selected'}
   if(![ProjectDialog]::PostMessage($dlg,273,1,$btn)){throw 'Cannot select folder'}
   Start-Sleep -Milliseconds 700
 }
}
function CheckPrivate {
 if((AllElements).Current.Name -match 'canary|ft-smoke-|private\.invalid|127\.0\.0\.1:7890'){throw 'Raw value visible in project report'}
}
function HashFixture {
 (Get-FileHash -LiteralPath "$fixture/.npmrc","$a/.npmrc","$a/package.json","$b/package.json","$g/.git/config","$h/.git/config","$g/.git/HEAD","$h/.git/HEAD","$fixture/.gitconfig").Hash -join ':'
}
$original=HashFixture
Click '网络诊断';Click '项目诊断'
Expect '待读取' 2
PickFixture '选择项目' $a
Expect '项目换了源，但仍继承用户层的代理设置。镜像不等于直连。'
Expect '重新选择并扫描'
Expect '镜像与代理并存，可能绕行。先比较同一源，再考虑排除。'
CheckPrivate
Capture '05-npm'
PickFixture '重新选择并扫描' $g
Expect '显式清空代理'; Expect '本地代理声明'; Expect '两层同范围声明不同，请核对项目是否有意覆盖用户设置。'
Expect 'npm install' 0;CheckPrivate; Capture '06-project'
PickFixture '重新选择并扫描' $h
Expect '远程地址或配置无法安全判定。请在本机核对引用、改写及认证。';Expect '显式清空代理' 0;CheckPrivate
PickFixture '重新选择并扫描' $b
Expect 'npm 官方源' 3
Expect 'npmmirror 镜像源' 0
PickFixture '重新选择并扫描' ''
Expect '待读取' 2
Expect '清除结果' 0
PickFixture '选择项目' $a
Expect '清除结果'
Click '清除结果'
Expect '待读取' 2
if($original -ne (HashFixture) -or (Test-Path -LiteralPath "$b/.npmrc")){throw 'Fixture changed'}
'//private.invalid/:_authToken=CANARY'|Set-Content "$a/.npmrc"
$original=HashFixture
PickFixture '选择项目' $a
Expect '受保护或格式不支持'
CheckPrivate
New-Item -ItemType Directory (Join-Path $fixture 'empty-fixture')|Out-Null
PickFixture '重新选择并扫描' (Join-Path $fixture 'empty-fixture')
if([ProjectDialog]::GetLastActivePopup($proc.MainWindowHandle) -ne $proc.MainWindowHandle){throw 'Dialog still open'}
Expect '未识别普通 Git 工作树或独立 npm 项目。请检查目录、权限和 64 KiB 限制。'
Expect '清除结果' 0
# Select only the language control in the synthetic app. A shell dialog
# returning focus can dismiss the menu before the WebView exposes its items.
$box=AllElements |Where-Object {$_.Current.Name -eq '语言' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ComboBox} |Select-Object -First 1
if(!$box -or !$box.Current.IsEnabled -or $box.Current.IsOffscreen){throw 'Language control unavailable'}
$expand=$box.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
$en=$null
foreach($attempt in 1..2){
 if($expand.Current.ExpandCollapseState -eq 'Collapsed'){$expand.Expand()}
 $until=(Get-Date).AddSeconds(4)
 do {
  Start-Sleep -Milliseconds 250
  $en=$box.FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition)|Where-Object {$_.Current.Name -eq 'English' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ListItem}|Select-Object -First 1
 } until($en -or (Get-Date) -gt $until)
 if($en){break}
}
if(!$en){throw "No English item; language control state: $($expand.Current.ExpandCollapseState)"}
$en.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select();Start-Sleep 1
if($expand.Current.ExpandCollapseState -eq 'Expanded'){$expand.Collapse()}
PickFixture 'Choose project' $b
Expect 'Official npm registry' 3
CheckPrivate
Click 'Developer tools'; Click 'Proxy rules'; Click 'Diagnostics'; Click 'Project diagnostics'
Expect 'Awaiting selection' 2
if($original -ne (HashFixture) -or (Test-Path -LiteralPath "$b/.npmrc")){throw 'Fixture changed'}
'Offline project diagnostics passed (A/B, Git-only, protected origin, cancel, clear, protected, invalid, English, hashes)'
