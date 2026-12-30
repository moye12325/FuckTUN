# Only a CMD /d child of this fixture is allowed. The synthetic Agent picker is cancelled.
if(!$VerifySession -or !$SkipPublic -or !$fixture -or !$proc -or $env:APPDATA -ne (Join-Path $fixture 'roaming') -or !(Test-Path -LiteralPath "$stub/index.js")){throw 'Use smoke.ps1 -SkipPublic -VerifySession'}
. (Join-Path $PSScriptRoot 'picker-smoke.ps1')
function SelectTarget([string]$name){
 $box=AllElements|Where-Object {$_.Current.Name -eq '启动目标' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ComboBox}|Select-Object -First 1
 if(!$box){throw 'Missing target selector'}
 $expand=$box.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
 $expand.Expand()
 $until=(Get-Date).AddSeconds(5)
 do {
  Start-Sleep -Milliseconds 200
  $item=$box.FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition)|Where-Object { $_.Current.Name -eq $name -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ListItem -and $_.GetCurrentPropertyValue([System.Windows.Automation.AutomationElement]::IsSelectionItemPatternAvailableProperty)}|Select-Object -First 1
 } until($item -or (Get-Date) -ge $until)
 if(!$item){throw "Missing target: $name"}
 $select=$item.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
 $select.Select()
 Start-Sleep -Milliseconds 500
 if($expand.Current.ExpandCollapseState -eq 'Expanded'){$expand.Collapse()}
 if($box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value -ne $name){throw 'Unexpected selection'}
}
function FixtureCmd {
 Get-CimInstance Win32_Process -Filter "ParentProcessId=$($proc.Id) AND Name='cmd.exe'" | Where-Object {
  $_.ExecutablePath -eq "$env:SystemRoot\System32\cmd.exe" -and $_.CommandLine -match '\s/d$' -and $_.CreationDate -ge $proc.StartTime
 }
}
$success='已发出启动请求。可用 fucktun.exe doctor 核对环境。'
$warning='已有代理或全局直连例外'
try {
 Capture '01-terminal'
 SelectTarget 'CMD'
 Click '打开代理终端';Expect $warning;Capture '02-conflict'
 Click '取消';Expect $warning 0;Expect $success 0
 if(FixtureCmd){throw 'Terminal opened after cancel'}
 Click '打开代理终端';Expect $warning;Click '仅本次替换';Expect $success
 if(@(FixtureCmd).Count -ne 1){throw 'Expected one isolated CMD child'}
 # Use a fresh selector in the advanced panel; the home selector can retain a stale UIA popup.
 Click '高级工具';Click '临时终端'
 SelectTarget 'Gemini CLI'
 Click '选择项目并启动';Expect $warning
 PickFixture '仅本次替换' ''
 Start-Sleep -Milliseconds 500
 Expect $success 0;Expect '无法启动，请检查端口或刷新工具列表。' 0
 if((Get-Content "$fixture/.gitconfig" -Raw) -cne $before -or (Get-Content "$dir/profiles/X.yaml" -Raw) -cne $beforeClash){throw 'Unrelated file changed'}
} finally {
 foreach($child in FixtureCmd){
  $cmd=Get-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
  if($cmd -and $cmd.Path -eq $child.ExecutablePath -and [Math]::Abs(($cmd.StartTime-$child.CreationDate).TotalMilliseconds) -lt 1){$cmd.Kill();$cmd.WaitForExit(3000)|Out-Null}
 }
}
if(FixtureCmd){throw 'Fixture CMD still running'}
'Offline session passed (conflict, cancel, synthetic picker cancel, CMD child, cleanup)'
