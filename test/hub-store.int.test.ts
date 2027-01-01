import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as net from 'net';
import { DatabaseSync } from 'node:sqlite';
import * as path from 'path';
import { describe, expect, it, type TestContext } from 'vitest';
import { askHub, isHubLockHeld } from '@m-control/core';
import { openStream } from '@m-control/test-support';
import {
  type Box,
  end,
  get,
  newBox,
  newInstalledBox,
  secretOf,
  signIn,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * The store with real processes: what a kill leaves, what a user is told, and an update and a
 * rollback over it. What a store does with every kind of file is in apps/hub/test/store.test.ts.
 * The tests run next to each other, because most of their time is waiting.
 */

useHubBuild();

const LIMIT = 120_000;
const A = '1.0.0-aaaaaaa';
const B = '1.1.0-bbbbbbb';
/** The layout of this hub. A later one is made by apps/hub/test/layouts.ts. */
const OWN = 3;

/** The records of the audit, when no hub has the store open. */
function recorded(box: Pick<Box, 'inState'>): Record<string, unknown>[] {
  const db = new DatabaseSync(box.inState('hub.db'));
  try {
    return db.prepare('SELECT * FROM audit ORDER BY id').all();
  } finally {
    db.close();
  }
}
const stop = async (box: Pick<Box, 'mctl'>) =>
  expect((await box.mctl(['hub', 'stop'])).status).toBe(0);

const allFiles = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));

