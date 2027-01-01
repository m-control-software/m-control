import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import {
  ConfigError,
  MControlError,
  describeInstallation,
  globalConfigPath,
} from '@m-control/core';
import { findRoot } from '../installation';
import type { Findings } from './doctor-profiles';

/**
 * mctl autostart on|off|status: one entry in the list of startup apps of this user, which Windows shows in the Task Manager.
 * It starts m-control-window.exe, which starts the hub and looks after it (ADR-0020). Windows only.
 *
 * It writes below HKEY_CURRENT_USER only, which needs no administrator rights, and with reg.exe, which a policy can forbid. Then it
 * says so and looks for no other way.
 */

const USAGE = `Usage:
  mctl autostart on       Start the hub after each logon, and the window on your second screen with it
  mctl autostart off      Start nothing of m-control by itself
  mctl autostart status   Show whether it is on, and which screen the window takes`;

const NAME = 'm-control';
/**
 * The same text for everybody, as in mctl.cmd. Windows puts the folder of the user in. So reg.exe never prints a name here
 * that its code page does not have, and the entry outlives every update.
 */
export const ENTRY =
  '"%USERPROFILE%\\.m-control\\window\\m-control-window.exe"';
const TYPE = 'REG_EXPAND_SZ';
const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion';
const RUN = '\\Run';
/** What the Task Manager writes when somebody switches an entry off there. */
const SWITCHES = '\\Explorer\\StartupApproved\\Run';

const LIMIT_MS = 15_000;

interface Ran {
  status: number | null;
  stdout: string;
  stderr: string;
  /** Why it did not start, such as EPERM. The message of Node has the path of the program, so nobody gets that one. */
  code?: string;
}

/** What this command needs to know of the computer. A test gives one of its own. */
export interface System {
  readonly platform: NodeJS.Platform;
  /** Which copy of m-control this is. null: it was copied on its own. */
  readonly kind: 'installed' | 'checkout' | null;
  /** The folder of the program, next to the config. */
  readonly folder: string;
  /** Above the two keys. A test names one of its own, also below HKEY_CURRENT_USER. */
  readonly key: string;
  readonly node: string;
  run(command: string, args: string[]): Ran;
}

function thisSystem(): System {
  const root = findRoot();
  return {
    platform: process.platform,
    kind: root === null ? null : describeInstallation(root).kind,
    folder: path.join(path.dirname(globalConfigPath()), 'window'),
    key: process.env['M_CONTROL_AUTOSTART_KEY'] || KEY,
    node: process.execPath,
    run: runProgram,
  };
}

export function runProgram(command: string, args: string[]): Ran {
  const r = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: LIMIT_MS,
    windowsHide: true,
  });
  return {
    status: r.status,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    code: r.error && ((r.error as NodeJS.ErrnoException).code ?? r.error.name),
  };
}

const programOf = ({ folder }: System) =>
  path.join(folder, 'm-control-window.exe');
/** In PowerShell, which needs the `&` before a path in quotes. */
const byHand = (system: System, option = '') =>
  `& "${programOf(system)}"${option}`;

/** The registry did not do what it was asked for. Its message is from Windows, in the language of Windows. */
class RegistryFault extends MControlError {
  constructor(message: string) {
    super(message, 'REGISTRY_FAULT');
  }
}

const faultOf = ({ stderr, code }: Ran) =>
  new RegistryFault(
    code
      ? `reg.exe did not start (${code})`
      : stderr.trim() || 'it said nothing'
  );

/** Throws for a key that is not one of this user. Only a test names another one than KEY. */
function checkKey({ key }: System): void {
  if (/^(?:HKCU|HKEY_CURRENT_USER)\\[^\\]/i.test(key)) return;
  throw new ConfigError(
    'M_CONTROL_AUTOSTART_KEY has to name a key below HKCU. It is for tests: unset it.'
  );
}

function reg(system: System, ...args: string[]): Ran {
  const windows = process.env['SystemRoot'] ?? 'C:\\Windows';
  return system.run(path.win32.join(windows, 'System32', 'reg.exe'), args);
}

