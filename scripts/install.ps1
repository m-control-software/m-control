# m-control Installation Script for Windows: the first install and every update.
# Can be run from anywhere:
#   .\scripts\install.ps1          (from repo root)
#   pwsh ".\install.ps1"           (from scripts\ dir)

# An interactive console installer: colored host output is the point here. The
# rule exists for tools, whose stdout is reserved for NDJSON events.
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '')]
param(
    # Leaves the user's PATH alone. For the test of this script.
    [switch]$SkipPath
)

# $PSScriptRoot = directory of this script (scripts\)
# Split-Path -Parent gives us the repo root
$RepoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "=== m-control Installer ===" -ForegroundColor Cyan
Write-Host "Repo root: $RepoRoot"
Write-Host ""

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $nodeNeeded = Get-Content -LiteralPath (Join-Path $RepoRoot ".nvmrc") -TotalCount 1
    Write-Host "FAIL Node.js not found. Install Node.js $nodeNeeded or newer first." -ForegroundColor Red
    exit 1
}
node (Join-Path $PSScriptRoot "check-node.mjs")
if ($LASTEXITCODE -ne 0) { exit 1 }

node (Join-Path $PSScriptRoot "check-pnpm.mjs")
if ($LASTEXITCODE -ne 0) { exit 1 }

# Can this checkout be installed? Asked now, before the build takes its time.
node (Join-Path $PSScriptRoot "install.mjs") --check
if ($LASTEXITCODE -ne 0) { exit 1 }

$InstallPath = "$env:USERPROFILE\.m-control"

Push-Location $RepoRoot

try {
    Write-Host ""
    Write-Host "Installing dependencies..." -ForegroundColor Yellow
    pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw "pnpm install failed" }
    Write-Host "OK Dependencies installed" -ForegroundColor Green

    Write-Host ""
    Write-Host "Building project..." -ForegroundColor Yellow
    pnpm build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build failed" }
    Write-Host "OK Build successful" -ForegroundColor Green

    Write-Host ""
    Write-Host "Installing to: $InstallPath" -ForegroundColor Yellow
    node (Join-Path $PSScriptRoot "install.mjs")
    if ($LASTEXITCODE -ne 0) { throw "The installation did not finish, see the message above" }

    Write-Host ""
    Write-Host "Adding to PATH..." -ForegroundColor Yellow
    $currentPath = [Environment]::GetEnvironmentVariable("PATH", "User")
    if ($SkipPath) {
        Write-Host "OK PATH left as it is (-SkipPath)" -ForegroundColor Green
    } elseif ($currentPath -notlike "*$InstallPath*") {
        [Environment]::SetEnvironmentVariable("PATH", "$currentPath;$InstallPath", "User")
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
    Write-Host "If this version does not work for you: 'mctl rollback' goes back to the one before it."
    Write-Host ""

} catch {
    Write-Host ""
    Write-Host "FAIL $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}
