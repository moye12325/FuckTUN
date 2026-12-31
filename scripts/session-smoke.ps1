if(!$VerifySession -or !$SkipPublic -or !$fixture -or !$proc -or $env:APPDATA -ne (Join-Path $fixture 'roaming')){throw 'Use smoke.ps1 -SkipPublic -VerifySession'}
Click 'npm · 查看设置'; Expect '显示所有工具'; Expect 'pnpm 10 · 源候选' 0
Click '显示所有工具'; Expect '17 个工具'
Click '首页'; Click 'GitLab · 查看设置'; Expect 'gitlab.com'; Expect 'github.com' 0
Click '首页'; Click '只查站点响应'; Expect '检查所选站点'; Expect '检查六个站点' 0
Click '首页'; Click '只有 Agent 慢'; Expect '终端正常，只有 Agent 慢？'
Expect '只检查是否能找到命令，不启动程序，也不改变终端的代理。'
Expect '打开代理终端' 0
Expect '临时终端' 0
Expect 'cmd' 0
Expect 'mamba'
if($env:HTTPS_PROXY -ne 'http://127.0.0.1:40123'){throw 'Parent environment changed'}
'Offline inventory passed'
