# Shared scenario catalog and fail-closed result recording. No application or network is
# started by importing this module. The CLI supplies the isolated smoke worker.
Set-StrictMode -Version Latest

function Get-DesktopCases {
 [CmdletBinding()]
 param()
 @(
  [pscustomobject]@{name='Guided';arguments=@('-SkipPublic','-VerifyGuided');marker='Offline guided Git passed (preview, apply, GitLab, replay, close reminder, undo, external edits)'}
  [pscustomobject]@{name='Cancel';arguments=@('-SkipPublic','-VerifyGuided','-GuidedCase','Cancel');marker='Offline guided cancel passed (clean exit, original bytes)'}
  [pscustomobject]@{name='Confirm';arguments=@('-SkipPublic','-VerifyGuided','-GuidedCase','Confirm');marker='Offline guided confirm passed (disable, duplicate prevention, rescan, explicit exit)'}
  [pscustomobject]@{name='Project';arguments=@('-SkipPublic','-VerifyProject');marker='Offline project diagnostics passed (A/B, Git-only, protected origin, cancel, clear, protected, invalid, English, hashes)'}
  [pscustomobject]@{name='Git';arguments=@('-SkipPublic','-VerifyGit');marker='Offline Git replay smoke passed'}
  [pscustomobject]@{name='Tools';arguments=@('-SkipPublic','-VerifyTools');marker='Offline replay smoke passed'}
  [pscustomobject]@{name='History';arguments=@('-SkipPublic','-VerifyHistory');marker='Offline history opt-in smoke passed'}
  [pscustomobject]@{name='Base';arguments=@('-SkipPublic');marker='Windows smoke passed (public cancellation step skipped)'}
  [pscustomobject]@{name='Shell';arguments=@('-SkipPublic','-VerifyShell');marker='Offline shell passed (Git Bash, preview, removal, byte undo, external edit)'}
 )
}

function Invoke-DesktopCases {
 [CmdletBinding()]
 param(
  [Parameter(Mandatory)][string]$OutputDir,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{64}$')][string]$ApplicationSha256,
  [Parameter(Mandatory)][scriptblock]$InvokeCase
 )
 $ErrorActionPreference='Stop'
 # Never append to or overwrite earlier evidence, even when it failed.
 if(Test-Path -LiteralPath $OutputDir){throw 'OutputDir already exists; choose a new directory'}
 $directory=New-Item -ItemType Directory -Path $OutputDir -ErrorAction Stop
 $summaryFile=Join-Path $directory.FullName 'summary.json'
 $cases=@(Get-DesktopCases)
 $summary=[ordered]@{
  schemaVersion=1
  applicationSha256=$ApplicationSha256
  status='running'
  startedAt=[DateTime]::UtcNow.ToString('o')
  completedAt=$null
  cases=@($cases|ForEach-Object {
   [ordered]@{name=$_.name;status='not-run';exitCode=$null;markerMatched=$false;errorKind=$null;log="$($_.name).log"}
  })
 }
 $summary|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $summaryFile -Encoding utf8
 try {
  for($i=0;$i -lt $cases.Count;$i++){
   $case=$cases[$i]
   $entry=$summary.cases[$i]
   $entry.status='running'
   $summary|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $summaryFile -Encoding utf8
   $log=Join-Path $directory.FullName $entry.log
   try {
    $entry.exitCode=& $InvokeCase $case $log
    # An exact standalone marker is required; a default/different scenario cannot pass.
    $entry.markerMatched=(Test-Path -LiteralPath $log -PathType Leaf) -and @(Get-Content -LiteralPath $log).Contains($case.marker)
    if($entry.exitCode -ne 0 -or !$entry.markerMatched){
     $entry.errorKind=if($entry.exitCode -ne 0){'exit-code'}else{'marker-mismatch'}
     throw "Desktop case $($case.name) failed; inspect $($entry.log)"
    }
    $entry.status='passed'
    Write-Host "$($case.name): passed"
   } catch {
    $entry.status='failed'
    if(!$entry.errorKind){$entry.errorKind='worker-error'}
    throw
   }
  }
  $summary.status='passed'
 } finally {
  if($summary.status -ne 'passed'){$summary.status='failed'}
  $summary.completedAt=[DateTime]::UtcNow.ToString('o')
  $summary|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $summaryFile -Encoding utf8
 }
 return $summaryFile
}

Export-ModuleMember -Function Get-DesktopCases,Invoke-DesktopCases
