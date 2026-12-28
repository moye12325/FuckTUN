# Windows x64, PowerShell 7.4+. Invoke with -NoProfile -NonInteractive -File.
# No PATH discovery, dependency resolution, Cargo, installation, or raw diagnostics.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$phase = 'inputs'
$work = $null
$lock = $null
$failed = $false

function Check-Local([string]$path, [bool]$directory) {
    # Reject UNC, device paths, drive-relative paths, ADS, PATH injection and redirection.
    if ($path -notmatch '^[a-z]:\\' -or $path.Substring(3) -match '[/:*?<>|";\x00-\x1f]' -or
        [IO.Path]::GetFullPath($path) -cne $path) { throw 'path' }
    $at = $path.Substring(0, 3)
    if ([IO.DriveInfo]::new($at).DriveType -ne [IO.DriveType]::Fixed) { throw 'drive' }
    foreach ($part in $path.Substring(3).Split('\')) {
        if (!$part -or $part -match '[. ]$|^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)') { throw 'part' }
        $at = [IO.Path]::Combine($at, $part)
        $attrs = [IO.File]::GetAttributes($at)
        if ($attrs -band [IO.FileAttributes]::ReparsePoint) { throw 'redirect' }
    }
    if ([bool]($attrs -band [IO.FileAttributes]::Directory) -ne $directory) { throw 'type' }
}

function Slice([string]$from, [string]$to) {
    $cmp = [StringComparison]::Ordinal
    $i = $src.IndexOf($from, $cmp)
    $j = $src.IndexOf($to, $i, $cmp)
    if ($i -lt 0 -or $j -le $i -or $i -ne $src.LastIndexOf($from, $cmp)) { throw 'source' }
    $src.Substring($i, $j - $i)
}

function Invoke-Sealed([string]$exe, [string[]]$argv, [bool]$compile) {
    $s = [Diagnostics.ProcessStartInfo]::new($exe)
    $s.WorkingDirectory = $work
    $s.UseShellExecute = $false
    $s.CreateNoWindow = $true
    $s.RedirectStandardInput = $true
    $s.RedirectStandardOutput = $true
    $s.RedirectStandardError = $true
    $s.Environment.Clear()
    $s.Environment['SystemRoot'] = [IO.Path]::GetDirectoryName($system)
    $s.Environment['PATH'] = $system
    foreach ($k in 'HOME','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMDATA','TEMP','TMP','TMPDIR') {
        $s.Environment[$k] = $work
    }
    if ($compile) {
        $s.Environment['PATH'] = "$rustBin;$gccBin;$system"
        $s.Environment['UV_LAB_ROOT'] = $work
        $s.Environment['UV_LAB_PATH'] = $system
        $s.Environment['UV_TEST_BINARY'] = $p.Uv
    }
    foreach ($arg in $argv) { $s.ArgumentList.Add($arg) }
    $proc = [Diagnostics.Process]::Start($s)
    try {
        $proc.StandardInput.Close()
        $out = [char[]]::new(8193)
        $err = [char[]]::new(8193)
        $stdout = $proc.StandardOutput.ReadBlockAsync($out, 0, $out.Length)
        $stderr = $proc.StandardError.ReadBlockAsync($err, 0, $err.Length)
        $timer = [Diagnostics.Stopwatch]::StartNew()
        while (!$proc.WaitForExit(100)) {
            if ($timer.Elapsed.TotalSeconds -gt 135 -or
                ($stdout.IsCompleted -and $stdout.Result -ge $out.Length) -or
                ($stderr.IsCompleted -and $stderr.Result -ge $err.Length)) { throw 'limit' }
        }
        if (!$stdout.Wait(1500) -or !$stderr.Wait(1500) -or $proc.ExitCode -ne 0 -or
            $stderr.Result -ne 0 -or $stdout.Result -ge $out.Length) { throw 'child' }
        if ($compile) {
            if ($stdout.Result -ne 0) { throw 'compiler output' }
        } else {
            $report = [string]::new($out, 0, $stdout.Result)
            if ($report -cnotmatch '(?m)^test real_cli_with_product_change_and_negative_controls \.\.\. ok\r?$' -or
                $report -cnotmatch '(?m)^test runtime_is_sealed_before_file_io \.\.\. ok\r?$' -or
                $report -cnotmatch '(?m)^test change_validation_preserves_the_synthetic_file \.\.\. ok\r?$' -or
                $report -cnotmatch '(?m)^test result: ok\. 14 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out;') {
                throw 'incomplete'
            }
        }
    } finally {
        if (!$proc.HasExited) { $proc.Kill($true); $proc.WaitForExit() }
        $proc.Dispose()
    }
}

try {
    if (!$IsWindows -or ![Environment]::Is64BitProcess -or $PSVersionTable.PSVersion -lt [version]'7.4') { throw 'platform' }
    $keys = 'RepoRoot','ScratchParent','Uv','Rustc','Gcc','TempfileRlib'
    if ($args.Count -ne 2 * $keys.Count) { throw 'arguments' }
    $p = @{}
    for ($i=0; $i -lt $args.Count; $i+=2) {
        $key = [string]$args[$i]
        if (!$key.StartsWith('-') -or $key.Substring(1) -notin $keys) { throw 'key' }
        $p.Add($key.Substring(1), [string]$args[$i+1])
    }
    foreach ($key in $keys) { Check-Local $p[$key] ($key -in 'RepoRoot','ScratchParent') }
    foreach ($key in 'Uv','Rustc','Gcc') {
        if ([IO.Path]::GetFileName($p[$key]) -ine "$key.exe") { throw 'tool' }
    }
    if ([IO.Path]::GetFileName($p.TempfileRlib) -notmatch '^libtempfile(-[a-z0-9_]+)?\.rlib$') { throw 'rlib' }
    if ([IO.Directory]::GetFileSystemEntries($p.ScratchParent).Length) { throw 'not empty' }
    $system = [Environment]::SystemDirectory
    $rustBin = [IO.Path]::GetDirectoryName($p.Rustc)
    $gccBin = [IO.Path]::GetDirectoryName($p.Gcc)
    $deps = [IO.Path]::GetDirectoryName($p.TempfileRlib)
    Check-Local $system $true
    Check-Local ([IO.Path]::Combine([IO.Path]::GetDirectoryName($rustBin),'lib\rustlib\x86_64-pc-windows-gnu\lib')) $true
    foreach ($name in 'suite.rs','uv.rs','kernel.rs') { Check-Local "$PSScriptRoot\$name" $false }

    $phase = 'uv-pin'
    # Keep the verified file open without write/delete sharing for the duration of this run.
    $lock = [IO.File]::Open($p.Uv, 'Open', 'Read', 'Read')
    $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($lock))
    if ($hash -cne '69A60E42E824019A3E97577670E58F76652ED98F0B16F75EC46981012459929E') { throw 'uv' }

    $phase = 'change-pin'
    $config = [IO.Path]::Combine($p.RepoRoot,'src-tauri\src\config.rs')
    Check-Local $config $false
    if ([IO.FileInfo]::new($config).Length -gt 1048576) { throw 'size' }
    $utf8 = [Text.UTF8Encoding]::new($false,$true)
    $src = $utf8.GetString([IO.File]::ReadAllBytes($config)).Replace("`r`n","`n")
    $body = (Slice 'pub fn read(path: &Path)' 'fn safe_proxy(') + (Slice 'pub struct Change {' '#[derive(Serialize, Clone)]')
    # f935ea700a353be37bd7f9cfc8498cc6e4cb8cd8: read + Change including validate().
    $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($utf8.GetBytes($body)))
    if ($hash -cne '6F22F6A6A2E386A5FADE06542FCBEE3FC236CEB12887ECCE0C86519DC74790A8') { throw 'change' }

    $phase = 'workspace'
    $new = [IO.Path]::Combine($p.ScratchParent, 'uv-lab-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $new -ErrorAction Stop | Out-Null
    $work = $new
    Check-Local $work $true
    [IO.File]::WriteAllText("$work\change.rs", $body, $utf8)
    $phase = 'compile'
    Invoke-Sealed $p.Rustc @('--edition=2021','--test',"$PSScriptRoot\suite.rs",'-L',"dependency=$deps",
        '--extern',"tempfile=$($p.TempfileRlib)",'-C',"linker=$($p.Gcc)",'-o','suite.exe') $true
    $phase = 'suite'
    Check-Local "$work\suite.exe" $false
    Invoke-Sealed "$work\suite.exe" @('--test-threads=1') $false
} catch {
    $failed = $true
} finally {
    try {
        if ($null -ne $lock) { $lock.Dispose() }
        if ($null -ne $work) {
            Check-Local $work $true
            if ([IO.Path]::GetDirectoryName($work) -cne $p.ScratchParent -or
                [IO.Path]::GetFileName($work) -cnotmatch '^uv-lab-[a-f0-9]{32}$') { throw 'unsafe' }
            foreach ($name in 'suite.exe','suite.pdb','change.rs') {
                $file = [IO.Path]::Combine($work,$name)
                if ([IO.File]::Exists($file)) { Check-Local $file $false; [IO.File]::Delete($file) }
            }
            # Never recursively remove an unknown file or a caller-supplied directory.
            [IO.Directory]::Delete($work,$false)
        }
    } catch { $failed = $true; $phase = 'cleanup' }
}
if ($failed) { Write-Output "FAIL $phase"; exit 1 }
Write-Output 'PASS'
exit 0
