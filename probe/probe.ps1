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
foreach ($run in @('touch', '', 'touch'), @('mouse', '', 'mouse'), @('touch-control', 'mouse-only', 'touch')) {
  $name, $more, $kind = $run
  "`n=============== $name"
  $typed = "$w\typed-$name.txt"; $log = "$w\window-$name.log"
  $typist = Start-Process .\Typist.exe -ArgumentList "typist", $typed -PassThru
  Start-Sleep 2
  .\Probe.exe click $typed
  $args2 = @('window', '\\.\DISPLAY1', "$w\page.html", "$w\profile-$name", $w, $log); if ($more) { $args2 += $more }
  $win = Start-Process .\TrialWindow.exe -ArgumentList $args2 -PassThru
  Start-Sleep 10
  .\Probe.exe drive $typed $kind
  New-Item -Force "$log.stop" | Out-Null; New-Item -Force "$typed.stop" | Out-Null
  [void]$win.WaitForExit(10000); Start-Sleep 1
  '--- window'; if (Test-Path $log) { Get-Content $log }
  '--- typist'; if (Test-Path "$typed.log") { Get-Content "$typed.log" }
}
