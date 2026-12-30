param([Parameter(Mandatory)][string]$Fixture)
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot 'desktop-suite.psm1') -Force
$cases=@(Get-DesktopCases)
foreach($scenario in 'success','marker','exit','exception'){
 $dir=Join-Path $Fixture $scenario
 $script:calls=0
 $script:scenario=$scenario
 $worker={param($case,$log)
  $script:calls++
  if($script:scenario -eq 'exception'){throw 'Synthetic worker exception'}
  $message=if($script:scenario -eq 'marker'){'A different scenario passed'}else{$case.marker}
  $message|Set-Content -LiteralPath $log
  if($script:scenario -eq 'exit'){return 23}
  return 0
 }
 $failed=$false
 try {Invoke-DesktopCases -OutputDir $dir -ApplicationSha256 ('a'*64) -InvokeCase $worker|Out-Null}catch{$failed=$true}
 $summary=Get-Content -LiteralPath (Join-Path $dir 'summary.json') -Raw|ConvertFrom-Json
 if($summary.applicationSha256 -cne ('a'*64)){throw 'Missing application identity'}
 if($summary.cases.Count -ne 9){throw 'Incomplete result manifest'}
 if($scenario -eq 'success'){
  if($failed -or $script:calls -ne 9 -or $summary.status -ne 'passed' -or @($summary.cases|Where-Object status -ne 'passed').Count){throw 'Success not recorded'}
 }else{
  if(!$failed -or $script:calls -ne 1 -or $summary.status -ne 'failed' -or $summary.cases[0].status -ne 'failed' -or @($summary.cases|Where-Object status -eq 'not-run').Count -ne 8){throw "Failure incorrectly handled: $scenario"}
 }
}
$existing=Join-Path $Fixture 'success'
$old=(Get-FileHash -LiteralPath (Join-Path $existing 'summary.json')).Hash
$script:calls=0
$rejected=$false
try{Invoke-DesktopCases -OutputDir $existing -ApplicationSha256 ('a'*64) -InvokeCase { $script:calls++;return 0 }|Out-Null}catch{$rejected=$true}
if(!$rejected -or $script:calls -or (Get-FileHash -LiteralPath (Join-Path $existing 'summary.json')).Hash -ne $old){throw 'Overwrote previous evidence'}
'Desktop suite contract passed: success, wrong marker, nonzero exit, exception, existing output'
