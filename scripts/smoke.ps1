# Run from a fresh pwsh process. All writes target disposable fixture files.
[CmdletBinding()]
param(
 [string]$Executable='src-tauri/target/release/fucktun.exe',
 [switch]$SkipPublic, [switch]$VerifyTools, [switch]$VerifyGit, [switch]$VerifyHistory,
 [switch]$VerifyRoutes, [switch]$VerifySession, [switch]$VerifyUv, [switch]$VerifyShell, [switch]$VerifyProject, [switch]$VerifyGuided, [string]$CaptureDir,
 [ValidateSet('Standard','Cancel','Confirm')][string]$GuidedCase='Standard'
)
$ErrorActionPreference='Stop'
if($PSBoundParameters.ContainsKey('GuidedCase') -and !$VerifyGuided){throw 'GuidedCase requires -VerifyGuided'}
if($GuidedCase -ne 'Standard' -and $CaptureDir){throw 'Only the standard guided flow supports captures'}
if(@($VerifyRoutes,$VerifySession,$VerifyUv,$VerifyShell,$VerifyGuided,$VerifyProject,$VerifyHistory,$VerifyTools,$VerifyGit | Where-Object {$_}).Count -gt 1){
 throw 'Select one verification mode per run'
}
if(($VerifyRoutes -or $VerifySession -or $VerifyUv -or $VerifyShell -or $VerifyGuided -or $VerifyHistory -or $VerifyProject) -and !$SkipPublic){throw 'Routes, session, uv, shell, guided, history and project verification require -SkipPublic'}
$version=(Get-Content (Join-Path $PSScriptRoot '../package.json') -Raw|ConvertFrom-Json).version
$fixture=Join-Path $env:TEMP ('ft-smoke-'+[guid]::NewGuid())
$env:XDG_CONFIG_HOME=Join-Path $fixture '.config'
if($VerifyRoutes -or $VerifyUv -or $VerifySession -or $VerifyGit -or $VerifyGuided -or $VerifyProject){
 $env:XDG_CONFIG_HOME=$null
 foreach($key in (Get-ChildItem Env: | Where-Object { $_.Name -like 'GIT_*' })){Remove-Item -LiteralPath ('Env:' + $key.Name)}
}
$env:GIT_CONFIG_GLOBAL=$null
foreach($key in (Get-ChildItem Env: | Where-Object { $_.Name -match '^(GO(ENV|PROXY|PRIVATE|NOPROXY|NOSUMDB|INSECURE|AUTH|SUMDB|FLAGS|VCS|111MODULE)$|MAVEN_|GRADLE_|JAVA_OPTS$|JAVA_TOOL_OPTIONS$|JDK_JAVA_OPTIONS$|_JAVA_OPTIONS$|PIP_|UV_|PDM_|POETRY_|WIN_PD_OVERRIDE_|CONDA_|MAMBA|NUGET|ARTIFACTS_CREDENTIALPROVIDER_|VSS_NUGET_|RESTORE(SOURCES|CONFIGFILE|ADDITIONALPROJECTSOURCES)$|DOTNET_|PNPM_CONFIG_|BUN_CONFIG_|NPM_CONFIG_|(HTTP|HTTPS|ALL|NO)_PROXY$)' })) { Remove-Item -LiteralPath ('Env:' + $key.Name) }
$env:PIP_CONFIG_FILE=$null
$env:CONDARC=$null
$env:VIRTUAL_ENV=$null
$env:CONDA_PREFIX=$null
$env:PROGRAMDATA=Join-Path $fixture data
$env:YARN_RC_FILENAME=$null
$env:CARGO_HOME=Join-Path $fixture '.cargo'
$env:HOME=$fixture
$env:USERPROFILE=$fixture
$env:APPDATA=Join-Path $fixture 'roaming'
$env:LOCALAPPDATA=Join-Path $fixture 'local'
$env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $fixture 'webview'
$dir=Join-Path $env:APPDATA 'io.github.clash-verge-rev.clash-verge-rev'
New-Item -ItemType Directory -Force -Path (Join-Path $dir profiles),$env:LOCALAPPDATA | Out-Null
"[user]`n name = Test`n[http `"https://github.com/`"]`n proxy = http://127.0.0.1:40123" | Set-Content "$fixture/.gitconfig"
"current: A`nitems:`n- {uid: A, option: {rules: X}}`n- {uid: X, type: rules, file: X.yaml}" | Set-Content "$dir/profiles.yaml"
"prepend: []`nappend: []`ndelete: []" | Set-Content "$dir/profiles/X.yaml"
"mixed-port: 7897`nmode: rule`nproxy-groups:`n- name: Development`nrules:`n- MATCH,DIRECT" | Set-Content "$dir/clash-verge.yaml"
# In this fixture even an explicit npm test stops at session::find before any request.
$originalPath=$env:PATH
if($VerifyHistory){
 "registry=https://registry.npmjs.org/`nhttps-proxy=http://127.0.0.1:7897" | Set-Content "$fixture/.npmrc"
 $env:NODE_OPTIONS=$env:NODE_AUTH_TOKEN=$env:NPM_TOKEN=$null
 $env:PATH=Join-Path $env:ProgramFiles 'Git/cmd'
 if($env:PATH.Contains(';') -or !(Test-Path -LiteralPath "$env:PATH/git.exe") -or (Test-Path -LiteralPath "$env:PATH/node.exe")){throw 'Need a Git-only PATH for the history fixture'}
}
if($VerifyGuided){"[http `"https://gitlab.com/`"]`n proxy =" | Add-Content "$fixture/.gitconfig"}
if($VerifyRoutes -or $VerifySession -or $VerifyProject -or $VerifyHistory){New-Item -ItemType Directory -Path "$fixture/Desktop","$fixture/Documents"|Out-Null}
if($VerifyUv){
 New-Item -ItemType Directory -Path "$env:APPDATA/uv",$env:PROGRAMDATA | Out-Null
 $uvFile=Join-Path $env:APPDATA 'uv/uv.toml'
 $uvOriginal="# private-canary.invalid`r`n[[index]]`r`nurl = `"https://pypi.org/simple/`"`r`ndefault = true"
 [IO.File]::WriteAllText($uvFile,$uvOriginal)
}
if($VerifySession){
 $env:HTTPS_PROXY='http://127.0.0.1:40123'
 $env:NODE_OPTIONS=$env:NODE_PATH=$null
}
if($VerifyShell){
 $profileFile=Join-Path $fixture '.bashrc'
 [IO.File]::WriteAllText($profileFile,"# synthetic private-canary.invalid`n# >>> FuckTUN managed proxy >>>`nexport HTTP_PROXY='http://127.0.0.1:7897'`nexport HTTPS_PROXY='http://127.0.0.1:7897'`nexport ALL_PROXY='http://127.0.0.1:7897'`nexport NO_PROXY='localhost,127.0.0.1,::1'`n# <<< FuckTUN managed proxy <<<`n# keep without final newline")
}
$proc=Start-Process -FilePath (Resolve-Path -LiteralPath $Executable) -WindowStyle Hidden -PassThru
$env:PATH=$originalPath
try {
 Add-Type -AssemblyName UIAutomationClient
 Add-Type -AssemblyName UIAutomationTypes
 $deadline=(Get-Date).AddSeconds(25)
 do {
  Start-Sleep -Milliseconds 250
  $proc.Refresh()
  if($proc.HasExited){throw 'App closed during startup'}
 } while($proc.MainWindowHandle -eq 0 -and (Get-Date) -lt $deadline)
 if(!$proc.MainWindowHandle){throw 'No main window'}
 $uia=[System.Windows.Automation.AutomationElement]::FromHandle($proc.MainWindowHandle)
 function AllElements {$uia.FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition)}
 function Click([string]$title){
  $el=AllElements|Where-Object {$_.Current.Name -eq $title -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button}|Select-Object -First 1
  if(!$el){throw "Button not found: $title"}
  # WebView2 exposes aria-pressed filter buttons as Toggle, not Invoke.
  if($el.GetCurrentPropertyValue([System.Windows.Automation.AutomationElement]::IsTogglePatternAvailableProperty)){
   $el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle()
  } else {
   $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  }
  Start-Sleep -Milliseconds 650
 }
 function Capture([string]$name){
  if(!$CaptureDir){return}
  if(!$SkipPublic -or !($VerifyHistory -or $VerifyRoutes -or $VerifyGuided -or $VerifyProject -or $VerifyUv -or $VerifySession) -or $proc.HasExited -or !$proc.MainWindowHandle){throw 'Not a synthetic window'}
  if((AllElements).Current.Name -match 'private-canary|ft-smoke-|\b[a-z]:[\\/]'){throw 'Unexpected fixture disclosure'}
  Start-Sleep -Milliseconds 300
  if(!('Shot' -as [type])){

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class Shot {
 [DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr win,IntPtr hdc, uint flags);
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr win, out RECT rect);
 public struct RECT {public int Left,Top,Right,Bottom;}
}
"@
  }
$r=[Shot+RECT]::new()
$null=[Shot]::GetWindowRect($proc.MainWindowHandle,[ref]$r)
$img=[Drawing.Bitmap]::new(($r.Right-$r.Left),($r.Bottom-$r.Top))
$graphics=[Drawing.Graphics]::FromImage($img)
$dc=$graphics.GetHdc()
try {if(![Shot]::PrintWindow($proc.MainWindowHandle,$dc,2)){throw 'Capture failed'}} finally {$graphics.ReleaseHdc($dc);$graphics.Dispose()}
$img.Save((Join-Path $CaptureDir "$name.png"),[Drawing.Imaging.ImageFormat]::Png)
$img.Dispose()
 }
 function Save {Click '预览变更'; Click '授权以上范围';Click '确认写入'}
 do {
  Start-Sleep -Milliseconds 250
  $ready=AllElements|Where-Object {$_.Current.Name -eq 'http://127.0.0.1:40123'}
 } until($ready -or (Get-Date) -ge $deadline)
 if(!$ready){throw 'Fixture not active'}
 if(!(AllElements|Where-Object {$_.Current.Name -like "*v$version*"})){throw 'Unexpected app version'}
 # The initial UIA tree can appear before WebView2 dispatches its first Invoke.
 # Allow startup to settle once. Never automatically retry writes or benchmarks.
 Start-Sleep -Milliseconds 800
 $beforeClash=Get-Content "$dir/profiles/X.yaml" -Raw
 $before=Get-Content "$fixture/.gitconfig" -Raw
  function Expect([string]$name,[int]$count=1){
   $until=(Get-Date).AddSeconds(12)
   do {
    $found=@(AllElements|Where-Object {$_.Current.Name -eq $name}).Count
    if($found -eq $count){return}
    Start-Sleep -Milliseconds 200
   } while((Get-Date) -lt $until)
   throw "Evidence expected $name $count found $found"
  }
 if($VerifyRoutes -or $VerifyUv -or $VerifySession -or $VerifyShell -or $VerifyTools -or $VerifyGit -or $VerifyHistory -or $VerifyProject -or $VerifyGuided){
  if($VerifyRoutes){. (Join-Path $PSScriptRoot 'routes-smoke.ps1');return}
  if($VerifySession){. (Join-Path $PSScriptRoot 'session-smoke.ps1');return}
  if($VerifyUv){. (Join-Path $PSScriptRoot 'uv-smoke.ps1');return}
  if($VerifyShell){. (Join-Path $PSScriptRoot 'shell-smoke.ps1');return}
  if($VerifyGuided){. (Join-Path $PSScriptRoot 'guided-smoke.ps1');return}
  if($VerifyProject){
   . (Join-Path $PSScriptRoot 'project-smoke.ps1')
   return
  }
  if($VerifyHistory){
   . (Join-Path $PSScriptRoot 'picker-smoke.ps1')
   function ToggleHistory {
    $box=AllElements|Where-Object {$_.Current.ControlType -eq [System.Windows.Automation.ControlType]::CheckBox -and $_.Current.Name -eq '保存本地历史'}|Select-Object -First 1
    if(!$box){throw 'Missing history opt-in'}
    $box.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle()
   }
   Click '高级工具';Click '网络实验室';Expect '本地测速历史' 2;Expect '已关闭 · 0 条'
   Expect '检查仓库连接';Expect '4 组 × 1 轮 · 共 4 次';Capture 'lab-git'
   Click '浅克隆对照';Click 'GitHub';Expect '2 组 × 1 轮 · 共 2 次'
   Click '检查仓库连接';Click 'Git 对照'
   ToggleHistory;Expect '已开启 · 0 条';Expect '清空全部历史'
   Click '开发工具';Click '代理规则';Click '高级工具';Click '网络实验室';Expect '已开启 · 0 条'
   foreach($resource in @('pnpm','uv','Cargo')){
    Click $resource
    if(AllElements|Where-Object {$_.Current.Name -match '120 秒'}){throw 'Conflicting resource timeout'}
    if(!(AllElements|Where-Object {$_.Current.Name -match '仅用 Windows curl'})){throw 'Missing metadata-only warning'}
   }
   Click 'Claude Code';Click '官方基准';Expect '模拟升级'
   if(!(AllElements|Where-Object {$_.Current.Name -match '用户配置：代理 · 候选：直连'})){throw 'Missing scanned baseline'}
   $rounds=AllElements|Where-Object {$_.Current.Name -eq '轮数' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ComboBox}|Select-Object -First 1
   $expand=$rounds.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
   $expand.Expand()
   $until=(Get-Date).AddSeconds(5)
   do {
    Start-Sleep -Milliseconds 200
    $three=$rounds.FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition)|Where-Object {$_.Current.Name -eq '中位数 · 3 轮' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::ListItem}|Select-Object -First 1
   } until($three -or (Get-Date) -ge $until)
   if(!$three){throw 'No 3-round option'}
   $three.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
   Start-Sleep -Milliseconds 500
   if($expand.Current.ExpandCollapseState -eq 'Expanded'){$expand.Collapse()}
   Click '双源对照';Click '模拟升级';Expect '4 组 × 3 轮 · 共 12 次'
   if(AllElements|Where-Object {$_.Current.Name -match '当前源不可用'}){throw 'Dual experiment should not claim an unavailable registry'}
   if(!(AllElements|Where-Object {$_.Current.Name -eq '开始对照测速' -and !$_.Current.IsEnabled})){throw 'Upgrade budget not enforced'}
   Capture 'lab-npm'
   Click '隔离冷安装';Click '官方基准';Expect '2 组 × 3 轮 · 共 6 次'
   Expect '模拟升级';Click '开始对照测速';Expect '确认本次下载';Expect '已开启 · 0 条'
   Click '模拟升级';Expect '确认本次下载' 0;Click '隔离冷安装'
   Click '开始对照测速';Click '确认本次下载';Expect '已开启 · 2 条'
   Expect '成功 0 · 失败 6 · 未完成 0'
   if(!(AllElements|Where-Object {$_.Current.Name -match '未在 PATH 找到 Node.js / npm'})){throw 'Missing sanitized failure'}
   Expect '导出脱敏图表'
   if(AllElements|Where-Object {$_.Current.Name -match '预览优化建议'}){throw 'Suggested from failed samples'}
   $reportFolder=Join-Path $fixture 'lab-report'
   New-Item -ItemType Directory -Path $reportFolder -ErrorAction Stop | Out-Null
   PickFixture '导出脱敏图表' ''
   if(Get-ChildItem -LiteralPath $reportFolder){throw 'Cancelled export wrote a file'}
   PickFixture '导出脱敏图表' $reportFolder
   Expect '已导出 FuckTUN-lab.svg'
   $svg=Get-Content -LiteralPath (Join-Path $reportFolder 'FuckTUN-lab.svg') -Raw
   if($svg -match '7897|127\.0|ft-smoke|未在 PATH|registry\.|<script|[A-Za-z]:\\' -or $svg -notmatch 'Claude Code' -or ([regex]::Matches($svg,'0/3')).Count -ne 2){throw 'Unexpected report content'}
   SelectOption '查看环境趋势' '办公';Expect '这个环境暂无记录。'
   SelectOption '查看环境趋势' '所有环境'
   Click '清空本次记录';Expect '已开启 · 2 条'
   if(!(AllElements|Where-Object {$_.Current.Name -match '0/3 成功.*不计时'})){throw 'Missing incomplete group'}
   ToggleHistory; Expect '已关闭 · 2 条'
   Click '清空全部历史'; Expect '已关闭 · 0 条'
   ToggleHistory; Expect '已开启 · 0 条'
   ToggleHistory; Expect '已关闭 · 0 条'
   'Offline history opt-in smoke passed';return
  }
  if($VerifyGit){
   Expect '未设置 · 继承'
   Click '高级工具';Click '配置检查';Expect '未复核' 3;Click '工具复核';Expect '读回一致' 3
   Click '开发工具';Click '代理规则';Click '编辑';Save;Expect '已写入，文件回读一致。请在对应工具中核对生效范围。'
   Click '高级工具';Click '配置检查';Expect '未复核' 3;Click '工具复核';Expect '读回一致' 3
   Click '变更记录';Click '撤销';Click '确认撤销';Expect '已撤销，文件回读一致。'
   Click '高级工具';Click '配置检查';Expect '未复核' 3;Click '工具复核';Expect '读回一致' 3
   'Offline Git replay smoke passed';return
  }
  # The normal fixture sets XDG_CONFIG_HOME: Git stays blocked, npm can replay.
  Click '高级工具';Click '配置检查';Expect '未复核';Expect '已阻止' 2;Click '工具复核';Expect '读回一致'
  Click '开发工具';Click '代理规则';Click 'npm';Click '编辑';Save;Expect '已写入，文件回读一致。请在对应工具中核对生效范围。'
  Click '高级工具';Click '配置检查';Expect '未复核';Click '工具复核';Expect '读回一致'
  Click '变更记录';Click '撤销';Click '确认撤销';Expect '已撤销，文件回读一致。'
  Click '高级工具';Click '配置检查';Expect '未复核';Click '工具复核';Expect '读回一致'
  Click '重新扫描';Expect '已阻止' 2;Expect '未复核'
  Add-Content -LiteralPath "$fixture/.npmrc" -Value '; external'
  Click '工具复核';Expect '配置已变化，复核结果失效，请重新扫描。';Expect '未复核' 0
  Click '重新扫描';Expect '已阻止' 2;Expect '未复核'
  'Offline replay smoke passed';return
 }
 Click '开发工具';Click '代理规则';Click '编辑'; Save
 if((Get-Content "$fixture/.gitconfig" -Raw) -notmatch '127.0.0.1:7897'){throw 'Git write'}
 Click '高级工具'; Expect 'Clash 联动' 0
 Click '配置检查';Expect '检查所选站点';Expect '直连更快' 0;Expect '代理更快' 0
 Click '变更记录';Click '撤销';Click '确认撤销'
 if((Get-Content "$fixture/.gitconfig" -Raw) -ne $before){throw 'Git undo'}
 if((Get-Content "$dir/profiles/X.yaml" -Raw) -cne $beforeClash){throw 'Unexpected Clash change'}
 Click '开发工具';Click '代理规则';Click 'npm';Click '编辑';Save
 if((Get-Content "$fixture/.npmrc" -Raw) -notmatch 'https-proxy=http://127.0.0.1:7897'){throw 'npm write'}
 foreach($pair in @(@('pip',"$env:APPDATA/pip/pip.ini"),@('Conda',"$fixture/.condarc"),@('Cargo',"$fixture/.cargo/config.toml"),@('Yarn',"$fixture/.yarnrc.yml"))){
    Click $pair[0]; Click '编辑'; Save
    if((Get-Content $pair[1] -Raw) -notmatch 'http://127.0.0.1:7897'){throw "write: $($pair[0])"}
    Click '变更记录';Click '撤销';Click '确认撤销'
    if(Test-Path $pair[1]){throw "undo: $($pair[0])"}
    Click '开发工具';Click '代理规则'
 }
 $pnDir=Join-Path $env:XDG_CONFIG_HOME 'pnpm'
 New-Item -ItemType Directory -Force -Path $pnDir | Out-Null
 $pnFile=Join-Path $pnDir 'config.yaml'
 $bunFile=Join-Path $env:XDG_CONFIG_HOME '.bunfig.toml'
 'registry: https://registry.npmmirror.com/' |Set-Content $pnFile
 '[install]', 'registry = "https://registry.npmjs.org/"' |Set-Content $bunFile
 $uvFile=Join-Path $env:APPDATA 'uv/uv.toml'
 $pdmFile=Join-Path $env:LOCALAPPDATA 'pdm/pdm/config.toml'
 $poetryFile=Join-Path $env:APPDATA 'pypoetry/config.toml'
 $pythonFiles=@($uvFile,$pdmFile,$poetryFile)
 foreach($file in $pythonFiles){ New-Item -ItemType Directory -Force -Path (Split-Path $file) | Out-Null }
 '[[index]]','url="https://pypi.tuna.tsinghua.edu.cn/simple/"','default=true' |Set-Content $uvFile
 '[pypi]','url="https://pypi.org/simple/"' |Set-Content $pdmFile
 '[repositories.ftprivate]','url="https://ftprivate.invalid/"' |Set-Content $poetryFile
 $goFile=Join-Path $env:APPDATA 'go/env'
 $mvnFile=Join-Path $fixture '.m2/settings.xml'
 $gradleFile=Join-Path $fixture '.gradle/gradle.properties'
 $e3Files=@($goFile,$mvnFile,$gradleFile)
 foreach($file in $e3Files){ New-Item -ItemType Directory -Force -Path (Split-Path $file) | Out-Null }
 'GOPROXY=https://goproxy.cn,direct' |Set-Content $goFile
 '<settings><mirrors><mirror><id>ftprivate</id><url>https://maven.aliyun.com/repository/public</url><mirrorOf>central</mirrorOf></mirror></mirrors></settings>' |Set-Content $mvnFile
 'systemProp.https.proxyHost=127.0.0.1','systemProp.https.proxyPort=7897','systemProp.http.nonProxyHosts=*.ftprivate|localhost' |Set-Content $gradleFile
 $nugetFile=Join-Path $env:APPDATA 'NuGet/NuGet.Config'
 $mambaFile=Join-Path $fixture '.mambarc'
 New-Item -ItemType Directory -Force -Path (Split-Path $nugetFile) | Out-Null
 '<configuration><packageSources><clear/><add key="ftprivate" value="https://api.nuget.org/v3/index.json" protocolVersion="3" /></packageSources></configuration>'|Set-Content $nugetFile
 'channels: [https://repo.anaconda.com/pkgs/main/]'|Set-Content $mambaFile
 $e4Files=@($nugetFile,$mambaFile)
 $beforeE4=(Get-FileHash -LiteralPath $e4Files).Hash -join ','
 $beforeE3=(Get-FileHash -LiteralPath $e3Files).Hash -join ','
 $beforePython=(Get-FileHash -LiteralPath $pythonFiles).Hash -join ','
 Click '开发工具';Click '软件源中心'; Click '重新扫描'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 foreach($label in @('config.yaml','.bunfig.toml','pnpm 10 · 源候选','pnpm 11 / 12 · 源候选','Bun 1.5 · 源候选','与 npm 默认源不同。')){if($labels -notcontains $label){throw "Missing JS source: $label"}}
 # The Base fixture deliberately sets XDG_CONFIG_HOME. Do not present uv as writable.
 if($labels -contains '切换 uv 默认索引' -or $labels -contains '用户 uv.toml' -or !($labels -match '检测到工具环境变量，未跟随自定义配置路径')){throw 'uv override must protect the user config'}
 foreach($label in @('PDM 用户 config.toml','仅检测到发布配置','Poetry 项目安装源')){if($labels -notcontains $label){throw "Missing Python source: $label"}}
 foreach($label in @('用户 go/env','用户 settings.xml','用户 gradle.properties','https://goproxy.cn/','https://maven.aliyun.com/repository/public/','HTTPS 声明了本机代理及排除列表。')){if($labels -notcontains $label){throw "Missing E3 evidence: $label"}}
 if($labels -match 'ftprivate'){throw 'Private repository or exclusion exposed'}
 if(@($labels|Where-Object {$_ -eq '切换默认源'}).Count -ne 1){throw 'Duplicate registry writer'}
 if($labels -contains '保持当前源测速'){throw 'Cannot infer registry from default'}
 if(!(AllElements|Where-Object {$_.Current.Name -match 'registry.npmjs.org'})){throw 'Source Hub default npm'}
 if(@($labels|Where-Object {$_ -eq '独立 .mambarc'}).Count -ne 2){throw 'Mamba pair missing'}
 Click '工具能力'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 foreach($label in @('18 个工具','NuGet','.NET CLI','Mamba','Micromamba','浅克隆','冷安装 / 模拟升级','索引下载')){if($labels -notcontains $label){throw "Missing capability: $label"}}
 if(@($labels|Where-Object {$_ -eq '只读'}).Count -ne 11){throw 'Capability matrix does not match supported writers'}
 Click '.NET'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if($labels -notcontains '2 个工具' -or $labels -contains 'Mamba'){throw 'Capability group filter'}
 Click '返回软件源'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if(@($labels|Where-Object {$_ -eq 'https://api.nuget.org/v3/index.json'}).Count -ne 2 -or $labels -contains '切换默认源' -or $labels -match 'ftprivate'){throw 'Shared .NET group filter or redaction'}
 Click '需复核'
 if(!(AllElements |Where-Object {$_.Current.Name -eq '没有匹配的工具'})){throw 'Valid public NuGet should not require review'}
 Click '清除筛选'
 Click 'Go / JVM'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if($labels -notcontains '用户 go/env' -or $labels -contains '切换默认源' -or $labels -contains '用户 uv.toml'){throw 'Source group filter'}
 Click '全部工具'
 $original=Get-Content "$fixture/.npmrc" -Raw
 Click '切换默认源';Click '预览变更'
 if(!(AllElements|Where-Object {$_.Current.Name -match 'pnpm、Bun 的换源影响待核对'})){throw 'Implicit source must not imply sharing'}
 $external=$original+"`n# changed outside of FuckTUN`n"
 Set-Content -LiteralPath "$fixture/.npmrc" -Value $external -NoNewline
 Click '授权以上范围';Click '确认写入'
 if((Get-Content "$fixture/.npmrc" -Raw) -cne $external -or !(AllElements|Where-Object {$_.Current.Name -match '来源已变化'})){throw 'External changes must block npm source write'}
 Click '取消'
 Set-Content -LiteralPath "$fixture/.npmrc" -Value $original -NoNewline
 Click '重新扫描'; Click '切换默认源'; Save
 $mirror=Get-Content "$fixture/.npmrc" -Raw
 if(!$mirror.Contains($original) -or !$mirror.Contains('registry=https://registry.npmmirror.com/')){throw 'npm source switch'}
 if(!((AllElements).Current.Name -contains '镜像与代理并存，可能绕行。先比较同一源，再考虑排除。')){throw 'Missing registry and proxy summary'}
 Click '保持当前源测速';Click '模拟升级'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if(!($labels -match 'npmmirror 镜像') -or ($labels -match 'npm 官方源') -or !($labels -match '2.1.357 → 2.1.358')){throw 'Expected only mirror upgrade'}
 if((Get-Content "$fixture/.npmrc" -Raw) -cne $mirror){throw 'Bench modified user config'}
 Click '开发工具';Click '软件源中心'; Click '切换默认源'; Click '预览变更'
 if(!(AllElements|Where-Object {$_.Current.Name -match '项目可覆盖。上次扫描：换源可能影响 pnpm 10；pnpm 11/12、Bun 有独立配置'})){throw 'Route review masked registry sharing'}
 Click '返回编辑'; Click '取消'; Click '追加镜像直连'; Save
 $bypass=Get-Content "$fixture/.npmrc" -Raw
 if(!$bypass.Contains($mirror) -or !$bypass.Contains('noproxy=registry.npmmirror.com')){throw 'npm bypass'}
 Click '切换默认源'; Click '预览变更'
 if(!(AllElements|Where-Object {$_.Current.Name -match '换源可能影响 pnpm 10；pnpm 11/12、Bun 有独立配置。优先级和实际生效情况未知。'})){throw 'Mixed sharing impact not shown'}
 Click '返回编辑'; Click '取消'
 Click '变更记录';Click '撤销';Click '确认撤销';Click '撤销'
 if(!(AllElements|Where-Object {$_.Current.Name -match '恢复用户默认源也可能影响'})){throw 'Missing registry undo context'}
 Click '确认撤销'
 if((Get-Content "$fixture/.npmrc" -Raw) -cne $original){throw 'npm source undo'}
 if((Get-Content $pnFile) -ne 'registry: https://registry.npmmirror.com/' -or (Get-Content $bunFile -Raw) -notmatch 'registry.npmjs.org'){throw 'JS files changed'}
 '[install.scopes]', 'ftprivate="https://ftprivate.invalid/"' |Set-Content $bunFile
 'registry: https://ftprivate.invalid/'|Set-Content $pnFile
 Click '开发工具';Click '软件源中心'; Click '重新扫描'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if(($labels -match 'ftprivate') -or @($labels|Where-Object {$_ -eq '待核对'}).Count -lt 2){throw 'JS private source protection'}
 $pipFile=Join-Path $env:APPDATA 'pip/pip.ini'
 $condaFile=Join-Path $fixture '.condarc'
 $pipBefore="[global]`r`nindex-url = https://pypi.org/simple/`r`nproxy=http://127.0.0.1:7897`r`n"
 $condaBefore="channels:`n  - https://repo.anaconda.com/pkgs/main/`n"
 Set-Content -LiteralPath $pipFile -Value $pipBefore -NoNewline
 Set-Content -LiteralPath $condaFile -Value $condaBefore -NoNewline
 Click '开发工具';Click '软件源中心';Click '重新扫描'
 Click '切换全局索引';Save
 if((Get-Content $pipFile -Raw) -cne $pipBefore.Replace('pypi.org','pypi.tuna.tsinghua.edu.cn')){throw 'pip source switch'}
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if(@($labels|Where-Object {$_ -eq '多份配置'}).Count -ne 2 -or $labels -contains '独立 .mambarc'){throw 'Conda/Mamba conflict'}
 Click '切换 main 渠道'
 if(!(AllElements|Where-Object {$_.Current.Name -match 'Mamba 和 Micromamba'})){throw 'Missing shared config warning'}
 Save
 if((Get-Content $condaFile -Raw) -cne $condaBefore.Replace('repo.anaconda.com','mirrors.tuna.tsinghua.edu.cn/anaconda')){throw 'Conda main switch'}
 Click '变更记录';Click '撤销';Click '确认撤销';Click '撤销';Click '确认撤销'
 if((Get-Content $condaFile -Raw) -cne $condaBefore -or (Get-Content $pipFile -Raw) -cne $pipBefore){throw 'Python source undo'}
 if(((Get-FileHash -LiteralPath $pythonFiles).Hash -join ',') -ne $beforePython){throw 'Independent Python settings changed'}
 if(((Get-FileHash -LiteralPath $e3Files).Hash -join ',') -ne $beforeE3){throw 'Go or JVM files changed'}
 if(((Get-FileHash -LiteralPath $e4Files).Hash -join ',') -ne $beforeE4){throw 'Independent E4 files changed'}
 '<configuration><packageSources><add key="ftprivate" value="https://ftprivate.invalid/" /></packageSources></configuration>'|Set-Content $nugetFile
 Set-Content -LiteralPath $condaFile -Value '' -NoNewline
 'channels: [https://ftprivate.invalid/]'|Set-Content $mambaFile
 'GOPRIVATE=ftprivate.invalid' |Add-Content $goFile
 'systemProp.https.proxyPassword=ftprivate' |Add-Content $gradleFile
 '<settings><servers><server><password>ftprivate</password></server></servers></settings>' |Set-Content $mvnFile
 Click '开发工具';Click '软件源中心'; Click '重新扫描'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if($labels -match 'ftprivate|goproxy.cn|maven.aliyun.com|HTTPS 声明了本机代理及排除列表'){throw 'E3 private data or stale evidence'}
 if($labels -match 'api.nuget.org|独立 .mambarc'){throw 'E4 stale public data'}
 Click 'Python / Conda';Click '需复核'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if(@($labels|Where-Object {$_ -eq '.mambarc 待核对'}).Count -ne 2 -or $labels -match 'repo.anaconda.com|ftprivate'){throw 'Independent Mamba redaction'}
 Click '.NET'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if($labels -notcontains '2 个工具' -or $labels -match 'ftprivate'){throw 'Private .NET review or redaction'}
 Click '变更记录';Click '撤销';Click '确认撤销'
 if(Test-Path "$fixture/.npmrc"){throw 'npm proxy undo'}
 Click '高级工具';Click '工具清单'
 Expect '打开代理终端' 0
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 foreach($label in @('pdm','mamba','micromamba','mvn','gradle')){if($labels -cnotcontains $label){throw "Missing terminal tool: $label"}}
 Click '网络实验室'; Click 'Claude Code'
 if(!(AllElements|Where-Object {$_.Current.Name -eq '开始对照测速' -and !$_.Current.IsEnabled})){throw 'No silent fallback from current registry'}
 Click '隔离冷安装'; Click '双源对照'
 if(!(AllElements|Where-Object {$_.Current.Name -match 'npmmirror 镜像'})){throw 'Missing npm mirror comparison'}
 Click '官方基准'; Click 'pip';Click 'Conda'; Click 'Git 对照'
 if($SkipPublic){'Windows smoke passed (public cancellation step skipped)';return}
 Click '开始对照测速';Click '停止测速'
 Start-Sleep 1
 if(!(AllElements |Where-Object {$_.Current.Name -eq '已取消'})){throw 'Cancel'}
 'Windows smoke passed'
}
finally {if(!$proc.HasExited){Stop-Process -Id $proc.Id}}
