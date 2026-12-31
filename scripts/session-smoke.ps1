if(!$VerifySession -or !$SkipPublic -or !$fixture -or !$proc -or $env:APPDATA -ne (Join-Path $fixture 'roaming')){throw 'Use smoke.ps1 -SkipPublic -VerifySession'}
Click '高级工具'; Click '工具清单'
Expect '只检查是否能找到命令，不启动程序，也不改变终端的代理。'
Expect '打开代理终端' 0
Expect '临时终端' 0
Expect 'cmd' 0
Expect 'mamba'
if($env:HTTPS_PROXY -ne 'http://127.0.0.1:40123'){throw 'Parent environment changed'}
'Offline inventory passed'
