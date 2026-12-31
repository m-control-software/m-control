# TRIAL of B-108, trial 1. Deleted after the owner has chosen a way.
#
# The cheapest way: the Edge that Windows has, in a window without tabs, and a helper that
# changes that window from outside. Three steps, each with the same question: you type in
# Notepad, you tap the page on the Xeneon, do the next letters still arrive in Notepad?
#   A  Edge as it is. This repeats what O-6 found, so that B and C have something to compare with.
#   B  The helper sets the style "do not activate" on the window of Edge.
#   C  The helper gives the keyboard back to the window before, each time that Edge takes it.
#
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-EdgeApp.ps1
#   ... -Display '\\.\DISPLAY2'      when the Xeneon is not found by its model id
#
# It installs nothing. Edge gets a profile of its own in the folder of the trial, so your own
# Edge, its tabs and its settings are not touched. Nobody has run this with a real Xeneon.

param([string]$Display = 'CRXED00')

. (Join-Path $PSScriptRoot 'Trial-Common.ps1')
Assert-Trial
Import-TrialNative
$target = Find-TrialDisplay $Display
Assert-DemoHub

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $edge) { throw 'msedge.exe was not found. Skip this trial and say so.' }

function Get-EdgeWindow {
    foreach ($one in (Get-TrialProcess 'msedge.exe')) {
        $process = Get-Process -Id $one.ProcessId -ErrorAction SilentlyContinue
        if ($process -and $process.MainWindowHandle -ne [IntPtr]::Zero) { return $process.MainWindowHandle }
    }
    return [IntPtr]::Zero
}

$edgeProfile = Join-Path $TrialFolder 'edge-profile'
$address = ([Uri](New-SignInFile)).AbsoluteUri
Start-Process -FilePath $edge -ArgumentList @(
    "--app=$address",
    "--user-data-dir=`"$edgeProfile`"",
    '--no-first-run',
    "--window-position=$($target.X),$($target.Y)",
    "--window-size=$($target.Width),$($target.Height)")

try {
    $window = [IntPtr]::Zero
    for ($i = 0; $i -lt 80 -and $window -eq [IntPtr]::Zero; $i++) {
        Start-Sleep -Milliseconds 250
        $window = Get-EdgeWindow
    }
    if ($window -eq [IntPtr]::Zero) { throw 'Edge showed no window within 20 seconds.' }
    [void][MControlTrial.TrialNative]::Move($window, $target.X, $target.Y, $target.Width, $target.Height)
    Write-Host "Edge is on $($target.Name). It should show the demo, signed in, with the word DEMO."
    Write-Host ''
    Write-Host 'Open Notepad on your main monitor and type a few letters.'

    Write-Host ''
    Write-Host 'STEP A. Tap a tile on the Xeneon, then type on. Do the letters arrive in Notepad?'
    [void](Read-Host 'Note the answer, click into THIS window, and press Enter')

    $before = [MControlTrial.TrialNative]::ExStyleOf($window)
    $after = [MControlTrial.TrialNative]::SetExStyle($window, ($before -bor [MControlTrial.TrialNative]::WS_EX_NOACTIVATE))
    $isSet = ($after -band [MControlTrial.TrialNative]::WS_EX_NOACTIVATE) -ne 0
    Write-Host ''
    Write-Host ('STEP B. The style was 0x{0:X8} and is 0x{1:X8}. "Do not activate" is set: {2}' -f $before, $after, $isSet)
    Write-Host 'Click into Notepad, type, tap a tile, type on. Do the letters arrive in Notepad?'
    Write-Host 'Also: does a tap still press the tile, and does a finger still scroll the board?'
    [void](Read-Host 'Note the answers, click into THIS window, and press Enter')
    [void][MControlTrial.TrialNative]::SetExStyle($window, $before)

    Write-Host ''
    Write-Host 'STEP C. For 40 seconds from now, the keyboard is given back whenever Edge takes it.'
    Write-Host 'Click into Notepad NOW, and type and tap in turns. Are letters lost? Does anything flicker?'
    $last = [IntPtr]::Zero
    $taken = 0
    $given = 0
    $hadIt = $false
    $until = (Get-Date).AddSeconds(40)
    while ((Get-Date) -lt $until) {
        $now = [MControlTrial.TrialNative]::Foreground()
        if ($now -eq $window) {
            if (-not $hadIt) { $taken++ }
            $hadIt = $true
            if ($last -ne [IntPtr]::Zero -and [MControlTrial.TrialNative]::GiveForeground($last)) {
                $given++
                $hadIt = $false
            }
        } else {
            $hadIt = $false
            if ($now -ne [IntPtr]::Zero) { $last = $now }
        }
        Start-Sleep -Milliseconds 50
    }
    Write-Host "Edge took the keyboard $taken time(s). Windows let the helper give it back $given time(s)."
    [void](Read-Host 'Note the numbers and what you saw, and press Enter. Edge closes then')
} finally {
    foreach ($one in (Get-TrialProcess 'msedge.exe')) {
        Stop-Process -Id $one.ProcessId -Force -ErrorAction SilentlyContinue
    }
}
