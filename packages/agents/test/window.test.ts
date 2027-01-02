import { beforeEach, describe, expect, it } from 'vitest';
import {
  OPEN_FOLDER,
  SHOW_WINDOW,
  openFolderCommand,
  showWindowCommand,
} from '../src/node/window';
import type { Child, ChildEvents, StartChild } from '../src/start-times';
import { type Shown, WindowHelpers, readAnswer } from '../src/window';
import { FakeClock } from './fake-clock';
import { START } from './readings';
import { MARK } from './recording';

/** What is said to a helper, and what is believed of its answer. The helpers themselves: scripts/smoke-front.mjs. */

const FAILED = { outcome: 'failed', program: null };
const LATE = { outcome: 'late', program: null };
const FOLDER = String.raw`C:\work\a b, c & d; e %TEMP%`;

class FakeChild implements Child {
  readonly pid = 77;
  written = '';
  isEnded = false;
  constructor(readonly on: ChildEvents) {}
  write(text: string): void {
    this.written += text;
  }
  end(): void {
    this.isEnded = true;
  }
  /** It says this, and is gone. */
  says(text: string): void {
    this.on.text(text);
    this.on.gone('ended');
  }
}

let clock: FakeClock;
let started: { what: string; child: FakeChild }[];
let helpers: WindowHelpers;
beforeEach(() => {
  clock = new FakeClock();
  started = [];
  const start =
    (what: string): StartChild =>
    (on) => {
      const child = new FakeChild(on);
      started.push({ what, child });
      return child;
    };
  helpers = new WindowHelpers({
    clock,
    showWindow: start('window'),
    openFolder: start('folder'),
  });
});

describe('what a helper is given', () => {
  it('is a number and a start time for a window', async () => {
    const shown = helpers.show({ pid: 12, startTime: START });
    const [{ what, child }] = started;
    expect([what, child.written]).toEqual(['window', `12 ${START}\n`]);
    child.says('shown windows-terminal\r\n');
    expect(await shown).toEqual({
      outcome: 'shown',
      program: 'windows-terminal',
    });
  });

  it('is one line for a folder, as it is', async () => {
    const shown = helpers.openFolder(FOLDER);
    const [{ what, child }] = started;
    expect([what, child.written]).toEqual(['folder', `${FOLDER}\n`]);
    child.says('behind file-manager\n');
    expect(await shown).toEqual({ outcome: 'behind', program: 'file-manager' });
  });

  it.each([
    ['ticks since a boot', { pid: 12, startTime: '123456' }],
    ['a start time that is none', { pid: 12, startTime: `${START}; x` }],
    ['no number', { pid: NaN, startTime: START }],
    ['a number below one', { pid: -1, startTime: START }],
  ])('is never %s', async (_, process) => {
    expect(await helpers.show(process)).toEqual(FAILED);
    expect(started).toEqual([]);
  });

  it.each([
    ['a line break', 'C:\\work\nC:\\other'],
    ['the end of a text', 'C:\\work\0'],
    ['a quote', 'C:\\work" /select,"C:\\x'],
    ['a relative path', 'work\\shop'],
    ['the folder of a drive', 'C:work'],
    ['a path of Linux', '/work/shop'],
    ['nothing', ''],
    ['too much', `C:\\${'x'.repeat(40_000)}`],
  ])('is never a folder with %s', async (_, folder) => {
    expect(await helpers.openFolder(folder)).toEqual({
      outcome: 'no-folder',
      program: null,
    });
    expect(started).toEqual([]);
  });

  it.each(['C:\\', 'c:/work/shop', '\\\\server\\share', 'D:\\ł'])(
    'can be %s, and the helper decides',
    (folder) => {
      void helpers.openFolder(folder);
      expect(started[0].child.written).toBe(`${folder}\n`);
    }
  );
});

describe('an answer', () => {
  it.each<[string, Shown]>([
    ['not-found -\n', { outcome: 'not-found', program: null }],
    ['asked other\r\n', { outcome: 'asked', program: 'other' }],
    ['ended -\r\n', { outcome: 'ended', program: null }],
    ['not-local -\n', { outcome: 'not-local', program: null }],
    ['no-folder -\n', { outcome: 'no-folder', program: null }],
  ])('of %j is taken', (text, shown) => {
    expect(readAnswer(text)).toEqual(shown);
  });

  it.each([
    '',
    '\n',
    'shown',
    'shown vscode',
    'shown C:\\work\n',
    'shown rider64\n',
    'opened vscode\n',
    // Words of the hub itself.
    'demo -\n',
    'busy -\n',
    'late -\n',
    'shown vscode\nshown vscode\n',
    ' shown vscode\n',
    `shown vscode ${MARK}\n`,
  ])('of %j is none', (text) => {
    expect(readAnswer(text)).toEqual(FAILED);
  });
});

describe('a helper', () => {
  const ask = () => helpers.show({ pid: 12, startTime: START });

  it('is ended when it says nothing for ten seconds', async () => {
    let shown: unknown = null;
    void ask().then((answer) => (shown = answer));
    await clock.pass(9_999);
    expect([shown, started[0].child.isEnded]).toEqual([null, false]);
    await clock.pass(1);
    // It can have shown the window before it was ended, so this is no failure.
    expect([shown, started[0].child.isEnded]).toEqual([LATE, true]);
    // What comes later is for nobody.
    started[0].child.says('shown vscode\n');
  });

  it('is ended when it talks without an end', async () => {
    const shown = ask();
    started[0].child.on.text('x'.repeat(65));
    expect(await shown).toEqual(FAILED);
    expect(started[0].child.isEnded).toBe(true);
  });

  it('can say its words in parts', async () => {
    const shown = ask();
    started[0].child.on.text('shown vs');
    started[0].child.says('code\r\n');
    expect(await shown).toEqual({ outcome: 'shown', program: 'vscode' });
  });

  it('that cannot be started is a failure, and no error', async () => {
    const broken: StartChild = () => {
      throw new Error(MARK);
    };
    helpers = new WindowHelpers({
      clock,
      showWindow: broken,
      openFolder: broken,
    });
    expect(await ask()).toEqual(FAILED);
    expect(await helpers.openFolder(FOLDER)).toEqual(FAILED);
  });

  it('is ended by a stop, and there is no other one after it', async () => {
    const shown = ask();
    helpers.stop();
    expect(await shown).toEqual(FAILED);
    expect(started[0].child.isEnded).toBe(true);
    expect(await ask()).toEqual(FAILED);
    expect(started).toHaveLength(1);
  });
});

describe('the command of a helper', () => {
  const env = { SystemRoot: 'C:\\Windows', PSModulePath: 'x', PATH: 'y' };

  it.each([
    ['window', showWindowCommand(env), SHOW_WINDOW],
    ['folder', openFolderCommand(env), OPEN_FOLDER],
  ])('for a %s is one line that everybody can read', (_, command, script) => {
    expect(command).toEqual({
      file: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      args: ['-NoProfile', '-NonInteractive', '-Command', script],
      env: { SystemRoot: 'C:\\Windows', PATH: 'y' },
    });
    expect(script).not.toMatch(/["\n]/);
  });

  // What an antivirus looks for, and what the design promises.
  it.each([
    'Add-Type -TypeDefinition',
    'DllImport',
    'SendKeys',
    'SendInput',
    'AttachThreadInput',
    'AppActivate',
    'FromBase64String',
    'Invoke-Expression',
    'cmd',
  ])('has no %s', (word) => {
    expect(SHOW_WINDOW + OPEN_FOLDER).not.toContain(word);
  });
});