describe.concurrent('the store of a hub', { timeout: LIMIT }, () => {
  it('has every device after a kill and a restart, without a secret, and lets go of its files', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    const first = await box.started();
    const code = await secretOf(box.state, 'code');
    const answer = await get(first.port, '/api/sign-in', { body: { code } });
    const { credential, device } = JSON.parse(answer.body);
    // More of them, and it is killed in their middle.
    const more = Array.from({ length: 6 }, () =>
      signIn(box.state, first.port).catch(() => undefined)
    );
    await Promise.race(more);
    await end(box.state, first.pid);
    const signedIn = (await Promise.all(more)).filter(Boolean).length;

    await box.started();
    const files = allFiles(box.state);
    expect(files).toContain(box.inState('hub.db'));
    for (const file of files) {
      const text = fs.readFileSync(file, 'latin1');
      expect(text.includes(code), file).toBe(false);
      expect(text.includes(credential), file).toBe(false);
    }
    await stop(box);

    const rows = recorded(box);
    expect(rows[0]).toEqual({
      id: 1,
      at: expect.stringMatching(/^\d{4}-.*Z$/),
      kind: 'device-added',
      device_id: device.id,
      client: 'browser',
      place: 'this-machine',
      scopes: device.scopes.join(' '),
      action: null,
      key: null,
      outcome: null,
      subject: null,
    });
    expect(rows.length).toBeGreaterThan(signedIn);
    expect(rows.length).toBeLessThanOrEqual(7);
    // Windows refuses that while anybody has one of the files open.
    fs.rmSync(box.state, { recursive: true, maxRetries: 3 });
    expect(fs.existsSync(box.state)).toBe(false);
  });

  it('says that it was damaged, and the devices too, wherever somebody looks', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    fs.mkdirSync(box.state, { recursive: true });
    fs.writeFileSync(box.inState('hub.db'), 'damaged'.repeat(1000));
    fs.writeFileSync(box.inState('devices.json'), '{ "formatVersion": 1, "hu');
    const start = await box.mctl(['hub', 'start']);
    const again = await box.mctl(['hub', 'start']);
    const status = await box.mctl(['hub', 'status']);
    const kept = fs
      .readdirSync(box.state)
      .find((name) => name.startsWith('hub.damaged-')) as string;
    for (const { status: code, stdout, stderr } of [start, again, status]) {
      expect({ code, stderr }).toEqual({ code: 0, stderr: '' });
      expect(stdout).toMatch(
        /http:[^]*store of the hub was damaged[^]*sign in/
      );
      expect(stdout).toContain(box.inState(kept));
      expect(stdout).toContain(box.inState('devices.unreadable.json'));
    }
    const said = box.logLines().map(({ event }) => event);
    expect(said).toEqual([
      'store-replaced',
      'devices-lost',
      'claude-folder',
      'started',
    ]);
    expect(JSON.stringify(box.logLines())).not.toContain('hub.damaged');

    const port = (await box.status())?.port ?? null;
    const told = async (from: number | null) => {
      const stream = openStream(from);
      onTestFinished(() => stream.leave());
      await stream.hello(await signIn(box.state, from));
      return (await stream.until(1))[0];
    };
    expect(await told(port)).toMatchObject({
      type: 'start',
      notices: [{ kind: 'store-replaced' }, { kind: 'devices-lost' }],
    });

    await stop(box);
    const next = await box.mctl(['hub', 'start']);
    expect(next.stdout).not.toMatch(/damaged|sign in/);
    expect(await told((await box.status())?.port ?? null)).toMatchObject({
      notices: [],
    });
  });

  it('and a list of devices are told by the hub that runs, when the one that lost them did not', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    fs.mkdirSync(box.state, { recursive: true });
    fs.writeFileSync(box.inState('hub.db'), 'damaged'.repeat(1000));
    fs.writeFileSync(box.inState('devices.json'), '{ "formatVersion": 1, "hu');
    const server = net.createServer();
    onTestFinished(() => void server.close());
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve)
    );
    const { port } = server.address() as net.AddressInfo;
    const failed = await box.mctl(['hub', 'start'], {
      extra: { M_CONTROL_HUB_PORT: String(port) },
    });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain(`Port ${port} is in use`);
    const next = await box.mctl(['hub', 'start']);
    expect(next.status, next.stderr).toBe(0);
    expect(next.stdout).toMatch(/could be done a second time[^]*sign in again/);
    await stop(box);
    const last = await box.mctl(['hub', 'start']);
    expect(last.stdout).not.toMatch(/damaged|sign in/);
  });

  it('that another program holds keeps the hub from starting, and nothing is changed', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    const { port, pid } = await box.started();
    await signIn(box.state, port);
    const other = new DatabaseSync(box.inState('hub.db'));
    onTestFinished(() => {
      if (other.isOpen) other.close();
    });
    other.exec('BEGIN EXCLUSIVE');
    // While the hub runs, only the record of a sign-in is missing, and the log says that.
    expect(await signIn(box.state, port)).toMatch(/^mctl_/);
    expect(box.logLines().at(-1)).toMatchObject({
      event: 'audit-not-written',
      device: expect.any(String),
      sqlite: 5,
    });
    // Its record stays, and must not make the next one look like a foreign program.
    await end(box.state, pid);
    const { status, stderr } = await box.mctl(['hub', 'start']);
    expect(status).toBe(1);
    expect(stderr).toContain('database is locked');
    expect(stderr).toContain('Another program has it open');
    expect(stderr).not.toContain('prove');
    // Nothing of it is left, and nobody calls that a crash.
    expect(await askHub(box.state, 'status')).toEqual({ outcome: 'nobody' });
    expect(await isHubLockHeld(box.state)).toBe(false);
    const after = await box.mctl(['hub', 'status']);
    expect(after.stdout).not.toContain('did not stop cleanly');
    other.exec('ROLLBACK');
    other.close();
    expect(recorded(box)).toHaveLength(1);
    expect(box.logLines().at(-1)).toMatchObject({
      event: 'not-started',
      code: 'STORE_NOT_OPENED',
    });
  });
});

