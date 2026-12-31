# TRIAL of B-108, trials 2 and 3. Deleted after the owner has chosen a way.
#
# A window of our own that shows the page in WebView2 and never becomes the active window
# (TrialWindow.cs). The same source runs in two ways, because who runs it is half of the question:
#   -Mode AddType   Windows PowerShell compiles it in memory and shows the window itself.
#                   No program of ours is on the disk.
#   -Mode Exe       The csc.exe that is a part of Windows compiles it into an unsigned
#                   TrialWindow.exe in the folder of the trial, and that program shows the window.
#
#   powershell -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Window.ps1 -Mode AddType
#   powershell -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Window.ps1 -Mode Exe
#   ... -Pointer                     a second try, only when a tap still took the keyboard
#   ... -Display '\\.\DISPLAY2'      when the Xeneon is not found by its model id
#
# IT DOWNLOADS ONE THING, and asks first: the WebView2 SDK of Microsoft from nuget.org, 9 MB,
# three DLLs of which are used. It is not installed: the files lie in the folder of the trial.
# The browser engine itself, the WebView2 Runtime, is a part of Windows 11 and is not downloaded.
# Written on Linux and never run.

param(
    [Parameter(Mandatory = $true)][ValidateSet('AddType', 'Exe')][string]$Mode,
    [string]$Display = 'CRXED00',
    [switch]$Pointer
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
    Write-Host "It goes to $windowFolder and nowhere else. Nothing is installed."
    if ((Read-Host 'Download it? (y/n)') -ne 'y') { throw 'Not downloaded. The trial did not run.' }

    New-Item -ItemType Directory -Force -Path $windowFolder | Out-Null
    $package = Join-Path $TrialFolder 'webview2-sdk.nupkg'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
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
            throw "$file is not signed by Microsoft ($($signature.Status)). Stop here and say so."
        }
    }
    Write-Host 'Downloaded. The hash is the expected one, and Microsoft has signed the three files.'
}

Get-TrialSdk
$core = Join-Path $windowFolder 'Microsoft.Web.WebView2.Core.dll'
$winForms = Join-Path $windowFolder 'Microsoft.Web.WebView2.WinForms.dll'
$sources = @((Join-Path $PSScriptRoot 'TrialWindow.cs'), (Join-Path $PSScriptRoot 'TrialNative.cs'))
$log = Join-Path $TrialFolder "window-$Mode.log"
$webProfile = Join-Path $TrialFolder "webview-profile-$Mode"
Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue

$program = $null
if ($Mode -eq 'AddType') {
    # Both sources at once: TrialNative must not be compiled a second time in this process.
    Add-Type -Path $core
    Add-Type -Path $winForms
    Add-Type -Path $sources -ReferencedAssemblies @('System.Core', 'System.Windows.Forms', 'System.Drawing', $core, $winForms)
} else {
    $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    if (-not (Test-Path -LiteralPath $csc)) { throw "There is no $csc. That is a result: say so." }
    $exe = Join-Path $windowFolder 'TrialWindow.exe'
    & $csc /nologo /target:winexe /platform:x64 "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$core" "/r:$winForms" $sources
    if ($LASTEXITCODE -ne 0) { throw 'csc.exe did not compile the window. What it said is above: please paste it.' }
    Write-Host "Compiled $exe ($((Get-Item -LiteralPath $exe).Length) bytes, not signed)."
    Import-TrialNative
}

$target = Find-TrialDisplay $Display
Assert-DemoHub
$file = New-SignInFile

if ($Mode -eq 'AddType') {
    $options = New-Object MControlTrial.TrialOptions
    $options.Display = $target.Name
    $options.File = $file
    $options.Profile = $webProfile
    $options.Sdk = $windowFolder
    $options.Log = $log
    $options.Pointer = [bool]$Pointer
    [MControlTrial.TrialWindow]::Start($options)
} else {
    $arguments = @($target.Name, $file, $webProfile, $windowFolder, $log) | ForEach-Object { '"{0}"' -f $_ }
    if ($Pointer) { $arguments += 'pointer' }
    $program = Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
}

try {
    Write-Host ''
    Write-Host "The window should cover $($target.Name) within a few seconds and show the demo, signed in."
    Write-Host 'If Windows or an antivirus asks or blocks something, note its exact words: that is a result.'
    Write-Host ''
    Write-Host '1. Open Notepad on your main monitor and type. Tap a tile on the Xeneon. Type on.'
    Write-Host '   Do the letters arrive in Notepad? Does the title bar of Notepad stay active?'
    Write-Host '2. Does the tap press what it hits? Open the settings with a finger, and go back.'
    Write-Host '3. Does a finger scroll the board (start the demo with --demo=twenty for that)?'
    Write-Host '4. Is the taskbar of Windows covered on the Xeneon? Is anything cut at an edge?'
    Write-Host '5. Lock the computer (Win+L) and sign in again. Is the window still there and right?'
    Write-Host '6. If you like: pull the cable of the Xeneon, wait 10 seconds, and plug it in again.'
    Write-Host '   The window must be on no other monitor meanwhile, and come back within 10 seconds.'
    [void](Read-Host 'Note what you saw, click into THIS window, and press Enter. The window closes then')

    $engines = Get-TrialProcess 'msedgewebview2.exe'
    $megabytes = [math]::Round((($engines | Measure-Object -Property WorkingSetSize -Sum).Sum) / 1MB)
    Write-Host "WebView2 ran in $($engines.Count) processes with $megabytes MB of memory together."
} finally {
    if ($Mode -eq 'AddType') {
        [MControlTrial.TrialWindow]::Stop()
    } elseif ($program -and -not $program.HasExited) {
        Stop-Process -Id $program.Id -Force
    }
}

Write-Host ''
Write-Host "The log of the window ($log). Please paste it:"
if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log | ForEach-Object { Write-Host "  $_" } } else { Write-Host '  (there is none: the window never started)' }
