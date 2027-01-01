# Tries the window that covers one screen from a checkout, with the hub of this checkout and your real sessions:
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-try.ps1
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-try.ps1 -Remove
#
# The first one makes the window (scripts/kiosk-sdk.ps1 asks before its download), starts the hub when none runs, and
# shows the window on the screen that you name with -Screen. Without -Screen it takes a Xeneon Edge. Without that screen it says so, and
# starts and shows nothing. Run it again after a change of the code.
# The second one ends the window, prints its log, and removes all that the first one has made.
#
# No administrator rights. Everything is in one folder, %LOCALAPPDATA%\m-control-window-checkout. It writes nothing into the
# registry, nothing starts at logon, and the installed m-control and its hub are left alone.

[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '', Justification = 'People read it')]
param(
    [switch]$Remove,
    # The screen to cover: the id of its model, or its name such as \\.\DISPLAY2. The script lists them.
    [string]$Screen = '',
    # Does not ask before the download.
    [switch]$Yes
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$Folder = Join-Path $env:LOCALAPPDATA 'm-control-window-checkout'
$Program = Join-Path $Folder 'm-control-window.exe'
$Log = Join-Path $Folder 'window.log'
# The process of the hub that was started for the window, so only that one is stopped with it.
$HubMark = Join-Path $Folder 'hub-started.txt'
# The devices of earlier runs, whose logs are gone.
$Devices = Join-Path $Folder 'devices.txt'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Mctl = Join-Path $RepoRoot 'apps\mctl\dist\bundle\index.js'

function Stop-Window {
    if (-not (Test-Path -LiteralPath $Program)) { return }
    $ending = Start-Process -FilePath $Program -ArgumentList '--stop' -PassThru
    # Asked for now, or Windows PowerShell does not know the exit code later.
    [void]$ending.Handle
    if (-not $ending.WaitForExit(15000) -or $ending.ExitCode -ne 0) {
        throw 'The window did not end within 10 seconds. End m-control-window.exe in the Task Manager, and run this again.'
    }
}

# The process of the hub of this checkout that runs now, or nothing.
function Get-HubProcess {
    & node $Mctl hub status | Select-String -Pattern '^  Process:\s+(\d+)' | ForEach-Object { $_.Matches[0].Groups[1].Value }
}

# The window was a browser of the hub, which would stay in its list.
function Get-Device {
    $files = @($Devices, $Log) | Where-Object { Test-Path -LiteralPath $_ }
    if (-not $files) { return }
    Select-String -LiteralPath $files -Pattern 'signed in as the device ([0-9a-f]{8})' |
        ForEach-Object { $_.Matches[0].Groups[1].Value } | Select-Object -Unique
}

function Show-Log {
    if (Test-Path -LiteralPath $Log) {
        Get-Content -LiteralPath $Log -Encoding UTF8 | ForEach-Object { Write-Host "  $_" }
    } else {
        Write-Host '  (there is none: the window never started)'
    }
}

function Remove-Everything {
    if (-not (Test-Path -LiteralPath $Folder)) {
        Write-Host 'There is nothing to remove.'
        return
    }
    Stop-Window
    Write-Host 'The window is closed. Its log, without any path, name or title:'
    Show-Log
    Write-Host ''

    foreach ($id in @(Get-Device)) {
        & node $Mctl hub devices remove $id
        if ($LASTEXITCODE -ne 0) { Write-Host "Remove it later, while the hub runs: node apps\mctl\dist\bundle\index.js hub devices remove $id" }
    }
    # Another one is there when the user has started it since.
    if ((Test-Path -LiteralPath $HubMark) -and (Get-Content -LiteralPath $HubMark) -eq (Get-HubProcess)) { & node $Mctl hub stop }

    # The processes of WebView2 end a moment after the window, and hold their files until then.
    for ($i = 0; $i -lt 20 -and (Test-Path -LiteralPath $Folder); $i++) {
        Remove-Item -LiteralPath $Folder -Recurse -Force -ErrorAction SilentlyContinue
        if (Test-Path -LiteralPath $Folder) { Start-Sleep -Milliseconds 500 }
    }
    if (Test-Path -LiteralPath $Folder) { throw 'Some files are still in use. Run this again in a moment.' }
    Write-Host 'OK Everything of the window is removed.'
}

function Start-Window {
    if (-not [Environment]::Is64BitProcess) { throw 'Use the 64-bit Windows PowerShell, not "Windows PowerShell (x86)".' }
    foreach ($built in 'mctl', 'hub') {
        if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot "apps\$built\dist\bundle\index.js"))) {
            throw "This checkout is not built yet. Run 'pnpm install --frozen-lockfile' and 'pnpm build' in it first."
        }
    }
    Stop-Window
    $sdk = Join-Path $Folder 'sdk'
    & (Join-Path $PSScriptRoot 'kiosk-sdk.ps1') -Folder $sdk -Yes:$Yes
    if ($LASTEXITCODE -ne 0) { throw 'Without the SDK there is no window.' }
    & node (Join-Path $PSScriptRoot 'launcher\window.js') $Folder $sdk
    if ($LASTEXITCODE -ne 0) { throw 'The window was not compiled. What the compiler said is above.' }
    Write-Host 'Compiled m-control-window.exe, signed by nobody.'

    $where = @()
    if ($Screen) { $where = @("--screen=$Screen") }
    Write-Host ''
    Write-Host 'The screens that Windows has now:'
    # Through the pipeline, so that PowerShell waits for a program that has no console.
    & $Program --check $where | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) { throw 'So no window is shown, and no hub was started. Plug that screen in, or name one of the list with -Screen and its model or name.' }

    Write-Host ''
    & node $Mctl hub status | Out-Null
    if ($LASTEXITCODE -ne 0) {
        # Not through a pipeline: whoever reads it would wait until the hub ends.
        & node $Mctl hub start
        if ($LASTEXITCODE -ne 0) { throw 'The hub did not start, see above. No window is shown.' }
        Set-Content -LiteralPath $HubMark -Value (Get-HubProcess)
    } else {
        Write-Host 'The hub runs already, and stays as it is.'
    }

    $known = @(Get-Device | ForEach-Object { "signed in as the device $_" })
    if ($known) { Set-Content -LiteralPath $Devices -Value $known }
    Remove-Item -LiteralPath $Log -Force -ErrorAction SilentlyContinue
    $node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
    $arguments = @("--node=$node", "--mctl=$Mctl") + $where | ForEach-Object { '"{0}"' -f $_ }
    $window = Start-Process -FilePath $Program -ArgumentList $arguments -PassThru
    $end = (Get-Date).AddSeconds(40)
    $isSignedIn = $false
    while (-not $isSignedIn -and -not $window.HasExited -and (Get-Date) -lt $end) {
        Start-Sleep -Milliseconds 300
        $isSignedIn = (Test-Path -LiteralPath $Log) -and [bool](Select-String -LiteralPath $Log -Pattern 'signed in as the device' -Quiet)
    }
    Write-Host ''
    Write-Host 'What the window says so far:'
    Show-Log
    Write-Host ''
    if (-not $isSignedIn) { throw 'The dashboard did not come within 40 seconds. The log above says what there is instead.' }
    Write-Host 'OK The dashboard is shown, and it is signed in. It stays until you end it with the same command and -Remove.'
}

try {
    if ($Remove) { Remove-Everything } else { Start-Window }
} catch {
    Write-Host "FAIL $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
exit 0
