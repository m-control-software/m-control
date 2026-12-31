import * as fs from 'fs';
import * as path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { STREAM } from '@m-control/contracts';
import {
  type HubDevice,
  askHubForDevices,
  hubDevicesFile,
  removeHubDevice,
} from '@m-control/core';
import { openStream } from '@m-control/test-support';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type Box,
  approve,
  end,
  newBox,
  secretOf,
  signIn,
  until,
  useHubBuild,
} from './hub-sandbox';

/**
 * `mctl hub devices` with real hubs. What it prints for every answer is in
 * apps/mctl/test/hub-devices.test.ts, and the list in memory in apps/hub/test/devices.test.ts.
 */

useHubBuild();

const LIMIT = 120_000;
const { NOT_SIGNED_IN } = STREAM.closeCodes;

/** Who is signed in, as the hub says it. */
async function listOf(state: string) {
  const answer = await askHubForDevices(state);
  if (answer.outcome !== 'answered')
    throw new Error(`No list: ${JSON.stringify(answer)}`);
  return answer;
}
interface Browser {
  credential: string;
  id: string;
}
/** A browser that signs in, with its id, which only it and the list know. */
async function browserOf(state: string, port: number | null): Promise<Browser> {
  const before = (await listOf(state)).devices.map(({ id }) => id);
  const credential = await signIn(state, port);
  const { devices } = await listOf(state);
  const added = devices.filter(({ id }) => !before.includes(id));
  expect(added).toHaveLength(1);
  return { credential, id: added[0].id };
}
const deviceIn = async (state: string, id: string) =>
  (await listOf(state)).devices.find((device) => device.id === id) as HubDevice;

/** A page that is open. */
async function pageOf(port: number | null, { credential }: Browser) {
  const stream = openStream(port);
  onTestFinished(() => stream.leave());
  await stream.hello(credential);
  await stream.until(2);
  return stream;
}
/** The code with which a new stream ends, or that it begins. */
async function comesIn(port: number | null, { credential }: Browser) {
  const stream = openStream(port);
  onTestFinished(() => stream.leave());
  await stream.hello(credential);
  const begins = stream.until(1).then(() => 'in' as const);
  begins.catch(() => undefined);
  return Promise.race([begins, stream.closed.then(({ code }) => code)]);
}
/** The file of the devices. On Windows it cannot be read at the moment when the hub replaces it. */
const fileOf = (state: string): Promise<string> =>
  until('the file of the devices can be read', () => {
    try {
      return fs.readFileSync(hubDevicesFile(state), 'utf-8');
    } catch {
      return undefined;
    }
  });
const idsIn = async (state: string): Promise<string[]> =>
  JSON.parse(await fileOf(state)).devices.map(({ id }: { id: string }) => id);
const short = ({ id }: Browser) => id.slice(0, 8);

/** Something is in the place of the file that the hub writes, until it is told to go. */
function blockFile(box: Pick<Box, 'inState'>) {
  const folder = box.inState('devices.new.json');
  fs.mkdirSync(path.join(folder, 'x'), { recursive: true });
  return () => fs.rmSync(folder, { recursive: true });
}

