# TRIAL of B-108. Deleted after the owner has chosen a way.
#
# Removes everything that the trials left on this computer:
#   powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Remove-Trials.ps1
# It ends the programs of the trials, removes the task of trial 4 if it is still there, stops
# the demo hub of this checkout, and deletes the folder of the trials. Nothing else was written:
# no key in the registry, no shortcut, no setting, nothing in the installed m-control.

. (Join-Path $PSScriptRoot 'Trial-Common.ps1')

foreach ($name in 'TrialWindow.exe', 'msedge.exe', 'msedgewebview2.exe') {
    foreach ($one in (Get-TrialProcess $name)) {
        Stop-Process -Id $one.ProcessId -Force -ErrorAction SilentlyContinue
    }
}
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
if ((Test-Path -LiteralPath $Mctl) -and (Test-DemoPort)) { & node $Mctl hub stop --demo }

# A program that has just ended can hold its files for a moment.
for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $TrialFolder); $i++) {
    Start-Sleep -Seconds 1
    Remove-Item -LiteralPath $TrialFolder -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host "Task '$TaskName' there:   $([bool](Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue))"
Write-Host "Folder $ShownFolder there:   $(Test-Path -LiteralPath $TrialFolder)"
Write-Host 'Both must say False. The demo keeps made-up state in .m-control\state-dev\demo of your home folder: delete it if you like.'
