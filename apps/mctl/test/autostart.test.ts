import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ENTRY,
  type System,
  checkAutostart,
  runAutostart,
} from '../src/commands/autostart';

/**
 * `mctl autostart` and its part of `mctl doctor`, with a registry that is a map. The real reg.exe, in a key of the test:
 * autostart.int.test.ts. A real logon needs a person.
 */

const RUN = 'HKCU\\KEY\\Run m-control';
const SWITCHES = 'HKCU\\KEY\\Explorer\\StartupApproved\\Run m-control';

let folder: string;
let values: Map<string, { type: string; data: string }>;
/** What a policy answers in the place of reg.exe. */
let forbidden: string | undefined;
let checked: ReturnType<System['run']>;
let out: string;
let err: string;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'autostart-'));
  fs.writeFileSync(path.join(folder, 'm-control-window.exe'), '');
  values = new Map();
  forbidden = undefined;
  checked = {
    status: 1,
    stdout: '  a screen\r\nNo window: the config says so.\r\n',
    stderr: '',
  };
  out = err = '';
  vi.spyOn(console, 'log').mockImplementation((t) => void (out += `${t}\n`));
  vi.spyOn(console, 'error').mockImplementation((t) => void (err += `${t}\n`));
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(folder, { recursive: true, force: true });
});

function regExe([command, key, ...options]: string[]) {
  const answer = (status: number, stdout = '', stderr = '') => ({
    status,
    stdout,
    stderr,
  });
  if (forbidden) return answer(1, '', forbidden);
  const of = (name: string) => options[options.indexOf(name) + 1];
  const id = `${key} ${of('/v')}`;
  if (command === 'add') {
    values.set(id, { type: of('/t'), data: of('/d') });
    return answer(0);
  }
  if (command === 'delete') return answer(values.delete(id) ? 0 : 1);
  if (!options.includes('/v')) return answer(0);
  const value = values.get(id);
  return value
    ? answer(
        0,
        `\r\nHKEY_CURRENT_USER\\x\r\n    m-control    ${value.type}    ${value.data}\r\n\r\n`
      )
    : answer(1, '', 'ERROR: not found');
}

/** As Node says it: its message has the whole path, with the folder of the user. */
const refused = () => ({
  status: null,
  stdout: '',
  stderr: `spawnSync ${path.join(folder, 'm-control-window.exe')} EPERM`,
  code: 'EPERM',
});

const system = (other: Partial<System> = {}): System => ({
  platform: 'win32',
  kind: 'installed',
  folder,
  key: 'HKCU\\KEY',
  node: process.execPath,
  run: (command, args) =>
    command.endsWith('reg.exe') ? regExe(args) : checked,
  ...other,
});
const autostart = (command: string, other?: Partial<System>) =>
  runAutostart(command.split(' '), system(other));

const switchTo = (first: string) =>
  values.set(SWITCHES, {
    type: 'REG_BINARY',
    data: `${first}0000001122334455667788`,
  });

describe('on and off', () => {
  it('writes one entry for the program whose path no update changes, and the Node to take', () => {
    expect(autostart('on')).toBe(0);
    expect([...values]).toEqual([
      [RUN, { type: 'REG_EXPAND_SZ', data: ENTRY }],
    ]);
    expect(ENTRY).toBe(
      '"%USERPROFILE%\\.m-control\\window\\m-control-window.exe"'
    );
    expect(fs.readFileSync(path.join(folder, 'node.txt'), 'utf8')).toBe(
      fs.realpathSync.native(process.execPath)
    );
    expect(out).toContain('OK The autostart is on');
    expect(out).toContain('No window: the config says so.');
    expect(out).toContain('mctl autostart off');
  });

  it('is on once after two times, and leaves nothing when it is off', () => {
    autostart('on');
    expect(autostart('on')).toBe(0);
    expect(values.size).toBe(1);
    switchTo('02');
    expect(autostart('off')).toBe(0);
    expect(values.size).toBe(0);
    expect(out).toContain('OK The autostart is off');
    expect(autostart('off')).toBe(0);
    expect(out).toContain('off already');
  });

  it('is on again when it was switched off in the Task Manager', () => {
    autostart('on');
    switchTo('03');
    expect(autostart('status')).toBe(1);
    expect(err).toContain('switched off in the Task Manager');
    expect(autostart('on')).toBe(0);
    expect(autostart('status')).toBe(0);
  });

  it('can be turned off when its program is gone', () => {
    autostart('on');
    fs.rmSync(path.join(folder, 'm-control-window.exe'));
    expect(autostart('off')).toBe(0);
    expect(values.size).toBe(0);
  });
});

