# EXPERIMENT for B-115: what the runner is and what its basic operations cost. Never to merge.
$ErrorActionPreference = 'Continue'
function T([string]$label, [scriptblock]$b, [int]$n = 1) {
    $ms = (Measure-Command { for ($i = 0; $i -lt $n; $i++) { & $b | Out-Null } }).TotalMilliseconds
    '{0,-46} {1,8:N0} ms total, {2,7:N0} ms each (n={3})' -f $label, $ms, ($ms / $n), $n
}
"cores: $([Environment]::ProcessorCount)  os: $([Environment]::OSVersion.VersionString)  pwsh: $($PSVersionTable.PSVersion)"
"node: $(node --version)  python: $(python --version 2>&1)  git: $(git --version)"
"TEMP=$env:TEMP  RUNNER_TEMP=$env:RUNNER_TEMP  cwd=$PWD"
if ($IsWindows) {
    '--- Defender'
    try { Get-MpComputerStatus | Select-Object AMServiceEnabled, AntivirusEnabled, RealTimeProtectionEnabled, OnAccessProtectionEnabled, BehaviorMonitorEnabled | Format-List | Out-String } catch { "Get-MpComputerStatus: $_" }
    try { Get-MpPreference | Select-Object DisableRealtimeMonitoring, ExclusionPath, ExclusionProcess | Format-List | Out-String } catch { "Get-MpPreference: $_" }
    '--- disks'
    Get-PSDrive -PSProvider FileSystem | Select-Object Name, Used, Free | Format-Table | Out-String
}
'--- Python versions in the tool cache'
Get-ChildItem (Join-Path $env:RUNNER_TOOL_CACHE 'Python') -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name
'--- PSScriptAnalyzer on the image'
Get-Module -ListAvailable PSScriptAnalyzer | ForEach-Object { "$($_.Version) $($_.ModuleBase)" }
'--- process starts'
T 'node -e 0' { node -e 0 } 20
T 'git --version' { git --version } 20
T 'python -c pass' { python -c pass } 20
T 'pwsh -NoProfile -Command exit' { pwsh -NoProfile -NonInteractive -Command exit } 10
T 'pwsh + System.Drawing' { pwsh -NoProfile -NonInteractive -Command 'Add-Type -AssemblyName System.Drawing' } 5
if ($IsWindows) {
    T 'powershell.exe 5.1 -NoProfile exit' { powershell.exe -NoProfile -NonInteractive -Command exit } 10
    T 'cmd /c exit' { cmd /c exit } 20
}
'--- files: 3000 small files written, copied, deleted'
foreach ($base in @($env:TEMP, $env:RUNNER_TEMP) | Select-Object -Unique) {
    $d = Join-Path $base "x-diag-$PID"
    New-Item -ItemType Directory -Path $d | Out-Null
    T "write   in $base" { for ($i = 0; $i -lt 3000; $i++) { [IO.File]::WriteAllText((Join-Path $d "f$i.js"), 'module.exports = 1;') } }
    T "copy    in $base" { Copy-Item -Recurse $d "$d-copy" }
    T "delete  in $base" { Remove-Item -Recurse -Force $d, "$d-copy" }
}
T 'copy the checkout without .git' { $t = Join-Path $env:RUNNER_TEMP "x-co-$PID"; New-Item -ItemType Directory $t | Out-Null; Get-ChildItem -Force | Where-Object Name -ne '.git' | Copy-Item -Recurse -Destination $t }
'--- PSScriptAnalyzer: two ways to install it, then the lint by folder'
$v = (Get-Content linters.json -Raw | ConvertFrom-Json).PSScriptAnalyzer
T "Install-PSResource $v" { Install-PSResource PSScriptAnalyzer -Version $v -Scope CurrentUser -TrustRepository -Reinstall }
T "Install-Module $v" { Install-Module PSScriptAnalyzer -RequiredVersion $v -Scope CurrentUser -Force }
T 'Import-Module' { Import-Module PSScriptAnalyzer -RequiredVersion $v }
foreach ($dir in 'tools', 'templates', 'scripts') {
    $n = @(Get-ChildItem $dir -Recurse -Include *.ps1, *.psm1, *.psd1).Count
    T "Invoke-ScriptAnalyzer $dir ($n files)" { Invoke-ScriptAnalyzer -Path $dir -Recurse -Settings ./PSScriptAnalyzerSettings.psd1 }
}
T 'Invoke-ScriptAnalyzer tools, second time' { Invoke-ScriptAnalyzer -Path tools -Recurse -Settings ./PSScriptAnalyzerSettings.psd1 }
