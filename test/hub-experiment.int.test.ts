import { spawn } from 'child_process';
import * as os from 'os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { askHub } from '@m-control/core';
import { end, isHubAlive, newBox, useHubBuild } from './hub-sandbox';

useHubBuild();
const probe: string[] = [];
(globalThis as { probe?: string[] }).probe = probe;
const count = (list: string[]) => {
  const all: Record<string, number> = {};
  for (const x of list) all[x] = (all[x] ?? 0) + 1;
  return JSON.stringify(all);
};
const flush = (name: string, outcomes: string[]) => {
  console.log(
    `EXP ${name}: outcomes ${count(outcomes)}; attempts ${count(probe)}`
  );
  probe.length = 0;
};
const ROUNDS = 150;
// More work than the machine has processors for.
const busy = os.cpus().length * 3;
let burners: ReturnType<typeof spawn>[] = [];
beforeAll(() => {
  burners = Array.from({ length: busy }, () =>
    spawn(
      process.execPath,
      ['-e', 'const e=Date.now()+270000;while(Date.now()<e);'],
      { stdio: 'ignore' }
    )
  );
});
afterAll(() => burners.forEach((b) => b.kill('SIGKILL')));

const describeAnswer = (a: Awaited<ReturnType<typeof askHub>>) =>
  a.outcome === 'answered'
    ? a.status.phase
    : a.outcome === 'silent'
      ? `silent:${a.reason}`
      : a.outcome;

describe('experiment', { timeout: 280_000 }, () => {
  it('start, status at once by eight clients, stop or kill', async () => {
    const box = newBox();
    const first: string[] = [];
    const more: string[] = [];
    const after: string[] = [];
    let mctlStatus = 0;
    for (let i = 0; i < ROUNDS; i++) {
      const r = await box.mctl(['hub', 'start']);
      expect(r.status, r.stderr).toBe(0);
      const one = await askHub(box.state, 'status');
      first.push(describeAnswer(one));
      more.push(
        ...(
          await Promise.all(
            Array.from({ length: 8 }, () => askHub(box.state, 'status'))
          )
        ).map(describeAnswer)
      );
      const pid = one.outcome === 'answered' ? one.status.pid : 0;
      if (i % 10 === 0)
        mctlStatus += (await box.mctl(['hub', 'status'])).status ?? 9;
      if (i % 2 && pid) await end(box.state, pid);
      else expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
      after.push(describeAnswer(await askHub(box.state, 'status')));
    }
    flush(
      `A1 first after start, ${ROUNDS} rounds, mctl status sum ${mctlStatus}`,
      first
    );
    flush('A2 eight at once', more);
    flush('A3 after stop or kill', after);
  });

  it('the hub that crashes after 100 ms', async () => {
    const box = newBox();
    const all: string[] = [];
    const gaps: number[] = [];
    for (let i = 0; i < 120; i++) {
      const r = await box.mctl(['hub', 'start'], {
        extra: { TRIAL_FAULT: 'late' },
      });
      const answer = await askHub(box.state, 'status');
      const now = Date.now();
      const lines = box.logLines();
      const start = lines.filter((l) => l.event === 'started').at(-1);
      const crash = lines.filter((l) => l.event === 'crashed').at(-1);
      const sinceStart = now - Date.parse(String(start?.time));
      const crashedBefore =
        crash !== undefined && String(crash.time) > String(start?.time);
      gaps.push(sinceStart);
      all.push(
        `${r.status} ${describeAnswer(answer)} ${crashedBefore ? 'crashed before' : 'lives'}`
      );
      if (answer.outcome !== 'answered')
        console.log(
          `EXP D round ${i}: ${describeAnswer(answer)}, ${sinceStart} ms after its start, crash ${crash?.time}`
        );
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    gaps.sort((x, y) => x - y);
    console.log(
      `EXP D ms from its start to the answer: min ${gaps[0]}, median ${gaps[60]}, max ${gaps.at(-1)}`
    );
    flush('D late crash', all);
  });
});
