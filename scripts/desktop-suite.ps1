# Run from a fresh pwsh. Without -Run this only prints the offline scenario catalog.
[CmdletBinding()]
param([switch]$Run,[switch]$SkipPublic,[string]$Executable,[string]$OutputDir)
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot 'desktop-suite.psm1') -Force
if(!$Run){
 if($SkipPublic -or $Executable -or $OutputDir){throw 'Specify -Run to execute desktop verification'}
 @(Get-DesktopCases)|ConvertTo-Json -Depth 5
 return
}
if(!$SkipPublic){throw 'Desktop verification requires -SkipPublic'}
if(!$Executable -or !$OutputDir){throw 'Desktop verification requires -Executable and -OutputDir'}
if(!(Test-Path -LiteralPath $Executable -PathType Leaf)){throw 'Application file not found'}
if(!$IsWindows){throw 'Desktop verification requires an interactive Windows session'}
$exe=(Get-Item -LiteralPath $Executable).FullName
if([IO.Path]::GetExtension($exe) -ine '.exe'){throw 'Expected a Windows application .exe file'}
$smoke=Join-Path $PSScriptRoot 'smoke.ps1'
$pwsh=Join-Path $PSHOME 'pwsh.exe'
# Each worker inherits only this harness environment; smoke.ps1 isolates HOME,
# AppData and WebView2 before launching its own synthetic application process.
$applicationSha256=(Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
Invoke-DesktopCases -OutputDir $OutputDir -ApplicationSha256 $applicationSha256 -InvokeCase {
 param($case,$log)
 $caseArgs=$case.arguments
 & $pwsh -NoProfile -File $smoke -Executable $exe @caseArgs *> $log
 return $LASTEXITCODE
}