describe('it changes nothing and exits with 1', () => {
  afterEach(() => expect(values.size).toBe(0));

  it.each(['on --demo', 'on --demo=twenty', '--demo'])('%s', (command) => {
    expect(autostart(command)).toBe(1);
    expect(err).toContain('never for a demo');
  });

  it('from a checkout', () => {
    expect(autostart('on', { kind: 'checkout' })).toBe(1);
    expect(err).toContain('Use the installed mctl');
  });

  it.each(['on', 'off', 'status'])('%s on Linux', (command) => {
    expect(autostart(command, { platform: 'linux' })).toBe(1);
    expect(err).toContain('no autostart for this system yet');
  });

  it('without the program', () => {
    fs.rmSync(path.join(folder, 'm-control-window.exe'));
    expect(autostart('on')).toBe(1);
    expect(err).toContain('Run the installer again');
  });

  it('with a program that Windows does not let start', () => {
    checked = refused();
    expect(autostart('on')).toBe(1);
    expect(err).toContain('EPERM');
    expect(err).toContain('Nothing was changed');
    expect(out).toBe('');
    expect(fs.existsSync(path.join(folder, 'node.txt'))).toBe(false);
  });

  it.each([
    'HKLM\\Software\\x',
    'HKCU',
    'HKCU\\',
    '\\\\other\\HKCU\\x',
    'HKCUx\\y',
    'x',
  ])('with the key %s, which is not below HKEY_CURRENT_USER', (key) => {
    for (const command of ['on', 'off', 'status'])
      expect(autostart(command, { key })).toBe(1);
    expect(err).toContain('M_CONTROL_AUTOSTART_KEY');
    expect(doctor({ key })).toEqual([
      expect.stringMatching(/^fail: .*M_CONTROL_AUTOSTART_KEY/),
    ]);
  });

  it.each(['', 'start', 'on now', 'toString'])('with "%s"', (command) => {
    expect(autostart(command)).toBe(1);
    expect(err).toContain('mctl autostart status');
  });

  it.each(['on', 'off', 'status'])(
    'where a policy forbids it: %s',
    (command) => {
      forbidden = 'ERROR: Registry editing has been disabled.';
      expect(autostart(command)).toBe(1);
      expect(err).toContain('Registry editing has been disabled');
      expect(err).toContain('no way around it');
      expect(out).toBe('');
    }
  );
});

/** What doctor says, each line with its kind. */
function doctor(other?: Partial<System>): string[] {
  const lines: string[] = [];
  const as = (kind: string) => (text: string) =>
    void lines.push(`${kind}: ${text}`);
  checkAutostart(
    { ok: as('ok'), warn: as('warn'), fail: as('fail') },
    system(other)
  );
  return lines;
}

describe('its state', () => {
  it('is off', () => {
    expect(autostart('status')).toBe(1);
    expect(out).toContain('mctl autostart on');
    expect(doctor()).toEqual([expect.stringMatching(/^ok: off/)]);
  });

  it('is on, with what the program says about the window', () => {
    autostart('on');
    out = '';
    expect(autostart('status')).toBe(0);
    expect(out).toContain('The autostart is on');
    expect(out).toContain('No window: the config says so.');
    expect(doctor()).toEqual([
      expect.stringMatching(/^ok: on/),
      'ok: No window: the config says so.',
    ]);
  });

  it('is changed by hand', () => {
    const data = 'C:\\somewhere\\else.exe';
    values.set(RUN, { type: 'REG_SZ', data });
    expect(autostart('status')).toBe(1);
    expect(err).toContain(data);
    expect(err).toContain('mctl autostart on');
    // Its output gets pasted.
    const said = doctor().join('\n');
    expect(said).toMatch(/^fail: its entry/);
    expect(said).not.toContain('else.exe');
  });

  it('is switched off in the Task Manager', () => {
    autostart('on');
    switchTo('03');
    expect(doctor()).toEqual([expect.stringMatching(/^warn: it is switched/)]);
  });

  it('is on without a program, so that nothing would start', () => {
    autostart('on');
    fs.rmSync(path.join(folder, 'm-control-window.exe'));
    expect(autostart('status')).toBe(1);
    expect(doctor()).toEqual([expect.stringMatching(/^fail: .*not there/)]);
  });

  it('is on with a program that Windows refuses, and no message has its path', () => {
    autostart('on');
    checked = refused();
    expect(autostart('status')).toBe(1);
    expect(err).not.toContain(folder);
    expect(doctor()).toEqual([expect.stringMatching(/^fail: .*EPERM/)]);
    expect(doctor()[0]).not.toContain(folder);
  });

  it('is on with a config that names no screen that can be', () => {
    autostart('on');
    checked = {
      status: 2,
      stdout: 'No window: "window.screen" …\n',
      stderr: '',
    };
    expect(doctor()[1]).toMatch(/^fail: No window/);
  });

  it('is on with a Node that is gone', () => {
    autostart('on');
    fs.writeFileSync(path.join(folder, 'node.txt'), path.join(folder, 'gone'));
    expect(doctor()).toHaveLength(3);
    expect(doctor()[2]).toMatch(/^warn: The Node/);
    expect(doctor()[2]).not.toContain(folder);
  });

  it('cannot be read', () => {
    forbidden = 'no';
    expect(doctor()).toEqual([expect.stringMatching(/^warn: nobody knows/)]);
  });
});
