# Exercise native .txt import, local storage and Git independently. Never print a path or host.
if(!$VerifyRoutes -or !$SkipPublic -or !$fixture -or !$proc -or $env:USERPROFILE -ne $fixture){throw 'Use smoke.ps1 -SkipPublic -VerifyRoutes'}
. (Join-Path $PSScriptRoot 'picker-smoke.ps1')
$inputFile=Join-Path $fixture 'private-canary.txt'
$store=Join-Path $fixture '.fucktun-direct-v1'
$gitFile=Join-Path $fixture '.gitconfig'
$initial=(Get-FileHash -LiteralPath $gitFile).Hash
$hosts="one.private-canary.invalid`ntwo.private-canary.invalid`n"
[IO.File]::WriteAllText($inputFile,$hosts)
function RoutesPrivate {
 if((AllElements).Current.Name -match 'private-canary|ft-smoke-'){throw 'Route value disclosed'}
}
function UndoRoute {
 Click '撤销';Click '确认撤销'
 Expect '已撤销，文件回读一致。'
 RoutesPrivate
}
Click '开发工具';Click '代理规则'
function OpenRoutes {
 if((AllElements).Current.Name -contains '导入 .txt'){return}
 $summary=AllElements | Where-Object {$_.Current.Name -like '自定义直连清单*'}|Select-Object -First 1
 if(!$summary){throw 'Missing routes summary'}
 $summary.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
 Expect '导入 .txt'
}
OpenRoutes
PickFixture '导入 .txt' ''
Expect '首页';Expect '保存直连清单' 0
OpenRoutes
PickFixture '导入 .txt' $inputFile
Expect '保存直连清单';RoutesPrivate
Click '保存直连清单';Expect '清单：0 → 2 项';RoutesPrivate
if((Test-Path -LiteralPath $store) -or (Get-FileHash -LiteralPath $gitFile).Hash -ne $initial){throw 'Import or preview changed files'}
Click '授权以上范围';Click '确认写入';Expect '清空本地清单';RoutesPrivate
if([IO.File]::ReadAllText($store) -cne "# FuckTUN direct v1`n$hosts" -or (Get-FileHash -LiteralPath $gitFile).Hash -ne $initial){throw 'Saving must only change the local list'}
$saved=(Get-FileHash -LiteralPath $store).Hash
SelectOption '清单行号' '#2'
SelectOption '选择写入目标' 'Git HTTPS'
Click '预览直连规则';Expect 'Git HTTPS · #2 → 禁用 Git 代理（空值）';RoutesPrivate
if((Get-FileHash -LiteralPath $gitFile).Hash -ne $initial){throw 'Git preview modified file'}
Capture '04-direct'
Click '授权以上范围';Click '确认写入';RoutesPrivate
$edited=[IO.File]::ReadAllText($gitFile)
if(!$edited.StartsWith($before) -or $edited -notmatch '\[http "https://two\.private-canary\.invalid/"\]\r?\n\s+proxy =\r?\n$' -or $edited.Contains('one.private-canary')){throw 'Unexpected Git rule'}
Click '清空本地清单';Click '授权以上范围';Click '确认写入';RoutesPrivate
if([IO.File]::ReadAllText($store) -cne "# FuckTUN direct v1`n" -or [IO.File]::ReadAllText($gitFile) -cne $edited){throw 'Clear must not remove Git rule'}
Click '变更记录';UndoRoute
if((Get-FileHash -LiteralPath $store).Hash -ne $saved){throw 'Clear undo'}
UndoRoute
if((Get-FileHash -LiteralPath $gitFile).Hash -ne $initial){throw 'Git bytes not restored'}
UndoRoute
if((Test-Path -LiteralPath $store) -or [IO.File]::ReadAllText($inputFile) -cne $hosts){throw 'Save undo or original input'}
'Offline routes passed (cancel, import, storage, Git, clear, three undos, privacy)'
