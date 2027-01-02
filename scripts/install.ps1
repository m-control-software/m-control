# m-control Installation Script for Windows: the first install and every update.
# Can be run from anywhere:
#   .\scripts\install.ps1          (from repo root)
#   pwsh ".\install.ps1"           (from scripts\ dir)

# An interactive console installer: colored host output is the point here. The
# rule exists for tools, whose stdout is reserved for NDJSON events.
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '')]
param(
    # The registry key with the user's PATH, below HKEY_CURRENT_USER. The test of
    # this script names one of its own.
    [string]$PathKey = 'Environment',
    # The window that covers a second screen needs a download of 9 MB. `ask` asks a person, once, and is `no` where nobody can
    # answer. An agent or a script says yes or no.
    [ValidateSet('ask', 'yes', 'no')][string]$Window = 'ask'
)

# $PSScriptRoot = directory of this script (scripts\)
# Split-Path -Parent gives us the repo root
$RepoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "=== m-control Installer ===" -ForegroundColor Cyan
Write-Host "Repo root: $RepoRoot"
Write-Host ""

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $manifest = Get-Content -LiteralPath (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
    $nodeNeeded = $manifest.engines.node -replace '>=', ''
    Write-Host "FAIL Node.js not found. Install Node.js $nodeNeeded or newer first." -ForegroundColor Red
    exit 1
}
node (Join-Path $PSScriptRoot "check-node.mjs")
if ($LASTEXITCODE -ne 0) { exit 1 }

node (Join-Path $PSScriptRoot "check-pnpm.mjs")
if ($LASTEXITCODE -ne 0) { exit 1 }

$InstallPath = "$env:USERPROFILE\.m-control"

# Before the build, so that nobody waits for a minute and finds a question.
function Test-WindowWanted {
    if ($Window -ne 'ask') { return $Window -eq 'yes' }
    # There since an earlier install, where the answer was yes.
    if (Test-Path -LiteralPath "$InstallPath\window\sdk\webview2-sdk.txt") { return $true }
    try {
        $config = Get-Content -LiteralPath "$InstallPath\config.json" -Raw -ErrorAction Stop | ConvertFrom-Json
        if ($config.window.screen -eq 'none') { return $false }
    } catch {
        Write-Verbose 'There is no config yet, or install.mjs says what is wrong with it.'
    }
    if ($env:CI -or [Console]::IsInputRedirected -or [Console]::IsOutputRedirected) { return $false }
    Write-Host ""
    Write-Host "Do you want the dashboard in a window that covers a second screen, such as a small touch screen?" -ForegroundColor Cyan
    Write-Host "It needs the WebView2 SDK of Microsoft, a download of 9 MB from nuget.org. Without it, everything else works."
    Write-Host "You can change your mind later: scripts\install.ps1 -Window yes"
    Write-Host 'To be asked no more, put "window": { "screen": "none" } into your config.'
    try {
        return (Read-Host 'Download it? (y/n)') -like 'y*'
    } catch {
        # Started with -NonInteractive.
        return $false
    }
}
$with = @()
if (Test-WindowWanted) { $with = @('--with-webview2') }

Push-Location $RepoRoot

try {
    Write-Host ""
    Write-Host "Installing to: $InstallPath" -ForegroundColor Yellow
    # Builds this commit, and installs it as a version of its own.
    node (Join-Path $PSScriptRoot "install.mjs") $with
    if ($LASTEXITCODE -ne 0) { throw "The installation did not finish, see the message above" }

    Write-Host ""
    Write-Host "Adding to PATH..." -ForegroundColor Yellow
    if (& (Join-Path $PSScriptRoot "add-to-path.ps1") -Folder $InstallPath -Key $PathKey) {
        Write-Host "OK Added to PATH" -ForegroundColor Green
        Write-Host "IMPORTANT: Restart your terminal for PATH changes to take effect!" -ForegroundColor Yellow
    } else {
        Write-Host "OK Already in PATH" -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "=== Installation Complete! ===" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor Cyan
    Write-Host "  1. Restart your terminal"
    Write-Host "  2. Run 'mctl doctor' - it shows the version, and every tool's missing required config"
    Write-Host "  3. Add those keys under 'tools' in: $InstallPath\config.json (each tool's README lists its keys)"
    Write-Host "The hub does not start by itself. To have it after each logon: 'mctl autostart on'"
    Write-Host "If this version does not work for you: 'mctl rollback' goes back to the one before it."
    Write-Host ""

} catch {
    Write-Host ""
    Write-Host "FAIL $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}
