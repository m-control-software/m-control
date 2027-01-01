$ErrorActionPreference = 'Stop'
$w = Join-Path $env:RUNNER_TEMP 'probe'; New-Item -ItemType Directory -Force $w | Out-Null
Copy-Item "$PSScriptRoot\*" $w
Set-Location $w
$v = '1.0.4191.47'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$v/microsoft.web.webview2.$v.nupkg" -OutFile sdk.zip -UseBasicParsing
if ((Get-FileHash sdk.zip).Hash -ne 'F492BBF547D0DA329553B6727435B677579B1E9F91CC9E4A1AD029366D5F23D0') { throw 'hash' }
Expand-Archive sdk.zip sdk
Copy-Item sdk\lib\net462\*.dll, sdk\runtimes\win-x64\native\WebView2Loader.dll .
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /platform:x64 /out:TrialWindow.exe /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll TrialWindow.cs TrialNative.cs
& $csc /nologo /target:exe /platform:x64 /out:Probe.exe Probe.cs
& $csc /nologo /target:winexe /platform:x64 /out:Typist.exe Probe.cs
"session: $((Get-Process -Id $PID).SessionId)  os: $([Environment]::OSVersion.VersionString) user interactive: $([Environment]::UserInteractive)"

function Run($name, $kind, $style, $answer) {
  "`n=============== $name"
  $env:PROBE_STYLE = $style; $env:PROBE_ANSWER = $answer
  $typed = "$w\typed-$name.txt"; $other = "$w\other-$name.txt"; $log = "$w\window-$name.log"
  if ($kind -eq 'extras') { $o = Start-Process .\Typist.exe -ArgumentList 'typist', $other, 'other' -PassThru; Start-Sleep 1 }
  $typist = Start-Process .\Typist.exe -ArgumentList 'typist', $typed -PassThru
  Start-Sleep 2
  .\Probe.exe click $typed
  $win = Start-Process .\TrialWindow.exe -ArgumentList @('window', '\\.\DISPLAY1', "$w\page.html", "$w\profile", $w, $log) -PassThru
  Start-Sleep 6
  if ($kind -eq 'extras') { .\Probe.exe extras $typed $other } else { .\Probe.exe drive $typed $kind }
  New-Item -Force "$log.stop" | Out-Null; New-Item -Force "$typed.stop" | Out-Null
  [void]$win.WaitForExit(10000); Start-Sleep 1
  '--- window'; if (Test-Path $log) { Get-Content $log }
  '--- typist'; if (Test-Path "$typed.log") { Get-Content "$typed.log" }
  if (Test-Path "$other.log") { '--- other'; Get-Content "$other.log" }
}
Run 'no-guard' 'touch' '0' '0'
Run 'no-guard-mouse' 'mouse' '0' '0'
Run 'style-only' 'touch' '1' '0'
Run 'answers-only' 'touch' '0' '1'
Run 'answers-only-mouse' 'mouse' '0' '1'
Run 'extras' 'extras' '1' '1'
Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Format-Table Id, ProcessName, MainWindowTitle
