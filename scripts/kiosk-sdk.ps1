# Downloads what the window that covers one screen is compiled with (ADR-0020), and asks first: the WebView2 SDK of Microsoft from
# nuget.org, 9 MB, of which three DLLs are used. install.ps1 and kiosk-try.ps1 call it.
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-sdk.ps1 -Folder <folder>
#
# It is the one dependency outside of pnpm. Its hash is below, and Microsoft has to have signed the DLLs. The engine itself,
# the WebView2 Runtime, is a part of Windows 11 and is not downloaded. Nothing is installed, and the registry is not touched.
# scripts/launcher/window.js compiles the program.

[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '', Justification = 'People read it')]
param(
    [Parameter(Mandatory = $true)][string]$Folder,
    # Does not ask before the download: the user has said yes already, or it is CI.
    [switch]$Yes,
    # Where the download is kept, for CI, which keeps it between its runs. Its hash is checked each time.
    [string]$Package = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# To take a newer one: public for 7 days or more, and the hash of the file that nuget.org gives.
$SdkVersion = '1.0.4191.47'
$SdkSha256 = 'F492BBF547D0DA329553B6727435B677579B1E9F91CC9E4A1AD029366D5F23D0'
$SdkFiles = @(
    'lib/net462/Microsoft.Web.WebView2.Core.dll',
    'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
    'runtimes/win-x64/native/WebView2Loader.dll')

function Get-Sdk {
    # Written last, so a folder that has it has all of this version.
    $mark = Join-Path $Folder 'webview2-sdk.txt'
    if ((Test-Path -LiteralPath $mark) -and (Get-Content -LiteralPath $mark -Raw).Trim() -eq $SdkSha256) { return }

    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$SdkVersion/microsoft.web.webview2.$SdkVersion.nupkg"
    Write-Host "The window needs the WebView2 SDK $SdkVersion of Microsoft (9 MB) from:"
    Write-Host "  $url"
    Write-Host 'It goes into the folder of the window and nowhere else. Nothing is installed.'
    if (-not $Yes -and (Read-Host 'Download it? (y/n)') -notlike 'y*') { throw 'Not downloaded, because you said no. So there is no window.' }

    $file = $Package
    if (-not $file) { $file = Join-Path $Folder 'webview2-sdk.nupkg' }
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    # Drawing its progress makes the download of Windows PowerShell many times slower.
    $ProgressPreference = 'SilentlyContinue'
    try {
        if (Test-Path -LiteralPath $file) { Write-Host 'It is here already.' }
        else { Invoke-WebRequest -Uri $url -OutFile $file -UseBasicParsing }
        $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
        if ($hash -ne $SdkSha256) {
            Remove-Item -LiteralPath $file -Force
            throw "The download is not the file that was expected (SHA-256 $hash). It was deleted, and nothing of it was used."
        }
        # A .nupkg is a zip file. Only the three files are taken out of it.
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $archive = [IO.Compression.ZipFile]::OpenRead($file)
        try {
            foreach ($name in $SdkFiles) {
                $dll = Join-Path $Folder (Split-Path -Leaf $name)
                [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry($name), $dll, $true)
                $signature = Get-AuthenticodeSignature -LiteralPath $dll
                if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike '*O=Microsoft Corporation*') {
                    Remove-Item -LiteralPath $dll -Force
                    throw "$name is not signed by Microsoft ($($signature.Status)). It was deleted."
                }
            }
        } finally {
            $archive.Dispose()
        }
    } finally {
        if (-not $Package) { Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue }
    }
    Set-Content -LiteralPath $mark -Value $SdkSha256
    Write-Host 'Downloaded. The hash is the expected one, and Microsoft has signed the three files.'
}

try {
    New-Item -ItemType Directory -Force -Path $Folder | Out-Null
    $Folder = (Resolve-Path -LiteralPath $Folder).Path
    Get-Sdk
} catch {
    Write-Host "FAIL $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
exit 0
