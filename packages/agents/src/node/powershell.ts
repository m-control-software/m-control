import { spawn } from 'child_process';
import * as path from 'path';
import { MControlError } from '@m-control/core';
import type { StartChild } from '../start-times';

/**
 * Answers each PID with its start time as a FILETIME, until its input ends. So it ends with the hub,
 * whatever ends that. It is on the command line as it is here, so that everybody can read what
 * runs, and has no double quotes, which would need escaping there.
 */
const SCRIPT = [
  'while ($null -ne ($line = [Console]::In.ReadLine())) {',
  "$start = '';",
  'try { $start = (Get-Process -Id ([int]$line) -ErrorAction Stop).StartTime.ToFileTimeUtc().ToString() } catch { };',
  "[Console]::Out.WriteLine($line + ' ' + $start);",
  '[Console]::Out.Flush() }',
].join(' ');

export type Env = Readonly<Record<string, string | undefined>>;

export interface Command {
  readonly file: string;
  readonly args: readonly string[];
  readonly env: Env;
}

export const startTimeCommand = (env: Env): Command | null =>
  powerShell(env, SCRIPT);

/** The PowerShell that is part of every Windows. null: nothing says where Windows is. */
export function powerShell(env: Env, script: string): Command | null {
  const is = (name: string) => (key: string) =>
    key.toLowerCase() === name.toLowerCase();
  const windows = env[Object.keys(env).find(is('SystemRoot')) ?? ''];
  if (!windows) return null;
  return {
    // By its whole path: a name alone is looked for in the working directory first.
    file: path.win32.join(
      windows,
      'System32/WindowsPowerShell/v1.0/powershell.exe'
    ),
    args: ['-NoProfile', '-NonInteractive', '-Command', script],
    // PowerShell 7 leaves its own modules there, and 5.1 cannot load them.
    env: Object.fromEntries(
      Object.entries(env).filter(([key]) => !is('PSModulePath')(key))
    ),
  };
}

/** `over`: when nobody is there any more to answer. With `close`, all that it has said is here by then. */
export const startProgram =
  (command: Command | null, over: 'exit' | 'close' = 'exit'): StartChild =>
  (on) => {
    if (command === null)
      throw new MControlError(
        'The variable SystemRoot is not set, so nobody knows where the PowerShell of Windows is. Start the hub with it.',
        'AGENT_NO_SYSTEM_ROOT'
      );
    const child = spawn(command.file, [...command.args], {
      env: command.env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const gone = () =>
      on.gone(child.pid === undefined ? 'not-started' : 'ended');
    child.on('error', gone);
    child.on(over, gone);
    // It can end between two questions.
    child.stdin.on('error', gone);
    child.stdout.setEncoding('latin1').on('data', on.text);
    return {
      pid: child.pid ?? null,
      write: (text) => void child.stdin.write(text),
      end: () => {
        child.stdin.end();
        child.kill();
      },
    };
  };
