# TRIAL of B-108, trials 1 (Exe) and 2 (AddType). Deleted after the owner has chosen a way.
#
# A window of our own that shows the page in WebView2 and never becomes the active window
# (TrialWindow.cs). The same source runs in two ways, because who runs it is half of the question:
#   -Mode Exe       The csc.exe that is a part of Windows compiles it into an unsigned
#                   TrialWindow.exe in the folder of the trial. That program first starts the demo
#                   hub, as the product would at logon, and then shows the window.
#   -Mode AddType   Windows PowerShell compiles it in memory and shows the window itself.
#                   No program of ours is on the disk. The demo hub has to run already.
#
# trials.md has the commands. Two more parameters:
#   -MouseOnly                   a second try, only when the page does not react to a finger
#   -Display '\\.\DISPLAY2'      when the Xeneon is not found by its model id
#
# IT DOWNLOADS ONE THING, and asks first: the WebView2 SDK of Microsoft from nuget.org, 9 MB,
# three DLLs of which are used. It is not installed: the files lie in the folder of the trial.
# The browser engine itself, the WebView2 Runtime, is a part of Windows 11 and is not downloaded.

param(
    [Parameter(Mandatory = $true)][ValidateSet('AddType', 'Exe')][string]$Mode,
    [string]$Display = 'CRXED00',
    [switch]$MouseOnly
)

. (Join-Path $PSScriptRoot 'Trial-Common.ps1')
Assert-Trial

# An older, stable version: public since August 2026. The hash was taken on 2026-12-31 from
# https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4191.47/microsoft.web.webview2.1.0.4191.47.nupkg
$SdkVersion = '1.0.4191.47'
$SdkSha256 = 'F492BBF547D0DA329553B6727435B677579B1E9F91CC9E4A1AD029366D5F23D0'
$SdkFiles = @(
    'lib/net462/Microsoft.Web.WebView2.Core.dll',
    'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
    'runtimes/win-x64/native/WebView2Loader.dll')
$windowFolder = Join-Path $TrialFolder 'window'

function Get-TrialSdk {
    $have = @($SdkFiles | Where-Object { Test-Path -LiteralPath (Join-Path $windowFolder (Split-Path -Leaf $_)) })
    if ($have.Count -eq $SdkFiles.Count) { return }
    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$SdkVersion/microsoft.web.webview2.$SdkVersion.nupkg"
    Write-Host "This trial needs the WebView2 SDK $SdkVersion of Microsoft (9 MB) from:"
    Write-Host "  $url"
    Write-Host "It goes to $ShownFolder and nowhere else. Nothing is installed."
    if ((Read-Host 'Download it? (y/n)') -notlike 'y*') { throw 'Not downloaded. The trial did not run.' }

    New-Item -ItemType Directory -Force -Path $windowFolder | Out-Null
    $package = Join-Path $TrialFolder 'webview2-sdk.nupkg'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    # Drawing its progress makes the download of Windows PowerShell many times slower.
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $url -OutFile $package -UseBasicParsing
    $hash = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash
    if ($hash -ne $SdkSha256) {
        Remove-Item -LiteralPath $package -Force
        throw "The download is not the file that was expected (SHA-256 $hash). It was deleted. Please say so."
    }

    # A .nupkg is a zip file. Only the three files are taken out of it.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($package)
    try {
        foreach ($name in $SdkFiles) {
            $entry = $archive.GetEntry($name)
            if (-not $entry) { throw "The package has no $name." }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $windowFolder (Split-Path -Leaf $name)), $true)
        }
    } finally {
        $archive.Dispose()
    }
    foreach ($name in $SdkFiles) {
        $file = Join-Path $windowFolder (Split-Path -Leaf $name)
        $signature = Get-AuthenticodeSignature -LiteralPath $file
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike '*O=Microsoft Corporation*') {
            $status = $signature.Status
            Remove-Item -LiteralPath $windowFolder -Recurse -Force
            throw "$name is not signed by Microsoft ($status). The files were deleted. Stop here and say so."
        }
    }
    Write-Host 'Downloaded. The hash is the expected one, and Microsoft has signed the three files.'
}

Get-TrialSdk
$log = Join-Path $TrialFolder "window-$Mode.log"
$stopFile = "$log.stop"
$webProfile = Join-Path $TrialFolder "webview-profile-$Mode"
Remove-Item -LiteralPath $log, $stopFile -Force -ErrorAction SilentlyContinue

