# Run with pwsh -NoProfile. Clear before Node starts (including NODE_OPTIONS).
$ErrorActionPreference = 'Stop'
$start = [Diagnostics.ProcessStartInfo]::new()
$start.FileName = 'C:\Program Files\nodejs\node.exe'
$start.UseShellExecute = $false
$start.WorkingDirectory = $PSScriptRoot
$start.Environment.Clear()
$start.Environment['SystemRoot'] = 'C:\Windows'
$start.Environment['TEMP'] = $PSScriptRoot
$start.Environment['TMP'] = $PSScriptRoot
$start.Environment['HOME'] = $PSScriptRoot
$start.Environment['USERPROFILE'] = $PSScriptRoot
$start.ArgumentList.Add('--no-global-search-paths')
$start.ArgumentList.Add('probe.mjs')
$proc = [Diagnostics.Process]::Start($start)
$proc.WaitForExit()
exit $proc.ExitCode
