# Run from a fresh pwsh process. All writes target disposable fixture files.
param([string]$Executable='src-tauri/target/release/fucktun.exe')
$ErrorActionPreference='Stop'
$fixture=Join-Path $env:TEMP ('ft-smoke-'+[guid]::NewGuid())
$env:XDG_CONFIG_HOME=Join-Path $fixture '.config'
$env:GIT_CONFIG_GLOBAL=$null
foreach($key in (Get-ChildItem Env: | Where-Object { $_.Name -match '^(PIP_|UV_|PDM_|POETRY_|WIN_PD_OVERRIDE_|CONDA_|PNPM_CONFIG_|BUN_CONFIG_|NPM_CONFIG_|(HTTP|HTTPS|ALL|NO)_PROXY$)' })) { [Environment]::SetEnvironmentVariable($key.Name,$null,'Process') }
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
$proc=Start-Process -FilePath (Resolve-Path -LiteralPath $Executable) -WindowStyle Hidden -PassThru
try {
 Add-Type -AssemblyName UIAutomationClient
 Add-Type -AssemblyName UIAutomationTypes
 Start-Sleep 3
 $proc.Refresh()
 $uia=[System.Windows.Automation.AutomationElement]::FromHandle($proc.MainWindowHandle)
 function AllElements {$uia.FindAll('Descendants',[System.Windows.Automation.Condition]::TrueCondition)}
 function Click([string]$title){
  $el=AllElements|Where-Object {$_.Current.Name -eq $title -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button}|Select-Object -First 1
  if(!$el){throw "Button not found: $title"}
  $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  Start-Sleep -Milliseconds 650
 }
 function Save {Click '预览变更'; Click '确认写入'}
 if(!(AllElements|Where-Object {$_.Current.Name -eq 'http://127.0.0.1:40123'})){throw 'Fixture not active'}
 $before=Get-Content "$fixture/.gitconfig" -Raw
 Click '编辑'; Save
 if((Get-Content "$fixture/.gitconfig" -Raw) -notmatch '127.0.0.1:7897'){throw 'Git write'}
 Click 'Clash 联动';Click 'github.com'
 Click 'Development'
 Save
 if((Get-Content "$dir/profiles/X.yaml" -Raw) -notmatch 'DOMAIN,github.com,Development'){throw 'Clash extension write'}
 Click '变更记录';Click '撤销';Click '确认撤销';Click '撤销';Click '确认撤销'
 if((Get-Content "$fixture/.gitconfig" -Raw) -ne $before){throw 'Git undo'}
 Click '代理规则';Click 'npm';Click '编辑';Save
 if((Get-Content "$fixture/.npmrc" -Raw) -notmatch 'https-proxy=http://127.0.0.1:7897'){throw 'npm write'}
 foreach($pair in @(@('pip',"$env:APPDATA/pip/pip.ini"),@('Conda',"$fixture/.condarc"),@('Cargo',"$fixture/.cargo/config.toml"),@('Yarn',"$fixture/.yarnrc.yml"))){
    Click $pair[0]; Click '编辑'; Save
    if((Get-Content $pair[1] -Raw) -notmatch 'http://127.0.0.1:7897'){throw "write: $($pair[0])"}
    Click '变更记录';Click '撤销';Click '确认撤销'
    if(Test-Path $pair[1]){throw "undo: $($pair[0])"}
    Click '代理规则'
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
 $beforePython=(Get-FileHash -LiteralPath $pythonFiles).Hash -join ','
 Click '软件源中心'; Click '重新扫描'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 foreach($label in @('config.yaml','.bunfig.toml','pnpm 10 · 源候选','pnpm 11 / 12 · 源候选','Bun 1.5 · 源候选','与 npm 默认源不同。')){if($labels -notcontains $label){throw "Missing JS source: $label"}}
 foreach($label in @('用户 uv.toml','PDM 用户 config.toml','仅检测到发布配置','Poetry 项目安装源')){if($labels -notcontains $label){throw "Missing Python source: $label"}}
 if($labels -match 'ftprivate'){throw 'Publication repository exposed'}
 if(@($labels|Where-Object {$_ -eq '切换默认源'}).Count -ne 1){throw 'Duplicate registry writer'}
 if(!(AllElements|Where-Object {$_.Current.Name -match 'registry.npmjs.org'})){throw 'Source Hub default npm'}
 $original=Get-Content "$fixture/.npmrc" -Raw
 Click '切换默认源';Click '预览变更'
 $external=$original+"`n# changed outside of FuckTUN`n"
 Set-Content -LiteralPath "$fixture/.npmrc" -Value $external -NoNewline
 Click '确认写入'
 if((Get-Content "$fixture/.npmrc" -Raw) -cne $external -or !(AllElements|Where-Object {$_.Current.Name -match '来源已变化'})){throw 'External changes must block npm source write'}
 Click '取消'
 Set-Content -LiteralPath "$fixture/.npmrc" -Value $original -NoNewline
 Click '重新扫描'; Click '切换默认源'; Save
 $mirror=Get-Content "$fixture/.npmrc" -Raw
 if(!$mirror.Contains($original) -or !$mirror.Contains('registry=https://registry.npmmirror.com/')){throw 'npm source switch'}
 Click '追加镜像直连'; Save
 $bypass=Get-Content "$fixture/.npmrc" -Raw
 if(!$bypass.Contains($mirror) -or !$bypass.Contains('noproxy=registry.npmmirror.com')){throw 'npm bypass'}
 Click '变更记录';Click '撤销';Click '确认撤销';Click '撤销';Click '确认撤销'
 if((Get-Content "$fixture/.npmrc" -Raw) -cne $original){throw 'npm source undo'}
 if((Get-Content $pnFile) -ne 'registry: https://registry.npmmirror.com/' -or (Get-Content $bunFile -Raw) -notmatch 'registry.npmjs.org'){throw 'JS files changed'}
 '[install.scopes]', 'ftprivate="https://ftprivate.invalid/"' |Set-Content $bunFile
 'registry: https://ftprivate.invalid/'|Set-Content $pnFile
 Click '软件源中心'; Click '重新扫描'
 $labels=AllElements | ForEach-Object {$_.Current.Name}
 if(($labels -match 'ftprivate') -or @($labels|Where-Object {$_ -eq '待核对'}).Count -lt 2){throw 'JS private source protection'}
 $pipFile=Join-Path $env:APPDATA 'pip/pip.ini'
 $condaFile=Join-Path $fixture '.condarc'
 $pipBefore="[global]`r`nindex-url = https://pypi.org/simple/`r`nproxy=http://127.0.0.1:7897`r`n"
 $condaBefore="channels:`n  - https://repo.anaconda.com/pkgs/main/`n"
 Set-Content -LiteralPath $pipFile -Value $pipBefore -NoNewline
 Set-Content -LiteralPath $condaFile -Value $condaBefore -NoNewline
 Click '软件源中心';Click '重新扫描'
 Click '切换全局索引';Save
 if((Get-Content $pipFile -Raw) -cne $pipBefore.Replace('pypi.org','pypi.tuna.tsinghua.edu.cn')){throw 'pip source switch'}
 Click '切换 main 渠道';Save
 if((Get-Content $condaFile -Raw) -cne $condaBefore.Replace('repo.anaconda.com','mirrors.tuna.tsinghua.edu.cn/anaconda')){throw 'Conda main switch'}
 Click '变更记录';Click '撤销';Click '确认撤销';Click '撤销';Click '确认撤销'
 if((Get-Content $condaFile -Raw) -cne $condaBefore -or (Get-Content $pipFile -Raw) -cne $pipBefore){throw 'Python source undo'}
 if(((Get-FileHash -LiteralPath $pythonFiles).Hash -join ',') -ne $beforePython){throw 'Independent Python settings changed'}
 Click '临时终端'
 if(!(AllElements|Where-Object {$_.Current.Name -eq '打开代理终端'})){throw 'Terminal'}
 Click '网络实验室'; Click 'Claude Code'; Click '双源对照'
 if(!(AllElements|Where-Object {$_.Current.Name -match 'npmmirror 镜像'})){throw 'Missing npm mirror comparison'}
 Click '官方基准'; Click 'pip';Click 'Conda'; Click 'Git 对照';Click '开始对照测速';Click '停止测速'
 Start-Sleep 1
 if(!(AllElements |Where-Object {$_.Current.Name -eq '已取消'})){throw 'Cancel'}
 'Windows smoke passed'
} catch {AllElements|ForEach-Object {$_.Current.Name}|Where-Object {$_}|Select-Object -Last 20; throw}
finally {if(!$proc.HasExited){Stop-Process -Id $proc.Id}}