describe('mctl hub devices', { timeout: LIMIT }, () => {
  it('lists who is signed in and which of them is here, and no credential', async () => {
    const box = newBox();
    const { port } = await box.started();
    const [open, closed] = [
      await browserOf(box.state, port),
      await browserOf(box.state, port),
    ];
    await pageOf(port, open);
    await pageOf(port, open);
    const result = await box.mctl(['hub', 'devices']);
    expect(result).toMatchObject({ status: 0, stderr: '' });
    const lines = result.stdout.split('\n');
    expect(lines[0]).toBe(`Signed in to the hub at http://127.0.0.1:${port}`);
    expect(lines.slice(3, 6)).toEqual([
      expect.stringMatching(/ command line .*this command, cannot be removed$/),
      expect.stringMatching(
        `^  ${short(open)}  browser .* today .*2 pages open$`
      ),
      expect.stringMatching(`^  ${short(closed)}  browser .* never +-$`),
    ]);
    const all = result.stdout + JSON.stringify(await listOf(box.state));
    const { devices } = JSON.parse(await fileOf(box.state));
    expect(devices[1].digest).toMatch(/^[0-9a-f]{64}$/);
    for (const secret of [
      open.credential,
      closed.credential,
      await secretOf(box.state, 'credential'),
      ...devices.slice(1).map(({ digest }: { digest: string }) => digest),
    ])
      expect(all).not.toContain(secret);
  });

  it('does not know when one from before was here, until it is here', async () => {
    const box = newBox();
    const { port } = await box.started();
    const old = await browserOf(box.state, port);
    await box.mctl(['hub', 'stop']);
    // As a version that notes nothing has left it.
    const file = hubDevicesFile(box.state);
    const list = JSON.parse(fs.readFileSync(file, 'utf-8'));
    for (const device of list.devices) delete device.lastSeenAt;
    fs.writeFileSync(file, JSON.stringify(list));

    const next = await box.started();
    const line = async () =>
      (await box.mctl(['hub', 'devices'])).stdout
        .split('\n')
        .find((text) => text.includes(short(old)));
    expect(await line()).toMatch(/ not known +-$/);
    (await pageOf(next.port, old)).leave();
    await until('it has no page open', async () =>
      (await line())?.endsWith('-')
    );
    expect(await line()).toMatch(/ today +-$/);
    await until('that is in the file', async () =>
      (await fileOf(box.state)).includes('"lastSeenAt": "2')
    );
  });

  it('notes once an hour that a browser is still here', async () => {
    const box = newBox();
    const { port } = await box.started({ TRIAL_FAULT: 'fast' });
    const kiosk = await browserOf(box.state, port);
    await pageOf(port, kiosk);
    const first = (await deviceIn(box.state, kiosk.id)).lastSeenAt as string;
    // Often enough to see that it does not write each time.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect((await deviceIn(box.state, kiosk.id)).lastSeenAt).toBe(first);

    fs.writeFileSync(box.inState('a-day-later'), '');
    await until('it is noted again', async () => {
      const { lastSeenAt } = await deviceIn(box.state, kiosk.id);
      return Date.parse(lastSeenAt as string) - Date.parse(first) > 80_000_000;
    });
  });

  it('says how to start a hub when none runs', async () => {
    const box = newBox();
    for (const args of [[], ['remove', '3f9a']]) {
      const result = await box.mctl(['hub', 'devices', ...args]);
      expect(result).toMatchObject({ status: 1, stdout: '' });
      expect(result.stderr).toContain('Start it with: mctl hub start');
    }
    expect(fs.existsSync(box.state)).toBe(false);
  });
});

