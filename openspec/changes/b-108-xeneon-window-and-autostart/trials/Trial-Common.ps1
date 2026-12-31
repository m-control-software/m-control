# TRIAL of B-108. Deleted after the owner has chosen a way: nothing here is the product.
#
# What the scripts of the trials share. They dot-source this file. Everything that a trial
# writes goes into one folder, $TrialFolder, and Remove-Trials.ps1 deletes it.
# test/trials-b108.int.test.ts runs the parts that need no Xeneon, in Windows PowerShell 5.1.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$TrialFolder = Join-Path $env:LOCALAPPDATA 'm-control-trial-b108'
# For the screen: a path with the name of the user in it should not be pasted anywhere.
$ShownFolder = '%LOCALAPPDATA%\m-control-trial-b108'
$TaskName = 'm-control-trial-b108'
# The demo hub of a checkout listens here (packages/core/src/hub-place.ts).
$DemoPort = 29643
$RepoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\..\..')).Path
$Mctl = Join-Path $RepoRoot 'apps\mctl\dist\bundle\index.js'
$HubFile = Join-Path $RepoRoot 'apps\hub\dist\bundle\index.js'

function Assert-Trial {
    if (-not [Environment]::Is64BitProcess) {
        throw 'Run the trial in the 64-bit Windows PowerShell, not in "Windows PowerShell (x86)".'
    }
    if (-not (Test-Path -LiteralPath $Mctl)) {
        throw "There is no $Mctl. Run 'pnpm install --frozen-lockfile' and 'pnpm build' in $RepoRoot first."
    }
    New-Item -ItemType Directory -Force -Path $TrialFolder | Out-Null
}

# Compiles TrialNative.cs in memory. In Constrained Language Mode this is refused.
function Import-TrialNative {
    if (-not ('MControlTrial.TrialNative' -as [type])) {
        Add-Type -Path (Join-Path $PSScriptRoot 'TrialNative.cs')
    }
}

# Compiles the window in memory, against the DLLs of WebView2 in $Folder. Both sources at once:
# TrialNative must not be compiled a second time in this process. Without -IgnoreWarnings,
# Windows PowerShell takes a warning of the compiler for an error.
function Import-TrialWindow([string]$Folder) {
    $core = Join-Path $Folder 'Microsoft.Web.WebView2.Core.dll'
    $winForms = Join-Path $Folder 'Microsoft.Web.WebView2.WinForms.dll'
    Add-Type -Path $core
    Add-Type -Path $winForms
    Add-Type -Path (Join-Path $PSScriptRoot 'TrialWindow.cs'), (Join-Path $PSScriptRoot 'TrialNative.cs') -IgnoreWarnings `
        -ReferencedAssemblies 'System.Core', 'System.Windows.Forms', 'System.Drawing', $core, $winForms
}

# Compiles the window into $Folder\TrialWindow.exe with the compiler that is a part of Windows.
function New-TrialProgram([string]$Folder) {
    $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    if (-not (Test-Path -LiteralPath $csc)) { throw "There is no $csc. That is a result: say so." }
    $exe = Join-Path $Folder 'TrialWindow.exe'
    & $csc /nologo /target:winexe /platform:x64 "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll `
        "/r:$(Join-Path $Folder 'Microsoft.Web.WebView2.Core.dll')" "/r:$(Join-Path $Folder 'Microsoft.Web.WebView2.WinForms.dll')" `
        (Join-Path $PSScriptRoot 'TrialWindow.cs') (Join-Path $PSScriptRoot 'TrialNative.cs') | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'csc.exe did not compile the window. What it said is above: please paste it.' }
    return $exe
}

function Show-TrialDisplays {
    foreach ($one in [MControlTrial.TrialNative]::Displays()) { Write-Host ('  ' + $one.ToString()) }
}

# The one monitor with this model id (CRXED00) or this name (\\.\DISPLAY2). Never the primary one.
function Find-TrialDisplay([string]$Display) {
    $found = @([MControlTrial.TrialNative]::Displays() |
            Where-Object { $_.Name -eq $Display -or ($_.Model -and $_.Model -eq $Display) })
    if ($found.Count -ne 1) {
        Write-Host 'The monitors that Windows has now:'
        Show-TrialDisplays
        throw "$($found.Count) monitors match '$Display'. Give the name of the Xeneon with -Display, such as -Display '\\.\DISPLAY2'."
    }
    if ($found[0].Primary) {
        throw "'$Display' is the primary monitor. A trial does not cover the monitor that you work on."
    }
    return $found[0]
}

function Test-DemoPort {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $client.Connect('127.0.0.1', $DemoPort)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Assert-DemoHub {
    if (-not (Test-DemoPort)) {
        throw "No demo hub answers on port $DemoPort. Start it in the folder of the checkout, then run the trial again: node apps\mctl\dist\bundle\index.js hub start --demo=twenty"
    }
}

# A file that signs a browser in to the demo hub. It works once, for a minute. The code is in
# the file and never on a command line.
function New-SignInFile {
    # Node writes UTF-8. Without this, a folder of a user with a letter such as an l with a stroke
    # comes back broken, and the file is not found.
    $before = [Console]::OutputEncoding
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
    try { $file = & node $Mctl hub open --demo --no-browser } finally { [Console]::OutputEncoding = $before }
    if ($LASTEXITCODE -ne 0 -or -not $file) {
        throw 'mctl hub open --demo --no-browser gave no file. What it said is above.'
    }
    return ([string]$file).Trim()
}

# The processes of a trial are known by the folder of the trial in their command line.
function Get-TrialProcess([string]$Name) {
    return @(Get-CimInstance -ClassName Win32_Process -Filter "Name='$Name'" |
            Where-Object { $_.CommandLine -and $_.CommandLine -like '*m-control-trial-b108*' })
}
