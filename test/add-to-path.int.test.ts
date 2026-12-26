import { spawnSync } from 'child_process';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PathKey, userHasVariable } from './user-path';

/**
 * scripts/add-to-path.ps1, in both PowerShells that can run install.ps1. Everything
 * happens in a registry key of the test, never in the user's own PATH. Only the
 * announcement of a change goes to the real environment.
 */

const SCRIPT = path.resolve(__dirname, '..', 'scripts', 'add-to-path.ps1');
const FOLDER = 'C:\\Users\\someone\\.m-control';
// One that Windows has for every user, and that stands for a text.
const WITH_VARIABLES = '%SystemRoot%\\tools;C:\\bin;%NOT_SET_HERE%\\x';

/** Counts the announcements of a changed environment that reach a window. */
const LISTENER = `
Add-Type -ReferencedAssemblies $assemblies -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;
public class Listener : NativeWindow {
  public int Heard;
  public Listener() { CreateHandle(new CreateParams()); }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x1A && Marshal.PtrToStringAuto(m.LParam) == "Environment") Heard++;
    base.WndProc(ref m);
  }
}
'@
$listener = New-Object Listener
`;

describe.skipIf(process.platform !== 'win32').each([
  ['Windows PowerShell 5.1', 'powershell', "'System.Windows.Forms'"],
  [
    'PowerShell 7',
    'pwsh',
    "'System.Windows.Forms', 'System.Windows.Forms.Primitives', 'System.ComponentModel.Primitives', 'System.Runtime.InteropServices'",
  ],
])('add-to-path.ps1 in %s', { timeout: 60_000 }, (_name, shell, assemblies) => {
  let key: PathKey;

  beforeEach(() => {
    key = new PathKey();
  });

  afterEach(() => {
    key.remove();
  });

  function powershell(command: string): string {
    const r = spawnSync(
      shell,
      [
        ...'-NoProfile -NonInteractive -ExecutionPolicy Bypass'.split(' '),
        '-Command',
        `$ErrorActionPreference = 'Stop'; ${command}`,
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          M_CONTROL_TEST_HOME: 'C:\\Users\\someone',
          // The modules of PowerShell 7 break 5.1, and it finds its own.
          PSModulePath: undefined,
        },
      }
    );
    expect(r.status, r.stdout + r.stderr).toBe(0);
    return r.stdout.trim();
  }

  const add = () => `& '${SCRIPT}' -Folder '${FOLDER}' -Key '${key.name}'`;

  it('keeps the variables and the type, and adds the folder once', () => {
    key.set('REG_EXPAND_SZ', WITH_VARIABLES);
    const stored = {
      type: 'REG_EXPAND_SZ',
      value: `${WITH_VARIABLES};${FOLDER}`,
    };
    expect(powershell(`${add()}`)).toBe('True');
    expect(key.get()).toEqual(stored);
    expect(powershell(`${add()}`)).toBe('False');
    expect(key.get()).toEqual(stored);
  });

  it('keeps the type of a PATH that Windows does not expand', () => {
    key.set('REG_SZ', 'C:\\bin;');
    expect(powershell(add())).toBe('True');
    expect(key.get()).toEqual({ type: 'REG_SZ', value: `C:\\bin;${FOLDER}` });
  });

  it.each([
    '%M_CONTROL_TEST_HOME%\\.m-control;C:\\bin',
    `C:\\bin;${FOLDER.toUpperCase()}\\`,
    `"${FOLDER}";C:\\bin`,
  ])('changes nothing when the folder is there as %s', (value) => {
    key.set('REG_EXPAND_SZ', value);
    expect(powershell(add())).toBe('False');
    expect(key.get()).toEqual({ type: 'REG_EXPAND_SZ', value });
  });

  it('is not misled by a folder with a longer name', () => {
    key.set('REG_EXPAND_SZ', `${FOLDER}-old`);
    expect(powershell(add())).toBe('True');
    expect(key.get()?.value).toBe(`${FOLDER}-old;${FOLDER}`);
  });

  it('makes a PATH of one entry when there is none', () => {
    expect(powershell(add())).toBe('True');
    expect(key.get()).toEqual({ type: 'REG_EXPAND_SZ', value: FOLDER });
  });

  it('tells running programs about a change, and only then', () => {
    const heard = powershell(
      `$assemblies = @(${assemblies})\n${LISTENER}\n` +
        `$null = ${add()}; $first = $listener.Heard\n` +
        `$null = ${add()}; "$($first -gt 0) $($listener.Heard -eq $first)"`
    );
    expect(heard).toBe('True True');
  });

  it('leaves no variable behind in the real environment', () => {
    expect(powershell(add())).toBe('True');
    expect(userHasVariable('M_CONTROL_PATH_CHANGED')).toBe(false);
  });
});