/** A value, or undefined when it is not there. */
function read(system: System, key: string) {
  const r = reg(system, 'query', system.key + key, '/v', NAME);
  const [, type, data] =
    /^ {4}m-control {4}(REG_\w+) {4}(.*?)\r?$/m.exec(r.stdout) ?? [];
  if (r.status === 0 && type !== undefined) return { type, data };
  // reg.exe says with the same code that there is no value and that nobody may look. This key is always there.
  const always = reg(system, 'query', 'HKCU\\Software');
  if (always.status !== 0) throw faultOf(always);
  return undefined;
}

function remove(system: System, key: string): void {
  if (read(system, key) === undefined) return;
  const r = reg(system, 'delete', system.key + key, '/v', NAME, '/f');
  if (r.status !== 0) throw faultOf(r);
}

type State = 'on' | 'off' | 'switched off' | 'changed';

function stateOf(system: System): { is: State; entry?: string } {
  const entry = read(system, RUN);
  if (entry === undefined) return { is: 'off' };
  if (entry.data !== ENTRY || entry.type !== TYPE)
    return { is: 'changed', entry: entry.data };
  // 12 bytes, and the first one is odd when it is off. Windows writes none for an entry that nobody has switched.
  const byte = parseInt(read(system, SWITCHES)?.data.slice(0, 2) ?? '0', 16);
  return { is: byte % 2 === 1 ? 'switched off' : 'on' };
}

export function runAutostart(args: string[], system = thisSystem()): number {
  const [command, ...more] = args;
  const say = (text: string) => console.log(text);
  const fail = (text: string) => {
    console.error(text);
    return 1;
  };
  if (args.some((arg) => /^--demo(=|$)/.test(arg)))
    return fail(
      'The autostart is for the real hub only, never for a demo. Nothing was changed.\n' +
        'To start a demo: mctl hub start --demo'
    );
  const commands = { on: turnOn, off: turnOff, status };
  if (
    command === undefined ||
    !Object.hasOwn(commands, command) ||
    more.length > 0
  )
    return fail(USAGE);
  if (system.platform !== 'win32')
    return fail(
      'There is no autostart for this system yet, only for Windows. Nothing was changed.\n' +
        'Start the hub by hand: mctl hub start'
    );
  try {
    checkKey(system);
    return commands[command as keyof typeof commands](system, say, fail);
  } catch (err) {
    if (err instanceof ConfigError)
      return fail(`${err.message} Nothing was changed.`);
    if (!(err instanceof RegistryFault)) throw err;
    return fail(
      `The list of what starts at logon cannot be used: ${err.message}\n` +
        'A policy of your company can be the reason. m-control looks for no way around it.\n' +
        'Start the hub by hand: mctl hub start'
    );
  }
}

type Say = (text: string) => void;
type Fail = (text: string) => number;

function turnOn(system: System, say: Say, fail: Fail): number {
  if (system.kind !== 'installed')
    return fail(
      'This is the mctl of a checkout, and what starts at logon has to be the installed one. Nothing was changed.\n' +
        'Use the installed mctl: mctl autostart on. To install it: scripts\\install.ps1'
    );
  if (!fs.existsSync(programOf(system)))
    return fail(
      `The program for it is not there: ${programOf(system)}\n` +
        'Nothing was changed. Run the installer again: it makes the program, and says why when it cannot.'
    );
  // Before the entry: one that Windows does not let start would be a promise that nobody keeps.
  const program = askProgram(system);
  if (program.is === 'gone')
    return fail(`${program.text}. Nothing was changed.`);
  // The real path: a tool for versions of Node can give one to this terminal only.
  fs.writeFileSync(
    path.join(system.folder, 'node.txt'),
    fs.realpathSync.native(system.node)
  );
  const r = reg(
    system,
    ...['add', system.key + RUN, '/v', NAME, '/t', TYPE, '/d', ENTRY, '/f']
  );
  if (r.status !== 0) throw faultOf(r);
  // Switched off in the Task Manager some time ago. Now the user wants it.
  remove(system, SWITCHES);
  const { is } = stateOf(system);
  if (is !== 'on')
    return fail(
      `The entry was written, and it is ${is} all the same. Another program changes it. Look at: mctl autostart status`
    );
  say(
    'OK The autostart is on. After each logon the hub starts by itself, and again after a crash.'
  );
  say(`   ${program.text}`);
  say(
    `   It begins with the next logon. To have it now, in PowerShell: ${byHand(system)}\n` +
      '   To turn it off: mctl autostart off'
  );
  return 0;
}

