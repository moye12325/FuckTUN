# PowerShell 7, -NoProfile. Only the explicitly supplied, pinned Node runs.
param([string] $NodeExe)
$ErrorActionPreference = 'Stop'

function Assert-LocalFile([string] $File) {
    if ($File -notmatch '^[a-z]:\\' -or $File.Substring(3) -match '[:/*?]' -or
        [IO.Path]::GetFullPath($File) -cne $File) { throw 'path' }
    $root = $File.Substring(0, 3)
    if ([IO.DriveInfo]::new($root).DriveType -ne 'Fixed') { throw 'drive' }
    $path = $root
    foreach ($part in $File.Substring(3).Split('\')) {
        if (!$part -or $part -match '[. ]$') { throw 'part' }
        $path = [IO.Path]::Combine($path, $part)
        if ([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint) { throw 'redirect' }
    }
    if (![IO.File]::Exists($File)) { throw 'file' }
}

try {
    if (!$IsWindows -or $PSVersionTable.PSVersion.Major -ne 7 -or $args.Count -or !$NodeExe -or
        [IO.Path]::GetFileName($NodeExe) -ine 'node.exe') { throw 'prerequisites' }
    Assert-LocalFile $NodeExe
    if ((Get-FileHash -LiteralPath $NodeExe -Algorithm SHA256).Hash -cne
        '780F44F2C53C108BAE261ADA21A525B4BFE733C020AC85E41BFE94479090AC9B') { throw 'node' }
    $inputs = 'replay.mjs', 'regression.mjs', 'observations.txt'
    foreach ($file in $inputs) { Assert-LocalFile ([IO.Path]::Combine($PSScriptRoot, $file)) }

    if ([IO.FileInfo]::new([IO.Path]::Combine($PSScriptRoot, 'observations.txt')).Length -gt 8192) { throw 'size' }
    $start = [Diagnostics.ProcessStartInfo]::new($NodeExe)
    $start.UseShellExecute = $false
    $start.WorkingDirectory = $PSScriptRoot
    $start.Environment.Clear()
    $start.Environment['SystemRoot'] = [Environment]::GetFolderPath('Windows')
    $start.Environment['NODE_DISABLE_COMPILE_CACHE'] = '1'
    foreach ($key in 'TEMP','TMP','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','XDG_CONFIG_HOME') {
        $start.Environment[$key] = $PSScriptRoot
    }
    foreach ($flag in '--no-global-search-paths','--no-addons','--permission') { $start.ArgumentList.Add($flag) }
    foreach ($file in $inputs) { $start.ArgumentList.Add("--allow-fs-read=$file") }
    $start.ArgumentList.Add('replay.mjs')
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $child = [Diagnostics.Process]::Start($start)
    try {
        $out = $child.StandardOutput.ReadToEndAsync()
        $err = $child.StandardError.ReadToEndAsync()
        if (!$child.WaitForExit(10000)) { $child.Kill(); throw 'timeout' }
        $report = $out.GetAwaiter().GetResult()
        if ($err.GetAwaiter().GetResult().Length -or $report.Length -gt 8192) { throw 'output' }
        if ($child.ExitCode -eq 1) { Write-Output 'FAIL offline regression'; exit 1 }
        if ($child.ExitCode -or $report.Replace("`r`n", "`n") -cnotmatch
            '\n1\.\.8\n# tests 8\n# suites 0\n# pass 8\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms [0-9.]+\n\z') {
            throw 'incomplete'
        }
    } finally { $child.Dispose() }
    Write-Output 'PASS replay tests=8 scenarios=12 round-trips=2 live-queries=0'
    exit 0
} catch {
    Write-Output 'STOP prerequisites, isolation or incomplete report'
    exit 2
}