describe.concurrent('a shared setting', { timeout: LIMIT }, () => {
  const change = async (
    port: number | null,
    credential: string,
    body: object
  ) =>
    JSON.parse(
      (
        await get(port, '/api/settings', {
          credential,
          body: { idempotencyKey: randomUUID(), ...body },
        })
      ).body
    );
  /** Both limits, as a stream gets them that begins now. */
  const limitsOf = async (port: number | null, credential: string) => {
    const stream = openStream(port);
    await stream.hello(credential);
    const [, snapshot] = await stream.until(2);
    stream.leave();
    if (snapshot.type !== 'snapshot' || !snapshot.settings)
      throw new Error('There are no settings.');
    return [snapshot.settings.alertMin, snapshot.settings.takeoverMin];
  };

  it('survives a stop and a kill, and the audit names it without its value', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    let { port } = await box.started();
    const credential = await signIn(box.state, port);
    expect(await limitsOf(port, credential)).toEqual([10, 30]);
    await change(port, credential, { takeoverMin: 47 });
    await stop(box);

    const second = await box.started();
    ({ port } = second);
    expect(await limitsOf(port, credential)).toEqual([10, 47]);
    // Killed as soon as somebody else has heard of it.
    const other = openStream(port);
    await other.hello(await signIn(box.state, port));
    await other.until(2);
    const sent = change(port, credential, { alertMin: 13 }).catch(() => null);
    await other.until(3);
    await end(box.state, second.pid);
    await sent;

    ({ port } = await box.started());
    expect(await limitsOf(port, credential)).toEqual([13, 47]);
    await stop(box);
    expect(
      recorded(box)
        .filter(({ kind }) => kind === 'action')
        .map(({ action, subject }) => ({ action, subject }))
    ).toEqual([
      { action: 'changeSettings', subject: 'takeoverMin' },
      { action: 'changeSettings', subject: 'alertMin' },
    ]);
    expect(JSON.stringify(box.logLines())).not.toMatch(/setting/i);

    // As a version with other rules could leave it.
    const db = new DatabaseSync(box.inState('hub.db'));
    db.exec(`UPDATE settings SET value = '5000' WHERE name = 'takeoverMin'`);
    db.close();
    ({ port } = await box.started());
    expect(await limitsOf(port, credential)).toEqual([13, 30]);
    const said = box
      .logLines()
      .filter(({ event }) => event === 'setting-not-used');
    expect(said).toMatchObject([{ level: 'warn', setting: 'takeoverMin' }]);
    expect(JSON.stringify(said)).not.toContain('5000');
  });

  it('of a demo hub is its own, and is kept there', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    const { port } = await box.started();
    const real = await signIn(box.state, port);
    const startDemo = async () => {
      const { status, stderr } = await box.mctl(['hub', 'start', '--demo']);
      expect(status, stderr).toBe(0);
      const answer = await askHub(box.demo, 'status');
      if (answer.outcome !== 'answered') throw new Error('The demo is silent.');
      return answer.status.port;
    };
    let demo = await startDemo();
    const made = await signIn(box.demo, demo);
    await change(demo, made, { takeoverMin: 60 });
    await change(port, real, { alertMin: 20 });
    expect(await limitsOf(port, real)).toEqual([20, 30]);
    await box.mctl(['hub', 'stop', '--demo']);
    demo = await startDemo();
    expect(await limitsOf(demo, made)).toEqual([10, 60]);
    expect(await limitsOf(port, real)).toEqual([20, 30]);
  });
});

describe.concurrent('an action of a hub that ends', { timeout: LIMIT }, () => {
  it('runs once, over a kill and a stop, and nobody claims to know how it ended', async ({
    onTestFinished,
  }) => {
    const box = newBox(onTestFinished);
    const TEXT = 'a text that is in no file';
    const { pid, ...first } = await box.started();
    let { port } = first;
    const credential = await signIn(box.state, port);
    const newAction = (ends: boolean) => ({
      idempotencyKey: randomUUID(),
      text: TEXT,
      ends,
    });
    const act = async (body: object) => {
      const got = await get(port, '/api/test/act', { credential, body });
      return { status: got.status, body: JSON.parse(got.body) };
    };
    const runs = () => fs.readFileSync(box.inState('runs'), 'utf-8').length;
    const done = newAction(true);
    const killed = newAction(false);
    const stopped = newAction(false);
    const UNKNOWN = { status: 409, body: { code: 'OUTCOME_UNKNOWN' } };

    const answer = await act(done);
    expect(answer).toEqual({ status: 200, body: { runs: 1 } });
    const lost = act(killed).catch(() => 'no answer');
    await until('it runs', () => runs() === 2);
    await end(box.state, pid);
    expect(await lost).toBe('no answer');

    ({ port } = await box.started());
    expect(await act(done)).toEqual(answer);
    expect(await act(killed)).toMatchObject(UNKNOWN);
    const cut = act(stopped).catch(() => 'no answer');
    await until('it runs', () => runs() === 3);
    await stop(box);
    expect(await cut).toBe('no answer');
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });

    ({ port } = await box.started());
    expect(await act(done)).toEqual(answer);
    for (const action of [killed, stopped, killed])
      expect(await act(action)).toMatchObject(UNKNOWN);
    expect(runs()).toBe(3);
    for (const file of allFiles(box.state))
      expect(fs.readFileSync(file, 'latin1').includes(TEXT), file).toBe(false);
    await stop(box);
    expect(
      recorded(box)
        .filter(({ kind }) => kind === 'action')
        .map(({ action, key, outcome }) => ({ action, key, outcome }))
    ).toEqual([
      { action: 'act', key: done.idempotencyKey, outcome: 'ok' },
      { action: 'act', key: killed.idempotencyKey, outcome: null },
      { action: 'act', key: stopped.idempotencyKey, outcome: null },
    ]);
  });
});

