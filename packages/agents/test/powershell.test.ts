import { describe, expect, it } from 'vitest';
import { startTimeCommand } from '../src/node/powershell';

describe('the command of the helper on Windows', () => {
  const env = {
    SystemRoot: 'C:\\Windows',
    PSModulePath: 'C:\\pwsh7\\Modules',
    PATH: 'x',
  };

  it('is one plain line that everybody can read', () => {
    expect(startTimeCommand(env)).toEqual({
      file: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      args: [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "while ($null -ne ($line = [Console]::In.ReadLine())) { $start = ''; try { $start = (Get-Process -Id ([int]$line) -ErrorAction Stop).StartTime.ToFileTimeUtc().ToString() } catch { }; [Console]::Out.WriteLine($line + ' ' + $start); [Console]::Out.Flush() }",
      ],
      env: { SystemRoot: 'C:\\Windows', PATH: 'x' },
    });
  });

  it('finds the names of the environment in any letters', () => {
    const its = startTimeCommand({ SYSTEMROOT: 'D:\\Win', psmodulepath: 'x' });
    expect(its?.file).toMatch(/^D:\\Win\\System32\\/);
    expect(its?.env).toEqual({ SYSTEMROOT: 'D:\\Win' });
  });

  it('is none when nothing says where Windows is', () => {
    expect(startTimeCommand({ PATH: 'x' })).toBeNull();
    expect(startTimeCommand({ SystemRoot: '' })).toBeNull();
  });
});
