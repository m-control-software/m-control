# TRIAL of B-108, trial 4. Deleted after the owner has chosen a way.
#
# Can a task of the Task Scheduler start the hub at logon, without administrator rights and
# without a console window? And does the scheduler start it again when it is killed?
# The task exists only while this script runs: it is removed at the end, also after an error,
# so nothing starts at your next logon. It starts the DEMO hub of this checkout, on purpose:
# a trial must not touch real sessions. The product never starts a demo by itself.
#
# trials.md has the commands. The parameters:
#
#   -Way Start        the task runs "mctl hub start --demo", which ends when the hub answers
#   -Way Foreground   the task runs the hub itself and stays with it. The script then kills the
#                     hub and waits up to 130 seconds for the scheduler to start it again
#   -Console Direct   the task starts node.exe as it is
#   -Console Headless the task starts node.exe through "conhost.exe --headless", a switch of
#                     Windows that Microsoft does not document, and that some antivirus
#                     programs report, because malware uses it too
#
# Run it in a shell that is NOT elevated. It installs nothing. Nobody has run it yet.

param(
    [Parameter(Mandatory = $true)][ValidateSet('Start', 'Foreground')][string]$Way,
    [Parameter(Mandatory = $true)][ValidateSet('Direct', 'Headless')][string]$Console
)

. (Join-Path $PSScriptRoot 'Trial-Common.ps1')
Assert-Trial
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if ((New-Object Security.Principal.WindowsPrincipal $identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'This shell runs as administrator, so the trial would prove nothing. Open one that does not, and run it there.'
}

function Wait-DemoPort([bool]$Open, [int]$Seconds) {
    $watch = [Diagnostics.Stopwatch]::StartNew()
    while ($watch.Elapsed.TotalSeconds -lt $Seconds) {
        if ((Test-DemoPort) -eq $Open) { return [math]::Round($watch.Elapsed.TotalSeconds) }
        Start-Sleep -Milliseconds 500
    }
    return -1
}

if (Test-DemoPort) {
    Write-Host 'A demo hub runs. Stopping it, so that the task has something to start.'
    & node $Mctl hub stop --demo
}

$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$nodeArguments = if ($Way -eq 'Start') { '"{0}" hub start --demo' -f $Mctl } else { '"{0}" --demo' -f $HubFile }
if ($Console -eq 'Headless') {
    $execute = Join-Path $env:WINDIR 'System32\conhost.exe'
    $argument = '--headless "{0}" {1}' -f $node, $nodeArguments
} else {
    $execute = $node
    $argument = $nodeArguments
}

$me = $identity.Name
$action = New-ScheduledTaskAction -Execute $execute -Argument $argument -WorkingDirectory $TrialFolder
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $me
$principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)

try {
    try {
        Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
        Write-Host "REGISTERED the task '$TaskName' for your own logon. That needed no administrator rights."
    } catch {
        Write-Host "NOT REGISTERED: $($_.Exception.Message)"
        Write-Host 'That is the result of this trial: say so.'
        return
    }

    Write-Host ''
    Write-Host 'Watch the screen now. Does a black console window appear, also for a moment?'
    [void](Read-Host 'Press Enter to run the task')
    Start-ScheduledTask -TaskName $TaskName
    $seconds = Wait-DemoPort $true 30
    if ($seconds -lt 0) { Write-Host 'THE HUB DID NOT ANSWER within 30 seconds.' } else { Write-Host "The demo hub answered after $seconds s." }
    Start-Sleep -Seconds 2
    Write-Host "The task is '$((Get-ScheduledTask -TaskName $TaskName).State)', its last result is $((Get-ScheduledTaskInfo -TaskName $TaskName).LastTaskResult) (0: ended well, 267009: still runs)."
    [void](Read-Host 'Note whether a window appeared and whether one is still there, and press Enter')

    if ($Way -eq 'Foreground' -and $seconds -ge 0) {
        $owner = @(Get-NetTCPConnection -LocalPort $DemoPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1)
        if ($owner.Count -eq 0) {
            Write-Host 'The process of the hub was not found, so it is not killed. Say so.'
        } else {
            Write-Host "Killing the hub (process $($owner[0].OwningProcess)), as a crash would. Waiting up to 130 s for the scheduler ..."
            Stop-Process -Id $owner[0].OwningProcess -Force
            [void](Wait-DemoPort $false 10)
            $again = Wait-DemoPort $true 130
            if ($again -lt 0) { Write-Host 'NOT STARTED AGAIN within 130 seconds.' } else { Write-Host "STARTED AGAIN after $again s." }
            Write-Host "The task is '$((Get-ScheduledTask -TaskName $TaskName).State)', its last result is $((Get-ScheduledTaskInfo -TaskName $TaskName).LastTaskResult)."
        }
    }
} finally {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    if (Test-DemoPort) { & node $Mctl hub stop --demo }
    $left = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($left) { Write-Host "THE TASK '$TaskName' IS STILL THERE. Run Remove-Trials.ps1, and say so." } else { Write-Host 'The task is removed and the demo hub is stopped.' }
}