describe.concurrent(
  'another version over the store',
  { timeout: LIMIT },
  () => {
    /** The hub of `B` changes the layout like this. */
    const newBoxWhereB = (
      what: string,
      whenDone: TestContext['onTestFinished']
    ) => {
      const box = newInstalledBox(whenDone, [A, B]);
      fs.writeFileSync(box.inHome('app', B, 'layouts'), what);
      return box;
    };
    const portOf = async (box: Pick<Box, 'status'>) =>
      (await box.status())?.port ?? null;

    it('goes back and forward, and no record is missing', async ({
      onTestFinished,
    }) => {
      const box = newBoxWhereB('adds', onTestFinished);
      await box.started();
      await signIn(box.state, await portOf(box));
      for (const version of [B, A, B]) {
        const { stderr } = await box.mctl(['rollback']);
        expect(stderr).toBe('');
        expect((await box.status())?.version).toBe(version);
        await signIn(box.state, await portOf(box));
        const { stdout } = await box.mctl(['hub', 'status']);
        expect(stdout.includes(`changed by m-control ${B}`)).toBe(
          version === A
        );
      }
      await stop(box);
      expect(recorded(box)).toHaveLength(4);
      expect(fs.readdirSync(box.inState('backups'))).toHaveLength(1);
    });

    it('that fails to change it stays current, says why, and the way back works', async ({
      onTestFinished,
    }) => {
      const box = newBoxWhereB('adds fails', onTestFinished);
      await box.started();
      await signIn(box.state, await portOf(box));
      const { stderr } = await box.mctl(['rollback']);
      expect(box.current()).toBe(B);
      expect(stderr).toContain('no such table: nowhere');
      expect(stderr).toContain('nothing was changed, and nothing is lost');
      expect(stderr).toContain('mctl hub start');
      expect(stderr).toContain(`Or go back to ${A}:  mctl rollback`);
      expect(await askHub(box.state, 'status')).toEqual({ outcome: 'nobody' });

      expect((await box.mctl(['rollback'])).status).toBe(0);
      expect((await box.started()).version).toBe(A);
      await stop(box);
      expect(recorded(box)).toHaveLength(1);
    });

    it('that took something away ends the older hub, which says what to do', async ({
      onTestFinished,
    }) => {
      const box = newBoxWhereB('removes', onTestFinished);
      await box.started();
      await box.mctl(['rollback']);
      expect((await box.status())?.version).toBe(B);
      await signIn(box.state, await portOf(box));
      const { stderr } = await box.mctl(['rollback']);
      expect(box.current()).toBe(A);
      expect(await askHub(box.state, 'status')).toEqual({ outcome: 'nobody' });
      expect(stderr).toContain(`m-control ${B} ran here before`);
      expect(stderr).toContain(`Go forward to ${B} again:  mctl rollback`);
      const copy = box.inState('backups', `hub.layout-${OWN}.db`);
      expect(stderr).toContain(copy);
      expect(recorded(box)).toHaveLength(1);

      // The way without the newer version. The other one is that of every rollback.
      fs.renameSync(box.inState('hub.db'), box.inState('newer.db'));
      fs.copyFileSync(copy, box.inState('hub.db'));
      expect((await box.started()).version).toBe(A);
    });
  }
);