describe('mctl hub devices remove', { timeout: LIMIT }, () => {
  it('signs a browser out at once and for good, and every other one is told', async () => {
    const box = newBox();
    const { port } = await box.started();
    const [gone, stays] = [
      await browserOf(box.state, port),
      await browserOf(box.state, port),
    ];
    const pages = [await pageOf(port, gone), await pageOf(port, gone)];
    const other = await pageOf(port, stays);
    expect(await approve(port, gone.credential)).toBe(200);

    const result = await box.mctl([
      'hub',
      'devices',
      'remove',
      gone.id.slice(0, 4),
    ]);
    expect(result).toMatchObject({ status: 0, stderr: '' });
    expect(result.stdout).toContain(`OK ${short(gone)} is signed out`);
    expect(result.stdout).toContain('It had 2 pages open');
    for (const page of pages) {
      expect(await page.closed).toEqual({ code: NOT_SIGNED_IN, reason: '' });
      // Only what it had before: it learns no more than a stranger.
      expect(page.got.map(({ type }) => type)).toEqual(['start', 'snapshot']);
    }
    expect((await other.until(3))[2]).toMatchObject({
      type: 'gone',
      topic: 'devices',
      id: gone.id,
    });
    expect(await comesIn(port, gone)).toBe(NOT_SIGNED_IN);
    expect(await approve(port, gone.credential)).toBe(401);
    expect(await approve(port, stays.credential)).toBe(200);
    expect(await idsIn(box.state)).not.toContain(gone.id);

    await box.mctl(['hub', 'stop']);
    expect((await other.closed).code).toBe(1001);
    const next = await box.started();
    expect(await comesIn(next.port, gone)).toBe(NOT_SIGNED_IN);
    expect(await comesIn(next.port, stays)).toBe('in');
    await box.mctl(['hub', 'stop']);

    const store = new DatabaseSync(box.inState('hub.db'), { readOnly: true });
    onTestFinished(() => store.close());
    expect(
      store
        .prepare(
          `SELECT kind, client, place, scopes FROM audit
           WHERE device_id = ? AND kind <> 'action'`
        )
        .all(gone.id)
        .map((row) => ({ ...row }))
    ).toEqual(
      ['device-added', 'device-removed'].map((kind) => ({
        kind,
        client: 'browser',
        place: 'this-machine',
        scopes: 'status content approve control admin',
      }))
    );
    expect(
      box.logLines().filter(({ event }) => event === 'device-removed')
    ).toEqual([expect.objectContaining({ level: 'info', device: gone.id })]);
  });

  it('takes several, and none of them when one is wrong', async () => {
    const box = newBox();
    const { port } = await box.started();
    const all = [
      await browserOf(box.state, port),
      await browserOf(box.state, port),
      await browserOf(box.state, port),
    ];
    const [cli] = await idsIn(box.state);
    const before = await fileOf(box.state);
    const remove = (...ids: string[]) =>
      box.mctl(['hub', 'devices', 'remove', ...ids]);
    const mistaken = await remove(all[0].id, short(all[1]), cli);
    expect(mistaken).toMatchObject({ status: 1, stdout: '' });
    expect(mistaken.stderr).toContain('is the command line itself');
    expect(mistaken.stderr).toContain('Nothing was removed.');
    expect(await fileOf(box.state)).toBe(before);

    const right = await remove(all[0].id, short(all[1]), short(all[0]));
    expect(right).toMatchObject({ status: 0, stderr: '' });
    expect(right.stdout.match(/^OK /gm)).toHaveLength(2);
    expect(await idsIn(box.state)).toEqual([cli, all[2].id]);
  });

  it('never removes the command line, whoever asks', async () => {
    const box = newBox();
    const { port } = await box.started();
    const [cli] = await idsIn(box.state);
    const credential = await secretOf(box.state, 'credential');
    const before = await fileOf(box.state);
    // Without the look of `mctl` before it.
    expect(await removeHubDevice(box.state, cli)).toEqual({
      outcome: 'refused',
      reason: 'IS_THE_COMMAND_LINE',
    });
    expect(await fileOf(box.state)).toBe(before);
    expect(await secretOf(box.state, 'credential')).toBe(credential);
    // Known, and without the scope for it.
    expect(await approve(port, credential)).toBe(403);
  });

  it('takes out what somebody wrote into the file, and never the command line', async () => {
    const box = newBox();
    const { port } = await box.started();
    const [posing, twin, other, shared, stays] = [
      await browserOf(box.state, port),
      await browserOf(box.state, port),
      await browserOf(box.state, port),
      await browserOf(box.state, port),
      await browserOf(box.state, port),
    ];
    await box.mctl(['hub', 'stop']);
    const file = hubDevicesFile(box.state);
    const list = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const [cli, ...entries] = list.devices;
    // One that calls itself the command line, two with one id, and one with that of the command line.
    entries[0].client = 'cli';
    entries[2].id = twin.id;
    entries[3].id = cli.id;
    list.devices = [entries[0], cli, ...entries.slice(1)];
    fs.writeFileSync(file, JSON.stringify(list));

    const next = await box.started();
    const page = await pageOf(next.port, stays);
    const mctl = (...args: string[]) => box.mctl(['hub', 'devices', ...args]);
    const all = [posing, twin, other, shared, stays];
    const areIn = async () => {
      const codes = [];
      for (const { credential } of all)
        codes.push((await approve(next.port, credential)) === 200);
      return codes;
    };
    expect(await areIn()).toEqual([true, true, true, true, true]);
    const { stdout } = await mctl();
    expect(stdout).toMatch(
      new RegExp(`${short(posing)}  calls itself command line .* -\\n`)
    );
    expect(stdout.match(/cannot be removed/g)).toHaveLength(1);
    expect(stdout).toContain(`2 devices have the id ${twin.id}.`);

    expect(await mctl('remove', short(posing))).toMatchObject({ status: 0 });
    expect(await areIn()).toEqual([false, true, true, true, true]);
    const part = await mctl('remove', short(twin));
    expect(part).toMatchObject({ status: 1, stdout: '' });
    expect(part.stderr).toContain('Give the whole id');
    expect(await areIn()).toEqual([false, true, true, true, true]);
    const whole = await mctl('remove', twin.id);
    expect(whole).toMatchObject({ status: 0, stderr: '' });
    expect(whole.stdout).toContain('2 devices had this id');
    expect(await areIn()).toEqual([false, false, false, true, true]);

    expect(await mctl('remove', cli.id)).toMatchObject({ status: 0 });
    expect(await areIn()).toEqual([false, false, false, false, true]);
    expect(await idsIn(box.state)).toEqual([cli.id, stays.id]);
    const mine = await secretOf(box.state, 'credential');
    expect(await approve(next.port, mine)).toBe(403);
    expect(await mctl('remove', cli.id)).toMatchObject({ status: 1 });
    // The command line is still there, so no page is told that it has gone.
    const gone = () =>
      page.got.flatMap((message) =>
        message.type === 'gone' ? [message.id] : []
      );
    await until('the page is told of the last one', () =>
      page.got.some(
        (message) =>
          message.type === 'changed' &&
          message.topic === 'devices' &&
          message.entity.id === cli.id &&
          message.entity.client === 'cli'
      )
    );
    expect(gone()).toEqual([posing.id, twin.id]);
  });

  it('means the demo with --demo, and leaves the browsers of the other hub alone', async () => {
    const box = newBox();
    const real = await box.started();
    await box.mctl(['hub', 'start', '--demo']);
    const demoPort = (await listOf(box.demo)).status.port;
    const [here, there] = [
      await browserOf(box.state, real.port),
      await browserOf(box.demo, demoPort),
    ];
    const page = await pageOf(demoPort, there);
    const wrong = await box.mctl(['hub', 'devices', 'remove', short(there)]);
    expect(wrong.status).toBe(1);
    const right = await box.mctl([
      'hub',
      'devices',
      'remove',
      '--demo',
      short(there),
    ]);
    expect(right).toMatchObject({ status: 0, stderr: '' });
    expect((await page.closed).code).toBe(NOT_SIGNED_IN);
    expect(await comesIn(real.port, here)).toBe('in');
    await box.mctl(['hub', 'stop', '--demo']);
  });
});

