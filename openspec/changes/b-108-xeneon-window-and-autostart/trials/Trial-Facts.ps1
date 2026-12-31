# TRIAL of B-108, trial 0. Deleted after the owner has chosen a way.
#
# Reads what this computer has, and changes nothing. Run it like this, in the checkout:
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Facts.ps1
# Paste all that it prints. It shows no user name and no serial number.
# An error is a result too. Please paste it.

Write-Host "PowerShell        $($PSVersionTable.PSVersion) ($($PSVersionTable.PSEdition))"
$mode = $ExecutionContext.SessionState.LanguageMode
Write-Host "Language mode     $mode"
if ("$mode" -ne 'FullLanguage') {
    Write-Host 'This PowerShell may not compile or call Windows. That is the result: no way that needs'
    Write-Host 'Add-Type works here, and a trial that uses it cannot run.'
    return
}

. (Join-Path $PSScriptRoot 'Trial-Common.ps1')

$windows = Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
Write-Host "Windows           $($windows.ProductName), build $($windows.CurrentBuild)   (the build tells 10 from 11: 22000 and more is 11)"

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$isAdmin = (New-Object Security.Principal.WindowsPrincipal $identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Host "Elevated shell    $isAdmin   (the trials only prove 'no administrator rights' when this says False)"

# 528040 and more is .NET Framework 4.8, 533320 and more is 4.8.1.
$framework = Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full' -Name Release -ErrorAction SilentlyContinue
Write-Host "NET Framework     release $(if ($framework) { $framework.Release } else { 'not found' })"
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
Write-Host "csc.exe of it     $(Test-Path -LiteralPath $csc)"

$dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
if ($dotnet) {
    Write-Host 'Newer .NET        these desktop runtimes:'
    & dotnet --list-runtimes | Where-Object { $_ -like 'Microsoft.WindowsDesktop.App*' } | ForEach-Object { Write-Host "                  $_" }
} else {
    Write-Host 'Newer .NET        no dotnet on the PATH'
}

# Where Microsoft says to look for the WebView2 Runtime.
$webview = $null
foreach ($key in 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
    'HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}') {
    $found = Get-ItemProperty -LiteralPath $key -Name pv -ErrorAction SilentlyContinue
    if ($found -and $found.pv) { $webview = $found.pv }
}
Write-Host "WebView2 Runtime  $(if ($webview) { $webview } else { 'not found' })"

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
Write-Host "Edge              $(if ($edge) { (Get-Item -LiteralPath $edge).VersionInfo.ProductVersion } else { 'not found' })"

$node = Get-Command node -ErrorAction SilentlyContinue
Write-Host "Node              $(if ($node) { & node --version } else { 'not on the PATH' })"

# What Windows Security shows under "Smart App Control". 1: it blocks unsigned programs.
$sac = Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -Name VerifiedAndReputablePolicyState -ErrorAction SilentlyContinue
$sacStates = @{ 0 = 'Off'; 1 = 'ON'; 2 = 'Evaluation' }
Write-Host "Smart App Control $(if ($sac) { $sacStates[[int]$sac.VerifiedAndReputablePolicyState] } else { 'not found' })"

# A hint only: rules of AppLocker for programs are kept here when a company has set some.
Write-Host "AppLocker rules   $(Test-Path -LiteralPath 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\SrpV2\Exe')"

Write-Host 'Monitors'
try {
    Import-TrialNative
    Show-TrialDisplays
    Write-Host 'Add-Type          works here'
} catch {
    Write-Host "Add-Type          REFUSED: $($_.Exception.Message)"
}
