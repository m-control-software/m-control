import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askHub, hubRecordFile } from '@m-control/core';
import { runHub } from '../src/commands/hub';

/**
 * `mctl hub status` when no hub answers. A hub can start or end while it is asked, and here
 * that happens at exactly that moment. Real hubs: test/hub-*.int.test.ts.
 */

vi.mock('@m-control/core', async (original) => ({
  ...(await original<typeof import('@m-control/core')>()),
  askHub: vi.fn(),
}));

let state: string;
let output: string;

beforeEach(() => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub status-'));
  vi.stubEnv('M_CONTROL_STATE_DIR', state);
  output = '';
  vi.spyOn(console, 'log').mockImplementation((text: string) => {
    output += `${text}\n`;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

const write = (pid: number) =>
  fs.writeFileSync(
    hubRecordFile(state),
    JSON.stringify({ pid, version: '1', root: 'x', since: `${pid}` })
  );
const remove = () => fs.rmSync(hubRecordFile(state));

/** Runs it while nobody answers, and does `meanwhile` at the moment of the question. */
async function status(meanwhile: () => void): Promise<string> {
  vi.mocked(askHub).mockImplementation(async () => {
    meanwhile();
    return { outcome: 'nobody' };
  });
  expect(await runHub(['status'])).toBe(1);
  expect(output).toContain('No hub runs');
  return output;
}

describe('the hub before', () => {
  const UNCLEAN = 'did not stop cleanly';

  it('did not stop cleanly when its record is still there', async () => {
    write(1);
    expect(await status(() => undefined)).toContain(UNCLEAN);
  });

  it('is not a hub that begins to start right now', async () => {
    expect(await status(() => write(2))).not.toContain(UNCLEAN);
  });

  it('is not a hub that takes over from one that crashed', async () => {
    write(1);
    expect(await status(() => write(2))).not.toContain(UNCLEAN);
  });

  it('is not a hub that stops cleanly right now', async () => {
    write(1);
    expect(await status(remove)).not.toContain(UNCLEAN);
  });
});

describe('a demo hub next to it', () => {
  const isDemo = (folder: string) => path.basename(folder) === 'demo';

  it('is no reason to fail when it cannot be asked', async () => {
    vi.mocked(askHub).mockImplementation(async (folder) => {
      if (isDemo(folder)) throw new Error('EACCES');
      return { outcome: 'nobody' };
    });
    expect(await runHub(['status'])).toBe(1);
    expect(output).toBe('No hub runs.\nStart it with: mctl hub start\n');
  });

  it('is heard also when this process stood still for longer than its limit', async () => {
    const status = { demo: true, port: 5, phase: 'running', pid: 1 };
    vi.mocked(askHub).mockImplementation(async (folder) => {
      if (!isDemo(folder)) return { outcome: 'nobody' };
      // The answer is there, and nobody could read it: it comes with the next turn of the loop.
      const wait = new Int32Array(new SharedArrayBuffer(4));
      setTimeout(() => Atomics.wait(wait, 0, 0, 700), 1);
      await new Promise((resolve) => setTimeout(resolve, 600));
      return { outcome: 'answered', status } as never;
    });
    await runHub(['status']);
    expect(output).toContain(
      'A demo hub runs: http://127.0.0.1:5 (mctl hub stop --demo)'
    );
  });

  it('does not hide what keeps the real one from being asked', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(askHub).mockImplementation(async (folder) => {
      if (!isDemo(folder)) throw new Error('EACCES: the folder');
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { outcome: 'nobody' };
    });
    expect(await runHub(['status'])).toBe(1);
    expect(String(errors.mock.calls[0][0])).toContain(
      "'mctl hub status' failed: EACCES: the folder"
    );
  });
});