describe('a removal at the same moment as', { timeout: LIMIT }, () => {
  it('forty streams that begin leaves none of them open', async () => {
    const box = newBox();
    const { port } = await box.started();
    for (let round = 0; round < 5; round += 1) {
      const browser = await browserOf(box.state, port);
      const streams = Array.from({ length: 40 }, () => openStream(port));
      onTestFinished(() => streams.forEach((stream) => stream.leave()));
      await Promise.all(streams.map(({ opened }) => opened));
      const removal = removeHubDevice(box.state, browser.id);
      for (const stream of streams) {
        void stream.hello(browser.credential);
        await new Promise((resolve) => setImmediate(resolve));
      }
      expect(await removal).toMatchObject({ outcome: 'removed', fault: null });
      for (const stream of streams)
        expect((await stream.closed).code).toBe(NOT_SIGNED_IN);
    }
  });

  it('a sign-in does both', async () => {
    const box = newBox();
    const { port } = await box.started();
    const added: string[] = [];
    for (let round = 0; round < 10; round += 1) {
      const old = await browserOf(box.state, port);
      const [removal, credential] = await Promise.all([
        removeHubDevice(box.state, old.id),
        signIn(box.state, port),
      ]);
      expect(removal).toMatchObject({ outcome: 'removed', fault: null });
      expect(await approve(port, old.credential)).toBe(401);
      expect(await approve(port, credential)).toBe(200);
      expect(await idsIn(box.state)).not.toContain(old.id);
      added.push(credential);
    }
    await box.mctl(['hub', 'stop']);
    const next = await box.started();
    for (const credential of added)
      expect(await approve(next.port, credential)).toBe(200);
  });

  it('another removal of the same browser is one', async () => {
    const box = newBox();
    const { port } = await box.started();
    const browser = await browserOf(box.state, port);
    const both = await Promise.all([
      removeHubDevice(box.state, browser.id),
      removeHubDevice(box.state, browser.id),
    ]);
    expect(both).toContainEqual({
      outcome: 'removed',
      streams: 0,
      fault: null,
    });
    expect(both).toContainEqual({
      outcome: 'refused',
      reason: 'NO_SUCH_DEVICE',
    });
  });

  it('a stop is true in what it says', async () => {
    const box = newBox();
    for (let round = 0; round < 6; round += 1) {
      const { port } = await box.started();
      const browser = await browserOf(box.state, port);
      const stop = box.mctl(['hub', 'stop']);
      // The time that it takes until the hub hears of it is another one each time.
      await new Promise((resolve) => setTimeout(resolve, 60 + round * 10));
      const removal = await removeHubDevice(box.state, browser.id);
      expect((await stop).status).toBe(0);
      const isIn = (await idsIn(box.state)).includes(browser.id);
      if (removal.outcome === 'removed') {
        expect(removal.fault).toBeNull();
        expect(isIn).toBe(false);
      } else if (removal.outcome === 'refused') expect(isIn).toBe(true);
    }
  });
});

