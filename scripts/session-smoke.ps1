# Only a CMD /d child of this fixture is allowed.
if(!$VerifySession -or !$SkipPublic -or !$fixture -or !$proc -or $env:APPDATA -ne (Join-Path $fixture 'roaming')){throw 'Use smoke.ps1 -SkipPublic -VerifySession'}
. (Join-Path $PSScriptRoot 'picker-smoke.ps1')
function FixtureCmd {
 Get-CimInstance Win32_Process -Filter "ParentProcessId=$($proc.Id) AND Name='cmd.exe'" | Where-Object {
  $_.ExecutablePath -eq "$env:SystemRoot\System32\cmd.exe" -and $_.CommandLine -match '\s/d$' -and $_.CreationDate -ge $proc.StartTime
 }
}
$success='已发出启动请求。可用 fucktun.exe doctor 核对环境。'
$warning='已有代理或全局直连例外'
try {
 Expect '打开代理终端' 0
 Click '高级工具';Click '临时终端';Expect '选择项目并启动' 0
 Capture '01-terminal'
 SelectOption '启动目标' 'CMD'
 Click '打开代理终端';Expect '授权整个临时窗口';Click '取消'
 if(FixtureCmd){throw 'Terminal opened before scope consent'}
 Click '打开代理终端';Expect '授权整个临时窗口';Click '同意整窗范围并继续';Expect $warning;Capture '02-conflict'
 Click '取消';Expect $warning 0;Expect $success 0
 if(FixtureCmd){throw 'Terminal opened after cancel'}
 Click '打开代理终端';Expect '授权整个临时窗口';Click '同意整窗范围并继续';Expect $warning;Click '仅本次替换';Expect $success
 if(@(FixtureCmd).Count -ne 1){throw 'Expected one isolated CMD child'}
 if((Get-Content "$fixture/.gitconfig" -Raw) -cne $before -or (Get-Content "$dir/profiles/X.yaml" -Raw) -cne $beforeClash){throw 'Unrelated file changed'}
} finally {
 foreach($child in FixtureCmd){
  $cmd=Get-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
  if($cmd -and $cmd.Path -eq $child.ExecutablePath -and [Math]::Abs(($cmd.StartTime-$child.CreationDate).TotalMilliseconds) -lt 1){$cmd.Kill();$cmd.WaitForExit(3000)|Out-Null}
 }
}
if(FixtureCmd){throw 'Fixture CMD still running'}
'Offline session passed (conflict, cancel, scope consent, CMD child, cleanup)'