function turnOff(system: System, say: Say): number {
  const before = stateOf(system).is;
  remove(system, RUN);
  // It can be left without an entry, when somebody has deleted that one by hand.
  remove(system, SWITCHES);
  if (before === 'off') {
    say('The autostart is off already.');
    return 0;
  }
  say(
    'OK The autostart is off, and nothing of m-control is left among what starts at logon.\n' +
      '   What runs now goes on. To end it: mctl hub stop\n' +
      `   And the window, in PowerShell: ${byHand(system, ' --stop')}`
  );
  return 0;
}

const TURN_ON = 'To put it right: mctl autostart on';

function status(system: System, say: Say, fail: Fail): number {
  const { is, entry } = stateOf(system);
  if (is === 'off') {
    say('The autostart is off. To turn it on: mctl autostart on');
    return 1;
  }
  if (is === 'changed')
    return fail(
      `The entry "${NAME}" in the list of startup apps is not the one of this m-control:\n  ${entry}\n` +
        `It would be:\n  ${ENTRY}\n${TURN_ON}`
    );
  if (is === 'switched off')
    return fail(
      `The autostart is switched off in the Task Manager (Startup apps). ${TURN_ON}`
    );
  const program = askProgram(system);
  if (program.is === 'gone') return fail(program.text);
  say('The autostart is on: the hub starts after each logon.');
  say(`  ${program.text}`);
  const node = nodeProblem(system);
  if (node) say(`  ${node}`);
  say(`  Its log: ${path.join(system.folder, 'window.log')}`);
  return 0;
}

/** What the program itself says about the window. It shows nothing for that. */
function askProgram(system: System): {
  is: 'fine' | 'gone' | 'wrong';
  text: string;
} {
  if (!fs.existsSync(programOf(system)))
    return {
      is: 'gone',
      text: 'The autostart is on, and its program is not there. Nothing starts at the next logon. Run the installer again',
    };
  const r = system.run(programOf(system), ['--check']);
  if (r.status === null || ![0, 1, 2].includes(r.status))
    return {
      is: 'gone',
      text:
        `Windows does not let the program of the autostart start (${r.code ?? `exit code ${r.status}`}). ` +
        'A virus scanner or a policy of your company can be the reason',
    };
  const said = r.stdout.trim().split(/\r?\n/).at(-1) ?? '';
  return { is: r.status === 2 ? 'wrong' : 'fine', text: said };
}

/** The Node that was written down can be gone after an update of Node. */
function nodeProblem({ folder }: System): string | undefined {
  const file = path.join(folder, 'node.txt');
  const node = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '';
  return fs.existsSync(node)
    ? undefined
    : 'The Node that it was turned on with is not there any more. It takes the one of your PATH now, if Windows has one at logon. To be sure: mctl autostart on';
}

/** For `mctl doctor` on Windows. What it says gets pasted, so it shows no entry and no path. */
export function checkAutostart(say: Findings, system = thisSystem()): void {
  let is: State;
  try {
    checkKey(system);
    ({ is } = stateOf(system));
  } catch (err) {
    if (err instanceof ConfigError) return say.fail(err.message);
    if (!(err instanceof RegistryFault)) throw err;
    return say.warn(
      'nobody knows whether it is on: the list of what starts at logon cannot be read. A policy of your company can be the reason'
    );
  }
  if (is === 'off')
    return say.ok('off. To start the hub after each logon: mctl autostart on');
  if (is === 'changed')
    return say.fail(
      `its entry in the list of startup apps is not the one that m-control writes. See it with: mctl autostart status. ${TURN_ON}`
    );
  if (is === 'switched off')
    return say.warn(
      `it is switched off in the Task Manager (Startup apps), so nothing starts at logon. ${TURN_ON}`
    );
  const program = askProgram(system);
  if (program.is === 'gone') return say.fail(program.text);
  say.ok('on: the hub starts after each logon');
  (program.is === 'wrong' ? say.fail : say.ok)(program.text);
  const node = nodeProblem(system);
  if (node) say.warn(node);
}