describe(
  'a removal that takes a while to be written',
  { timeout: LIMIT },
  () => {
    async function slowly() {
      const box = newBox();
      const { port } = await box.started({ TRIAL_FAULT: 'slow-disk' });
      const browser = await browserOf(box.state, port);
      fs.writeFileSync(box.inState('slow'), '');
      const started = Date.now();
      const removal = box
        .mctl(['hub', 'devices', 'remove', short(browser)])
        .then((result) => ({ ...result, ms: Date.now() - started }));
      // It is out long before that.
      await until(
        'it is out',
        async () => (await approve(port, browser.credential)) === 401
      );
      expect(Date.now() - started).toBeLessThan(2000);
      expect(await idsIn(box.state)).toContain(browser.id);
      return { box, browser, removal };
    }

    it('is answered when it is written, and not before', async () => {
      const { box, browser, removal } = await slowly();
      expect(await removal).toMatchObject({ status: 0, stderr: '' });
      expect((await removal).ms).toBeGreaterThan(2200);
      expect(await idsIn(box.state)).not.toContain(browser.id);
    });

    it('is finished by a stop', async () => {
      const { box, browser, removal } = await slowly();
      const stop = await box.mctl(['hub', 'stop']);
      expect(stop).toMatchObject({ status: 0, stderr: '' });
      await removal;
      expect(await idsIn(box.state)).not.toContain(browser.id);
    });
  }
);

describe('a removal that cannot be written', { timeout: LIMIT }, () => {
  /** A browser that is out, and is in the file all the same. */
  async function removed(extra: NodeJS.ProcessEnv = {}) {
    const box = newBox();
    const { port, pid } = await box.started(extra);
    const browser = await browserOf(box.state, port);
    const other = await browserOf(box.state, port);
    const page = await pageOf(port, browser);
    await until('that is in the file', async () =>
      (await fileOf(box.state)).includes('"lastSeenAt": "2')
    );
    const free = blockFile(box);
    const result = await box.mctl([
      'hub',
      'devices',
      'remove',
      short(browser),
      short(other),
    ]);
    expect(result).toMatchObject({ status: 1, stdout: '' });
    for (const { id } of [browser, other])
      expect(result.stderr).toContain(
        `${id.slice(0, 8)} is signed out now, but the list of devices could not be written (ERR_FS_EISDIR).`
      );
    expect((await page.closed).code).toBe(NOT_SIGNED_IN);
    expect(await comesIn(port, browser)).toBe(NOT_SIGNED_IN);
    expect(await idsIn(box.state)).toContain(browser.id);
    return { box, port, pid, browser, free };
  }

  it('is written later by itself, and the list says so until then', async () => {
    const { box, browser, free } = await removed({ TRIAL_FAULT: 'fast' });
    const said = await box.mctl(['hub', 'devices']);
    expect(said.status).toBe(0);
    expect(said.stdout).toContain('2 removals are not on the disk yet');
    expect(said.stdout).not.toContain(short(browser));
    await new Promise((resolve) => setTimeout(resolve, 500));
    // Once, however often it tried again.
    expect(
      box.logLines().filter(({ event }) => event === 'devices-not-saved')
    ).toHaveLength(1);
    free();
    await until(
      'it is written',
      async () => !(await idsIn(box.state)).includes(browser.id)
    );
    await until(
      'the list is as always',
      async () => (await listOf(box.state)).notWritten === null
    );
  });

  it('is written by a stop, when that is possible by then', async () => {
    const { box, browser, free } = await removed();
    free();
    expect((await box.mctl(['hub', 'stop'])).status).toBe(0);
    expect(await idsIn(box.state)).not.toContain(browser.id);
    const next = await box.started();
    expect(await comesIn(next.port, browser)).toBe(NOT_SIGNED_IN);
  });

  it('does not hold up a stop, and is undone by the next start, as mctl has said', async () => {
    const { box, browser, free } = await removed({ TRIAL_FAULT: 'patient' });
    const stop = await box.mctl(['hub', 'stop']);
    expect(stop).toMatchObject({ status: 0, stderr: '' });
    expect(box.logLines().at(-1)).toMatchObject({ event: 'stopped' });
    free();
    const next = await box.started();
    expect(await comesIn(next.port, browser)).toBe('in');
  });

  it('is undone also when the hub is killed', async () => {
    const { box, browser, pid, free } = await removed();
    await end(box.state, pid);
    free();
    const next = await box.started();
    expect(await comesIn(next.port, browser)).toBe('in');
  });
});
