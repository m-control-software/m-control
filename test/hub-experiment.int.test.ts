import { describe, expect, it } from 'vitest';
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

  it('one hub, many clients, some of which leave', async () => {
    const box = newBox();
    const { pid } = await box.started();
    probe.length = 0;
    const all: string[] = [];
    for (let i = 0; i < 100; i++) {
      const asked = Array.from({ length: 30 }, (_, n) =>
        // Every third one gives up at once.
        askHub(box.state, 'status', { limitMs: n % 3 === 0 ? 1 : 3000 }).then(
          (a) => (n % 3 === 0 ? 'left' : describeAnswer(a))
        )
      );
      all.push(...(await Promise.all(asked)));
    }
    flush('B 3000 clients of one hub', all);
    expect(await isHubAlive(box.state, pid)).toBe(true);
  });

  it('asked all the time while it is stopped and killed', async () => {
    const box = newBox();
    const all: string[] = [];
    let done = false;
    const watch = Array.from({ length: 6 }, async () => {
      while (!done) all.push(describeAnswer(await askHub(box.state, 'status')));
    });
    for (let i = 0; i < 60; i++) {
      const r = await box.mctl(['hub', 'start']);
      expect(r.status, r.stderr).toBe(0);
      const a = await askHub(box.state, 'status');
      if (i % 2 && a.outcome === 'answered') await end(box.state, a.status.pid);
      else await box.mctl(['hub', 'stop']);
    }
    done = true;
    await Promise.all(watch);
    flush('C 6 clients through 60 starts and ends', all);
  });

  it('the hub that crashes after 100 ms', async () => {
    const box = newBox();
    const all: string[] = [];
    for (let i = 0; i < 60; i++) {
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
      all.push(
        `${r.status} ${describeAnswer(answer)} ${crashedBefore ? 'crashed before' : 'lives'}`
      );
      if (answer.outcome !== 'answered')
        console.log(
          `EXP D round ${i}: ${describeAnswer(answer)}, ${sinceStart} ms after its start, crash ${crash?.time}`
        );
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    flush('D late crash', all);
  });
});
