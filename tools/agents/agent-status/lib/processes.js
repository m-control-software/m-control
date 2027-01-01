/**
 * One snapshot of the running processes per run. On Windows each PowerShell
 * start takes seconds, so everything is asked for in a single call.
 */

'use strict';

const { execFile } = require('child_process');

const SCAN_OPTIONS = {
  timeout: 15_000,
  windowsHide: true,
  maxBuffer: 32 * 1024 * 1024,
  encoding: 'utf-8',
};

function execFileP(cmd, args, options) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, options, (err, stdout) =>
      err ? reject(err) : resolve(stdout)
    );
  });
}

/**
 * Lists all processes, with the start time of those in `pids` as a FILETIME
 * string (a JSON number would lose digits). '' = could not be read. No double
 * quotes: they would need escaping on the powershell.exe command line.
 */
function windowsScript(pids) {
  return [
    '$starts = @{}',
    `foreach ($id in @(${pids.map(Number).join(',')})) { ` +
      'try { $starts[[int]$id] = (Get-Process -Id $id -ErrorAction Stop).StartTime.ToFileTimeUtc().ToString() } ' +
      "catch { $starts[[int]$id] = '' } }",
    'Get-CimInstance Win32_Process | ' +
      "Select-Object ProcessId,Name,CommandLine,@{Name='StartTime';Expression={$starts[[int]$_.ProcessId]}} | " +
      'ConvertTo-Json -Compress',
  ].join('; ');
}

function parseWindowsList(json) {
  const parsed = JSON.parse(json);
  const list = Array.isArray(parsed) ? parsed : [parsed];
  return list.map((p) => ({
    pid: Number(p.ProcessId),
    cmd: String(p.CommandLine || p.Name || ''),
    startTime: p.StartTime || null,
  }));
}

/**
 * Running processes as [{ pid, cmd, startTime? }], or null if the scan failed.
 * Start times are read on Windows only, for the processes in `startTimesOf`.
 */
async function listProcesses(startTimesOf = []) {
  try {
    if (process.platform === 'win32') {
      return parseWindowsList(
        await execFileP(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            windowsScript(startTimesOf),
          ],
          SCAN_OPTIONS
        )
      );
    }
    const out = await execFileP('ps', ['-eo', 'pid=,args='], SCAN_OPTIONS);
    return out
      .split('\n')
      .map((line) => line.trim().match(/^(\d+)\s+(.*)$/))
      .filter(Boolean)
      .map((m) => ({ pid: Number(m[1]), cmd: m[2] }));
  } catch {
    return null;
  }
}

/**
 * Is `pid` alive? Prefer the scan snapshot (immune to PID reuse by unrelated
 * processes when combined with a cmd match upstream); fall back to signal 0.
 * Returns true / false, or null when it cannot be determined.
 */
function isPidAlive(pid, procs) {
  if (!Number.isFinite(pid) || pid == null) return null;
  if (procs) return procs.some((p) => p.pid === pid);
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM' ? true : false;
  }
}

/** What claude-sessions.js needs to know about a process. */
function processFacts(procs) {
  const byPid = new Map((procs ?? []).map((p) => [p.pid, p]));
  return {
    // A session can start after the snapshot, so ask again before "not running".
    isRunning: (pid) => byPid.has(pid) || isPidAlive(pid, null) === true,
    startTime: (pid) => byPid.get(pid)?.startTime ?? null,
  };
}

module.exports = {
  execFileP,
  isPidAlive,
  listProcesses,
  parseWindowsList,
  processFacts,
  windowsScript,
};
