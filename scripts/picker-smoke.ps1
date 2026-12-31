# Only automate the native picker owned by this synthetic app. No keystrokes or clipboard.
if(!$SkipPublic -or !($VerifyProject -or $VerifySession -or $VerifyRoutes -or $VerifyHistory) -or !$fixture -or !$proc){throw 'Requires isolated smoke worker'}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class ProjectDialog {
 [DllImport("user32.dll", CharSet=CharSet.Unicode)]private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, IntPtr title);
 public static IntPtr Child(IntPtr parent,string cls){return FindWindowEx(parent,IntPtr.Zero,cls,IntPtr.Zero);}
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
 if($VerifyHistory -and ($button -ne '导出脱敏图表' -or ($path -and $path -ne (Join-Path $fixture 'lab-report')))){throw 'Only a fixture report folder is allowed'}
 if($path -and (!($VerifyProject -or $VerifyRoutes -or $VerifyHistory) -or !(Resolve-Path -LiteralPath $path).Path.StartsWith($fixture+'\',[StringComparison]::OrdinalIgnoreCase))){throw 'Not a project fixture'}
 Click $button
 $until=(Get-Date).AddSeconds(15)
 do {
   Start-Sleep -Milliseconds 250
   $dlg=[ProjectDialog]::GetLastActivePopup($owner)
   $targetPid=[uint32]0
   $null=[ProjectDialog]::GetWindowThreadProcessId($dlg,[ref]$targetPid)
   $ok=$dlg -ne $owner -and $targetPid -eq $proc.Id -and [ProjectDialog]::GetDlgItem($dlg,1) -ne [IntPtr]::Zero
 } until($ok -or (Get-Date) -gt $until)
 if(!$ok){
  if($dlg -eq $owner){throw 'Missing modal: no popup'}
  if($targetPid -ne $proc.Id){throw 'Missing modal: wrong owner'}
  throw 'Missing modal: no confirm button'
 }
 if($path){
    $edit=[ProjectDialog]::GetDlgItem($dlg,1152)
    if($VerifyRoutes){
     $combo=[ProjectDialog]::GetDlgItem($dlg,1148)
     if($combo -eq [IntPtr]::Zero){throw 'No file combo'}
     $nested=[ProjectDialog]::Child($combo,'ComboBox')
     if($nested -ne [IntPtr]::Zero){$combo=$nested}
     $edit=[ProjectDialog]::Child($combo,'Edit')
    }
    if($edit -eq [IntPtr]::Zero){throw 'Missing folder input'}
    Start-Sleep -Milliseconds 500
    # WM_SETTEXT targets only the isolated app's native file or folder edit.
    $targetPid=[uint32]0
    $null=[ProjectDialog]::GetWindowThreadProcessId($edit,[ref]$targetPid)
    if($targetPid -ne $proc.Id -or [ProjectDialog]::GetLastActivePopup($owner) -ne $dlg){throw 'Picker ownership changed'}
    if([ProjectDialog]::SendMessage($edit,12,0,$path) -eq [IntPtr]::Zero){throw 'Cannot enter folder'}
    Start-Sleep -Milliseconds 250
    if(![ProjectDialog]::Matches($edit,$path)){throw 'Folder edit did not retain synthetic path'}
 }
 $id=if($path){1}else{2}
 $btn=[ProjectDialog]::GetDlgItem($dlg,$id)
 if($btn -eq [IntPtr]::Zero -or ![ProjectDialog]::PostMessage($dlg,273,$id,$btn)){throw 'Missing dialog button'}
 Start-Sleep -Milliseconds 1000
 if((!$path -or $VerifyRoutes) -and [ProjectDialog]::GetLastActivePopup($owner) -eq $dlg){throw 'Picker stayed open'}
 if(($VerifyProject -or $VerifyHistory) -and $path -and [ProjectDialog]::GetLastActivePopup($owner) -eq $dlg){
   # Some shell versions enter the folder before accepting it.
   if(!([System.Windows.Automation.AutomationElement]::FromHandle($dlg).FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition).Current.Name -match [regex]::Escape((Split-Path -Leaf $path)))){throw 'Fixture not selected'}
   if(![ProjectDialog]::PostMessage($dlg,273,1,$btn)){throw 'Cannot select folder'}
   Start-Sleep -Milliseconds 700
 }
}
function SelectOption([string]$label,[string]$name){
 $box=AllElements|Where-Object {$_.Current.Name -eq $label -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ComboBox}|Select-Object -First 1
 if(!$box -or !$box.Current.IsEnabled){throw 'Missing option selector'}
 $expand=$box.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
 # A native picker can return focus asynchronously. WebView2 may dismiss a menu
 # in under 250 ms. Wait for focus, then inspect this control immediately. Only
 # the read-only expansion may be retried, never selection or a write.
 $item=$null
 foreach($attempt in 1..3){
  if($proc.HasExited -or [ProjectDialog]::GetLastActivePopup($proc.MainWindowHandle) -ne $proc.MainWindowHandle){throw 'Fixture no longer ready'}
  if($expand.Current.ExpandCollapseState -eq 'Collapsed'){
   # Re-focusing an already focused WebView combo immediately before Expand
   # can close the popup again (e.g. changing the same history filter twice).
   if(!$box.Current.HasKeyboardFocus){$box.SetFocus()}
   $until=(Get-Date).AddSeconds(2)
   while(!$box.Current.HasKeyboardFocus -and (Get-Date) -lt $until){Start-Sleep -Milliseconds 25}
   if(!$box.Current.HasKeyboardFocus){continue}
   if($box.Current.IsOffscreen){continue}
   $expand.Expand()
  }
  $until=(Get-Date).AddSeconds(2)
  do {
   $item=$box.FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition)|Where-Object { $_.Current.Name -eq $name -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ListItem -and $_.GetCurrentPropertyValue([System.Windows.Automation.AutomationElement]::IsSelectionItemPatternAvailableProperty)}|Select-Object -First 1
   if($item){break}
   Start-Sleep -Milliseconds 25
  } while((Get-Date) -lt $until)
  if($item){break}
 }
 if(!$item){throw "Missing option: $name"}
 $select=$item.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
 $select.Select()
 Start-Sleep -Milliseconds 500
 if($expand.Current.ExpandCollapseState -eq 'Expanded'){$expand.Collapse()}
 if($box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value -ne $name){throw 'Unexpected selection'}
}