if ($Mode -eq 'AddType') {
    Import-TrialWindow $windowFolder
    $target = Find-TrialDisplay $Display
} else {
    Import-TrialNative
    $target = Find-TrialDisplay $Display
    $exe = New-TrialProgram $windowFolder
    Write-Host "Compiled $ShownFolder\window\TrialWindow.exe ($((Get-Item -LiteralPath $exe).Length) bytes, not signed)."

    Write-Host ''
    Write-Host 'PART 1. The new program starts the demo hub, as it would at logon.'
    Write-Host 'Watch the screen: does a black console window appear, also for a moment?'
    Write-Host 'If Windows or an antivirus blocks the program, note the exact words. Do not allow it by hand: that is the result.'
    [void](Read-Host 'Press Enter to start it')
    if (Test-DemoPort) { & node $Mctl hub stop --demo }
    $node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
    $starter = Start-Process -FilePath $exe -ArgumentList @('hub', ('"{0}"' -f $node), ('"{0}"' -f $Mctl), ('"{0}"' -f $log)) -PassThru
    [void]$starter.WaitForExit(70000)
    if (Test-DemoPort) { Write-Host 'THE PROGRAM STARTED THE HUB.' } else { Write-Host 'THE HUB DOES NOT RUN: the program could not start it. Note that.' }
    [void](Read-Host 'Note whether you saw a console window, and press Enter for the window')
}
Assert-DemoHub
$file = New-SignInFile

$program = $null
try {
    if ($Mode -eq 'AddType') {
        $options = New-Object MControlTrial.TrialOptions
        $options.Display = $Display
        $options.File = $file
        $options.Profile = $webProfile
        $options.Sdk = $windowFolder
        $options.Log = $log
        $options.MouseOnly = [bool]$MouseOnly
        [MControlTrial.TrialWindow]::Start($options)
    } else {
        $arguments = @($Display, $file, $webProfile, $windowFolder, $log) | ForEach-Object { '"{0}"' -f $_ }
        $arguments = @('window') + $arguments
        if ($MouseOnly) { $arguments += 'mouse-only' }
        $program = Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
    }

    Write-Host ''
    Write-Host "The window should cover $($target.Name) within some seconds and show the demo, signed in."
    Write-Host 'It closes by itself after 30 minutes.'
    Write-Host ''
    Write-Host '1. Open Notepad on your main monitor and type. Tap a tile on the Xeneon. Type on.'
    Write-Host '   Do the letters arrive in Notepad?'
    Write-Host '2. Does the tap press what it hits? Open the settings with a finger, and go back.'
    Write-Host '3. Does a finger scroll the board?'
    Write-Host '4. Is the taskbar of Windows covered on the Xeneon? Is anything cut at an edge?'
    Write-Host '5. Lock the computer (Win+L) and sign in again. Is the window still there and right?'
    Write-Host '6. If you like: pull the cable of the Xeneon, wait 10 seconds, and plug it in again.'
    Write-Host '   The window must be on no other monitor meanwhile, and come back within 10 seconds.'
    [void](Read-Host 'Note what you saw, click into THIS window, and press Enter. The window closes then')

    $engines = @(Get-TrialProcess 'msedgewebview2.exe')
    $bytes = 0
    foreach ($one in $engines) { $bytes += $one.WorkingSetSize }
    Write-Host "WebView2 ran in $($engines.Count) processes with $([math]::Round($bytes / 1MB)) MB of memory together."
} finally {
    # The window closes itself when it sees this file, and writes the last lines of its log.
    New-Item -ItemType File -Force -Path $stopFile | Out-Null
    if ($Mode -eq 'AddType') {
        [void][MControlTrial.TrialWindow]::WaitForEnd(10000)
    } elseif ($program -and -not $program.WaitForExit(10000)) {
        Stop-Process -Id $program.Id -Force
    }
    Remove-Item -LiteralPath $stopFile -Force -ErrorAction SilentlyContinue

    Write-Host ''
    Write-Host 'The log of the window. Please paste it:'
    if (Test-Path -LiteralPath $log) {
        Get-Content -LiteralPath $log -Encoding UTF8 | ForEach-Object { Write-Host "  $_" }
    } else {
        Write-Host '  (there is none: the window never started)'
    }
}
