import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { compile } from './hub-sandbox';

/** `measure-sessions.mjs --logs` reads the real chats of whoever runs it. So it prints numbers only. */

const MARK = 'zebra';
const KB = 1024;

/** A checkout with this script and what it needs, made from the sources. */
let root: string;
const script = () => path.join(root, 'scripts', 'measure-sessions.mjs');
beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'measure-'));
  compile('packages/agents/src', path.join(root, 'packages/agents/dist'));
  const core = path.join(root, 'node_modules/@m-control/core');
  compile('packages/core/src', core);
  fs.writeFileSync(path.join(core, 'package.json'), '{"main":"index.js"}');
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.copyFileSync(
    path.join(__dirname, '../scripts/measure-sessions.mjs'),
    script()
  );
}, 60_000);
afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
});

let home: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), `${MARK}-`));
});
afterEach(() => {
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 10 });
});

/** Never with the folder of whoever runs this test. */
function measure(args: string[], more: NodeJS.ProcessEnv = {}) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    ...more,
  };
  if (!more.CLAUDE_CONFIG_DIR) delete env.CLAUDE_CONFIG_DIR;
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [script(), ...args],
    { encoding: 'utf-8', env }
  );
  return { status, stdout, all: stdout + stderr };
}

const line = (change: Record<string, unknown> = {}) =>
  `${JSON.stringify({
    type: 'assistant',
    timestamp: '2026-12-31T08:00:00.000Z',
    message: { stop_reason: 'end_turn', content: `${MARK} text` },
    ...change,
  })}\n`;
const filled = (bytes: number) =>
  `${JSON.stringify({ type: 'x', [MARK]: MARK.repeat(bytes / 5) })}\n`;

function write(config: string, name: string, text: string) {
  const folder = path.join(config, 'projects', `-${MARK}-shop`);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, name), text);
}

describe('measure-sessions --logs', () => {
  it.each([
    ['in the home folder', '.claude', false],
    ['in the folder of the variable', 'other', true],
  ])(
    'says how far the last messages are from the end, %s',
    (_where, folder, isNamed) => {
      const config = path.join(home, folder);
      write(config, 'aaaaaaaa-1.jsonl', line() + filled(100 * KB));
      // Above what the hub reads, and the later one in the file is the earlier one.
      write(
        config,
        'aaaaaaaa-2.jsonl',
        filled(400 * KB) +
          line() +
          line({ timestamp: '2026-12-31T07:00:00.000Z' }) +
          filled(600 * KB)
      );
      write(config, 'aaaaaaaa-3.jsonl', filled(10 * KB));
      write(config, `${MARK}.key`, MARK);
      fs.mkdirSync(path.join(config, 'projects', 'b', 'folder.jsonl'), {
        recursive: true,
      });
      const { status, stdout, all } = measure(
        ['--logs'],
        isNamed ? { CLAUDE_CONFIG_DIR: config } : {}
      );
      expect(all).not.toContain(MARK);
      expect(all).not.toContain('aaaaaaaa');
      expect(status).toBe(0);
      expect(stdout).toMatch(/^3 logs, and 2 of them have a message\./);
      expect(stdout).toMatch(/end is 60\d kB/);
      expect(stdout).toMatch(/1 of them is further than the 256 kB/);
    }
  );

  it('says so when there is no log', () => {
    expect(measure(['--logs'])).toMatchObject({
      status: 0,
      stdout: expect.stringMatching(/^0 logs/),
    });
  });

  it('says nothing of a path when something cannot be read', () => {
    const config = path.join(home, '.claude');
    fs.mkdirSync(config);
    fs.writeFileSync(path.join(config, 'projects'), '');
    const { status, all } = measure(['--logs']);
    expect(status).toBe(1);
    expect(all).toContain('cannot be listed');
    expect(all).not.toContain(MARK);
  });

  it('refuses what it does not know', () => {
    const { status, all } = measure([`--${MARK}`]);
    expect(status).toBe(2);
    expect(all).toContain('--logs');
  });
});
