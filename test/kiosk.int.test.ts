import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * What the window that covers one screen decides by itself: its screen, its addresses, its log, and when the hub is started. The
 * tests are in C#, in apps/kiosk/test/RulesTests.cs and KeeperTests.cs, and the compiler of Windows compiles them here as the installer compiles the window.
 * The window itself, with a finger and the real WebView2: scripts/smoke-kiosk.mjs.
 */
describe.skipIf(process.platform !== 'win32')('the rules of the window', () => {
  const kiosk = path.resolve(__dirname, '../apps/kiosk');
  const windows = process.env['WINDIR'] ?? 'C:\\Windows';
  const csc = path.join(
    windows,
    'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
  );
  let folder: string;

  beforeAll(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kiosk-'));
  });

  afterAll(() => {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  });

  /** Compiles a file of tests with what it tests, runs it, and gives the lines that it printed. */
  function run(tests: string, tested: string[], ...args: string[]): string[] {
    const program = path.join(folder, `${tests}.exe`);
    const sources = [
      ...tested.map((name) => `src/${name}.cs`),
      `test/${tests}.cs`,
    ];
    const compiled = spawnSync(
      csc,
      [
        ...['/nologo', '/warnaserror+', '/utf8output', `/out:${program}`],
        ...sources.map((file) => path.join(kiosk, file)),
      ],
      { encoding: 'utf8' }
    );
    expect(compiled.stdout).toBe('');
    expect(compiled.status).toBe(0);

    const { status, stdout } = spawnSync(program, args, { encoding: 'utf8' });

    const lines = stdout.trim().split(/\r?\n/);
    expect(lines.filter((line) => !line.startsWith('ok '))).toEqual([]);
    expect(status).toBe(0);
    return lines;
  }

  it('pass every test in RulesTests.cs', () => {
    const lines = run('RulesTests', ['Screens', 'Rules', 'Log']);

    expect(lines.length).toBeGreaterThan(20);
  }, 60_000);

  // About 8 s, because it waits as the program does. Without it, nobody would miss a stop that the program does not hand over.
  it('pass every test in KeeperTests.cs', () => {
    const tested = ['Screens', 'Rules', 'Log', 'Hub', 'Keeper'];

    const lines = run('KeeperTests', tested, process.execPath);

    expect(lines).toHaveLength(7);
  }, 60_000);
});
