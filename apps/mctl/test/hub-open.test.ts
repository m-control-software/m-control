import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type HubSecretAnswer,
  type HubStatus,
  askHub,
  askHubForSecret,
} from '@m-control/core';
import { runHub } from '../src/commands/hub';
import {
  isAddressHere,
  launchOf,
  openFileOf,
  writeOpenFile,
} from '../src/commands/hub-open';

/**
 * `mctl hub open` without a hub and without a browser: the command of each system, the file, and
 * answers of a hub that cannot be had on demand. Real hubs: test/hub-open.int.test.ts.
 */

vi.mock('@m-control/core', async (original) => ({
  ...(await original<typeof import('@m-control/core')>()),
  askHub: vi.fn(),
  askHubForSecret: vi.fn(),
}));

const CODE = 'a-code_of-the-tests';

let state: string;
let stdout: string;
let stderr: string;

beforeEach(() => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub open-'));
  vi.stubEnv('M_CONTROL_STATE_DIR', state);
  stdout = stderr = '';
  vi.spyOn(console, 'log').mockImplementation((text) => (stdout += text));
  vi.spyOn(console, 'error').mockImplementation((text) => (stderr += text));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.mocked(askHubForSecret).mockReset();
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

describe('launchOf', () => {
  const file = 'C:\\Users\\A B\\.m-control\\state\\open.html';

  it('names the program of Windows by its full path, without a window', () => {
    expect(launchOf(file, 'win32', { SystemRoot: 'D:\\Win' })).toEqual({
      command: 'D:\\Win\\System32\\rundll32.exe',
      args: ['shell32.dll,ShellExec_RunDLL', file],
      options: { windowsHide: true },
    });
    expect(launchOf(file, 'win32', {}).command).toBe(
      'C:\\Windows\\System32\\rundll32.exe'
    );
  });

  it('lets the program of Linux live on by itself', () => {
    expect(launchOf('/home/a b/open.html', 'linux')).toEqual({
      command: 'xdg-open',
      args: ['/home/a b/open.html'],
      options: { detached: true },
    });
  });
});

describe('isAddressHere', () => {
  it.each([
    'http://127.0.0.1:4200',
    'http://127.0.0.1:4200/',
    'http://localhost:1',
    'http://localhost:65535',
  ])('takes %s', (address) => {
    expect(isAddressHere(address)).toBe(true);
  });

  it.each([
    '',
    'https://example.org',
    'https://127.0.0.1:4200',
    'http://example.org:4200',
    'http://127.0.0.1',
    'http://127.0.0.1:0',
    'http://127.0.0.1:65536',
    'http://127.0.0.1:4200/x',
    'http://127.0.0.1:4200#x',
    'http://127.0.0.1:4200?x',
    'http://127.0.0.1:4200@example.org',
    'http://x@127.0.0.1:4200',
    'http://localhost.example.org:4200',
    'http://127.0.0.2:4200',
    'http://[::1]:4200',
    'http://127.0.0.1:4200"><script>',
    ' http://127.0.0.1:4200',
    'http://127.0.0.1:4200\n',
    'file:///etc/passwd',
  ])('refuses %j', (address) => {
    expect(isAddressHere(address)).toBe(false);
  });
});

describe('writeOpenFile', () => {
  it('leads to the address, with the code after #', () => {
    const file = writeOpenFile(state, 'http://127.0.0.1:1234/', CODE);
    expect(file).toBe(path.join(state, 'open.html'));
    expect(fs.readFileSync(file, 'utf-8')).toContain(
      `content="0;url=http://127.0.0.1:1234/#code=${CODE}"`
    );
  });

  it.skipIf(process.platform === 'win32')(
    'is for the user alone, also when an older one was not',
    () => {
      fs.writeFileSync(openFileOf(state), 'x', { mode: 0o644 });
      const file = writeOpenFile(state, 'http://127.0.0.1:1', CODE);
      expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    }
  );
});

describe('mctl hub open', () => {
  const answers = (...list: HubSecretAnswer<'code'>[]) => {
    const last = list.pop() as HubSecretAnswer<'code'>;
    const mock = vi.mocked(askHubForSecret).mockResolvedValue(last);
    for (const answer of list) mock.mockResolvedValueOnce(answer);
  };
  const says = (more: Partial<HubStatus>) =>
    vi.mocked(askHub).mockResolvedValue({
      outcome: 'answered',
      status: { phase: 'running', port: 5, pid: 5, ...more } as HubStatus,
    });
  beforeEach(() => says({}));

  it('opens no demo without --demo, also when only the hub itself says so', async () => {
    says({ demo: true });
    expect(await runHub(['open', '--no-browser'])).toBe(1);
    expect(stderr).toContain('belongs to a demo hub');
    expect(stderr).toContain('Nothing was opened.');
    expect(askHubForSecret).not.toHaveBeenCalled();
    expect(fs.readdirSync(state)).toEqual([]);
  });

  it('asks for no code when the first question has no answer', async () => {
    vi.mocked(askHub).mockResolvedValue({ outcome: 'silent', reason: 'x' });
    expect(await runHub(['open'])).toBe(1);
    expect(stderr).toContain('it does not answer (x)');
    expect(askHubForSecret).not.toHaveBeenCalled();
  });

  const starting = { outcome: 'refused', reason: 'NOT_RUNNING' } as const;
  const handedOut = {
    outcome: 'answered',
    secret: { code: CODE, port: 1234 },
  } as const;
  const root = (status: number) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status }))
    );
  const isThere = () => fs.existsSync(openFileOf(state));

  it('waits for a hub that is on its way', async () => {
    answers(starting, starting, handedOut);
    root(200);
    expect(await runHub(['open', '--no-browser'])).toBe(0);
    expect(stdout).toBe(openFileOf(state));
    expect(isThere()).toBe(true);
  });

  it('gives up on one that is not ready after 3 seconds', async () => {
    vi.useFakeTimers();
    answers(starting);
    const done = runHub(['open']);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await done).toBe(1);
    vi.useRealTimers();
    expect(stderr).toContain('starting or stopping');
    expect(isThere()).toBe(false);
  });

  it('says of an older hub how to replace it', async () => {
    answers({ outcome: 'refused', reason: 'UNKNOWN_COMMAND' });
    expect(await runHub(['open'])).toBe(1);
    expect(stderr).toContain('older than this mctl');
    expect(stderr).toContain('mctl hub stop');
    // One that hands out a code, and has no page yet: `/` is a path that it does not know.
    stderr = '';
    answers(handedOut);
    root(401);
    expect(await runHub(['open'])).toBe(1);
    expect(stderr).toContain('older than this mctl');
    expect(isThere()).toBe(false);
  });

  it('leads to a hub that has lost its page, which says what to do', async () => {
    answers(handedOut);
    root(503);
    expect(await runHub(['open', '--no-browser'])).toBe(0);
  });

  it.each([
    [{ outcome: 'silent', reason: 'no answer' }, 'it does not answer'],
    [{ outcome: 'unreachable' }, 'it cannot be reached'],
    [{ outcome: 'nobody' }, 'mctl hub start'],
  ] as const)('opens nothing for %j', async (answer, text) => {
    answers(answer);
    expect(await runHub(['open'])).toBe(1);
    expect(stderr).toContain(text);
    expect(isThere()).toBe(false);
  });

  it('asks nobody when --at is an address elsewhere', async () => {
    expect(await runHub(['open', '--at=https://example.org'])).toBe(1);
    expect(stderr).toContain('http://127.0.0.1:<port>');
    expect(askHubForSecret).not.toHaveBeenCalled();
  });

  it('leads to the page of a dev server, with a code of the hub', async () => {
    answers(handedOut);
    const at = '--at=http://localhost:4200';
    expect(await runHub(['open', at, '--no-browser'])).toBe(0);
    expect(fs.readFileSync(openFileOf(state), 'utf-8')).toContain(
      `url=http://localhost:4200/#code=${CODE}"`
    );
  });

  it.each([
    ['--print'],
    ['now'],
    ['--no-browser', '--no-browser'],
    ['--at=http://localhost:1', '--at=http://localhost:2'],
    ['--at'],
  ])('shows how to use it for %s %s, and asks nobody', async (...options) => {
    expect(await runHub(['open', ...options])).toBe(1);
    expect(stderr).toContain('mctl hub open');
    expect(stderr).toContain('--no-browser');
    expect(askHubForSecret).not.toHaveBeenCalled();
  });
});
