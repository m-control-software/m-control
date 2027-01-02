import { type HubAnswer, type HubStatus, askHub } from '@m-control/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runHub } from '../src/commands/hub';
import { type Trial, tryProgram } from '../src/commands/hub-hooks';

/** What `mctl hub hooks try` prints. With real hubs and the real program: test/hub-hooks.int.test.ts. */

vi.mock('@m-control/core', async (original) => ({
  ...(await original<typeof import('@m-control/core')>()),
  askHub: vi.fn(),
}));
vi.mock('../src/commands/hub-hooks', async (original) => ({
  ...(await original<typeof import('../src/commands/hub-hooks')>()),
  tryProgram: vi.fn(),
}));

const running: HubStatus = {
  phase: 'running',
  version: '1.2.3',
  kind: 'checkout',
  root: '/x',
  pid: 7,
  port: 29641,
  since: '2026-12-31T08:00:00.000Z',
  logFault: null,
  hookTrials: 2,
};
const answered = (change: Partial<HubStatus> = {}): HubAnswer => ({
  outcome: 'answered',
  status: { ...running, ...change },
});
const trials = (...ms: number[]): Trial[] =>
  ms.map((one) => ({ ms: one, fault: null }));

let out: string[];
let err: string[];
beforeEach(() => {
  [out, err] = [[], []];
  vi.spyOn(console, 'log').mockImplementation((line) => void out.push(line));
  vi.spyOn(console, 'error').mockImplementation((line) => void err.push(line));
  vi.mocked(tryProgram).mockReset();
  vi.mocked(tryProgram).mockResolvedValue(trials(90, 70, 61.4, 60, 240.6));
});
afterEach(() => void vi.restoreAllMocks());
const answers = (...list: HubAnswer[]) => {
  const ask = vi.mocked(askHub);
  ask.mockReset();
  for (const one of list.slice(0, -1)) ask.mockResolvedValueOnce(one);
  ask.mockResolvedValue(list.at(-1)!);
};
const tryIt = (...more: string[]) => runHub(['hooks', 'try', ...more]);

describe('mctl hub hooks try', () => {
  it('says that the hub took the event, and how long the program took', async () => {
    answers(answered(), answered({ hookTrials: 7 }));
    expect(await tryIt()).toBe(0);
    expect(err).toEqual([]);
    expect(out.join('\n')).toMatch(
      /^OK The hub took the event, 5 times of 5\./
    );
    expect(out.join('\n')).toContain(
      '70 ms in the middle of 5 times, and 241 ms at the slowest'
    );
  });

  it('is content when somebody else tries at the same time', async () => {
    answers(answered(), answered({ hookTrials: 12 }));
    expect(await tryIt()).toBe(0);
    expect(out[0]).toContain('5 times of 5');
  });

  it('says how many were taken when it is not all of them', async () => {
    answers(answered(), answered({ hookTrials: 5 }));
    expect(await tryIt()).toBe(1);
    expect(err.join('\n')).toMatch(/took the event only 3 times of 5/);
    expect(err.join('\n')).toContain('70 ms in the middle');
  });

  it('says so when the hub has gone meanwhile', async () => {
    answers(answered(), { outcome: 'nobody' });
    expect(await tryIt()).toBe(1);
    expect(err.join('\n')).toContain('0 times of 5');
  });

  it('says why when the program could not be started, or said something', async () => {
    answers(answered(), answered());
    vi.mocked(tryProgram).mockResolvedValue([
      ...trials(50, 50, 50, 50),
      { ms: 1, fault: 'it ended with 1' },
    ]);
    expect(await tryIt()).toBe(1);
    expect(err.join('\n')).toContain('it ended with 1');
  });

  it('says how long the program took to give up when no hub runs', async () => {
    answers({ outcome: 'nobody' });
    expect(await tryIt()).toBe(1);
    const said = err.join('\n');
    expect(said).toMatch(/^No hub runs/);
    expect(said).toContain('70 ms in the middle');
    expect(said).toContain('mctl hub start');
    expect(out).toEqual([]);
  });

  it('starts nothing for a hub from before hooks, and says how to replace it', async () => {
    answers(answered({ hookTrials: undefined }));
    expect(await tryIt()).toBe(1);
    expect(err.join('\n')).toMatch(/older than this mctl.*hooks/s);
    expect(err.join('\n')).toContain('mctl hub stop, then mctl hub start');
    expect(tryProgram).not.toHaveBeenCalled();
  });

  it('waits for a hub that starts at this moment', async () => {
    answers(
      answered({ phase: 'starting', hookTrials: undefined }),
      answered({ hookTrials: 0 }),
      answered({ hookTrials: 5 })
    );
    expect(await tryIt()).toBe(0);
  });

  it('tells nothing to a program that has the place of the hub', async () => {
    answers({ outcome: 'foreign', orHub: null });
    expect(await tryIt()).toBe(1);
    expect(err.join('\n')).toContain('Another program has taken the place');
    expect(tryProgram).not.toHaveBeenCalled();
  });

  it('starts nothing with --demo, which takes no hooks', async () => {
    answers(answered());
    expect(await tryIt('--demo')).toBe(1);
    expect(err.join('\n')).toMatch(/demo takes no hooks/);
    expect(askHub).not.toHaveBeenCalled();
    expect(tryProgram).not.toHaveBeenCalled();
  });

  it.each(['install', 'remove', 'status'])(
    'changes nothing for %s with --demo',
    async (action) => {
      expect(await runHub(['hooks', action, '--demo'])).toBe(1);
      expect(err.join('\n')).toMatch(
        /demo takes no hooks.*Nothing was changed/
      );
    }
  );

  it.each([
    [['hooks']],
    [['hooks', 'installed']],
    [['hooks', 'install', 'x']],
    [['hooks', 'install', '--profile']],
    [['hooks', 'status', '--profile=']],
    [['hooks', 'remove', '--profile=a', '--profile=b']],
    [['hooks', 'try', 'x']],
    [['hooks', 'try', '--no-browser']],
    [['hooks', '--demo']],
  ])('prints how to use it for %j', async (args) => {
    answers(answered());
    expect(await runHub(args)).toBe(1);
    expect(err.join('\n')).toMatch(/^Usage:[^]*mctl hub hooks try/);
    expect(tryProgram).not.toHaveBeenCalled();
  });
});
