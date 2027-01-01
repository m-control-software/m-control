import { spawnSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ENTRY,
  checkAutostart,
  runAutostart,
  runProgram,
} from '../src/commands/autostart';

/**
 * `mctl autostart` with the real reg.exe, in a key of the test and never in the list of what starts at logon. The rest of what it
 * says and does: autostart.test.ts.
 */
describe.skipIf(process.platform !== 'win32')('the registry of Windows', () => {
  let key: string;
  let folder: string;
  let out: string;

  beforeEach(() => {
    key = `Software\\m-control-test-${randomUUID()}`;
    // With a letter that the code page of reg.exe may not have.
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'autostart ł-'));
    fs.writeFileSync(path.join(folder, 'm-control-window.exe'), '');
    out = '';
    vi.spyOn(console, 'log').mockImplementation((t) => void (out += `${t}\n`));
    vi.spyOn(console, 'error').mockImplementation(
      (t) => void (out += `${t}\n`)
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    reg('delete', `HKCU\\${key}`, '/f');
    fs.rmSync(folder, { recursive: true, force: true });
  });

  const reg = (...args: string[]) =>
    spawnSync('reg.exe', args, { encoding: 'utf8' });
  const system = () => ({
    platform: 'win32' as const,
    kind: 'installed' as const,
    folder,
    key: `HKCU\\${key}`,
    node: process.execPath,
    run(command: string, args: string[]) {
      if (!command.endsWith('reg.exe'))
        return { status: 1, stdout: 'No window: a test.\n', stderr: '' };
      const r = spawnSync(command, args, { encoding: 'utf8' });
      return { status: r.status, stdout: r.stdout, stderr: r.stderr };
    },
  });
  const autostart = (command: string) => runAutostart([command], system());

  it('gets one entry, which can be switched off and on, and nothing is left', () => {
    const run = `HKCU\\${key}\\Run`;
    const switches = `HKCU\\${key}\\Explorer\\StartupApproved\\Run`;
    expect(autostart('status')).toBe(1);

    expect(autostart('on')).toBe(0);
    const { stdout } = reg('query', run);
    expect(stdout).toContain(`    m-control    REG_EXPAND_SZ    ${ENTRY}`);
    expect(autostart('status')).toBe(0);

    // As the Task Manager writes it.
    const off = '030000001122334455667788';
    reg(
      'add',
      switches,
      '/v',
      'm-control',
      '/t',
      'REG_BINARY',
      '/d',
      off,
      '/f'
    );
    expect(autostart('status')).toBe(1);
    expect(out).toContain('switched off in the Task Manager');
    expect(autostart('on')).toBe(0);
    expect(autostart('status')).toBe(0);

    reg('add', run, '/v', 'm-control', '/t', 'REG_SZ', '/d', 'x.exe', '/f');
    const fail = vi.fn();
    checkAutostart({ ok: vi.fn(), warn: vi.fn(), fail }, system());
    expect(fail).toHaveBeenCalledOnce();

    expect(autostart('off')).toBe(0);
    expect(autostart('off')).toBe(0);
    for (const where of [run, switches])
      expect(reg('query', where, '/v', 'm-control').status).toBe(1);
  });

  it('is asked in the same way for the entry as Windows expands it', () => {
    expect(autostart('on')).toBe(0);
    const r = spawnSync(
      'powershell',
      [
        ...['-NoProfile', '-NonInteractive', '-Command'],
        `(Get-ItemProperty 'HKCU:\\${key}\\Run').'m-control'`,
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, USERPROFILE: 'X:\\somebody', PSModulePath: '' },
      }
    );
    expect(r.stdout.trim()).toBe(
      '"X:\\somebody\\.m-control\\window\\m-control-window.exe"'
    );
  });
});

// No stand-in here: what Node says of a program that does not start has the whole path of it.
it('shows no path of a program that the system does not let start', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'somebody-'));
  try {
    const program = path.join(folder, 'm-control-window.exe');
    fs.writeFileSync(program, 'no program');
    expect(spawnSync(program).error?.message).toContain(folder);
    const fail = vi.fn();
    const key = `HKCU\\x`;
    checkAutostart(
      { ok: vi.fn(), warn: vi.fn(), fail },
      {
        platform: 'win32',
        kind: 'installed',
        folder,
        key,
        node: process.execPath,
        run: (command, args) =>
          command.endsWith('reg.exe')
            ? {
                status: args[1].endsWith('\\StartupApproved\\Run') ? 1 : 0,
                stdout: `    m-control    REG_EXPAND_SZ    ${ENTRY}\r\n`,
                stderr: '',
              }
            : runProgram(command, args),
      }
    );
    expect(fail).toHaveBeenCalledOnce();
    expect(fail.mock.calls[0][0]).toContain('does not let the program');
    expect(fail.mock.calls[0][0]).not.toContain(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
