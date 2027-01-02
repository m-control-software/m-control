import { KnownDevice } from '@m-control/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { secrets } from '../src/adapters/secrets';
import {
  type DeviceList,
  Devices,
  MAX_CODES,
  type StoredDevice,
} from '../src/app/devices';
import { idOf } from './entities';

/** The list in memory, with a clock and a file of the test. The real file: devices-file.test.ts. */

const HUB = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const ID = '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a';
const ALL = ['status', 'content', 'approve', 'control', 'admin'];

let now: number;
let saved: DeviceList[];
let save: (list: DeviceList) => Promise<void>;
let signedIn: string[];
let told: KnownDevice[];
let notSaved: unknown[];

beforeEach(() => {
  now = Date.parse('2026-12-29T10:00:00Z');
  saved = [];
  signedIn = [];
  told = [];
  notSaved = [];
  save = async (list) => void saved.push(structuredClone(list));
});

const open = (list?: DeviceList) =>
  Devices.open({
    list,
    save: (next) => save(next),
    secrets,
    now: () => now,
    onSignIn: (device) => {
      signedIn.push(device.id);
      told.push(device);
    },
    onNotSaved: (fault) => notSaved.push(fault),
  });
/** What the next hub reads. */
const reopen = () => open(saved.at(-1));

const stored = (more: Partial<StoredDevice> = {}): StoredDevice => ({
  id: ID,
  client: 'browser',
  place: 'this-machine',
  scopes: ['status'],
  digest: secrets.digest('mctl_known'),
  createdAt: '2026-12-29T09:00:00.000Z',
  ...more,
});
const listOf = (...devices: StoredDevice[]): DeviceList => ({
  formatVersion: 1,
  hubId: HUB,
  devices,
});
const refused = { code: 'NOT_SIGNED_IN' };

describe('the first start', () => {
  it('makes a hub with an id, and the device of the command line', async () => {
    const devices = await open();
    expect(saved).toHaveLength(1);
    const [{ hubId, devices: list }] = saved;
    expect(list).toEqual([
      {
        id: expect.any(String),
        client: 'cli',
        place: 'this-machine',
        scopes: ['status', 'content'],
        digest: null,
        createdAt: '2026-12-29T10:00:00.000Z',
        lastSeenAt: null,
      },
    ]);
    expect(devices.find(devices.cliCredential)).toEqual({
      hubId,
      id: list[0].id,
      place: 'this-machine',
      scopes: ['status', 'content'],
    });
  });

  it('goes on when nothing can be saved, and says so', async () => {
    save = () => Promise.reject(new Error('ENOSPC'));
    const devices = await open();
    expect(notSaved).toHaveLength(1);
    expect(devices.find(devices.cliCredential)).toBeDefined();

    // The first sign-in that can be saved brings the rest along.
    save = async (list) => void saved.push(list);
    await devices.signIn(devices.newCode());
    expect(saved[0].devices.map(({ client }) => client)).toEqual([
      'cli',
      'browser',
    ]);
  });
});

describe('the credential of the command line', () => {
  it('is another one for each run, for the same device', async () => {
    const first = await open();
    const second = await reopen();
    expect(second.cliCredential).not.toBe(first.cliCredential);
    expect(second.find(first.cliCredential)).toBeUndefined();
    expect(second.find(second.cliCredential)).toEqual(
      first.find(first.cliCredential)
    );
    // Nothing has changed, so nothing is written.
    expect(saved).toHaveLength(1);
  });

  it('never gets more than its two scopes, whatever the file says', async () => {
    const devices = await open(
      listOf(stored({ client: 'cli', digest: null, scopes: ALL }))
    );
    expect(devices.find(devices.cliCredential)?.scopes).toEqual([
      'status',
      'content',
    ]);
  });
});

describe('a code', () => {
  it('is traded once, for a device with everything but ingest', async () => {
    const devices = await open();
    const code = devices.newCode();
    const { credential, device } = await devices.signIn(code);
    expect(device).toMatchObject({ place: 'this-machine', scopes: ALL });
    expect(devices.find(credential)).toEqual(device);
    expect(signedIn).toEqual([device.id]);
    await expect(devices.signIn(code)).rejects.toMatchObject(refused);
    expect(saved.at(-1)?.devices).toHaveLength(2);

    // And the next hub knows it too.
    expect((await reopen()).find(credential)).toEqual(device);
  });

  it('works for 60 seconds, and not a moment longer', async () => {
    const devices = await open();
    const [first, second] = [devices.newCode(), devices.newCode()];
    now += 60_000;
    await expect(devices.signIn(first)).resolves.toBeDefined();
    now += 1;
    await expect(devices.signIn(second)).rejects.toMatchObject(refused);
  });

  it('does not live longer when the clock is set back', async () => {
    const devices = await open();
    const code = devices.newCode();
    now -= 1;
    await expect(devices.signIn(code)).rejects.toMatchObject(refused);
  });

  it.each(['', 'x', '__proto__', 'mctl_known'])('is not %j', async (guess) => {
    const devices = await open(listOf(stored()));
    devices.newCode();
    await expect(devices.signIn(guess)).rejects.toMatchObject(refused);
    expect(signedIn).toEqual([]);
  });

  it('is one of eight: the ninth takes the place of the oldest', async () => {
    const devices = await open();
    const codes = Array.from({ length: MAX_CODES + 1 }, () => {
      now += 1;
      return devices.newCode();
    });
    expect(MAX_CODES).toBe(8);
    await expect(devices.signIn(codes[0])).rejects.toMatchObject(refused);
    await expect(devices.signIn(codes[1])).resolves.toBeDefined();
    await expect(devices.signIn(codes[8])).resolves.toBeDefined();
  });

  it('dies with the hub', async () => {
    const code = (await open()).newCode();
    await expect((await reopen()).signIn(code)).rejects.toMatchObject(refused);
  });

  it('makes one device when two send it at the same moment', async () => {
    const devices = await open();
    const code = devices.newCode();
    const results = await Promise.allSettled([
      devices.signIn(code),
      devices.signIn(code),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(saved.at(-1)?.devices).toHaveLength(2);
  });
});

describe('two sign-ins at the same moment', () => {
  it('are both in the file, however slow it is', async () => {
    const devices = await open();
    const quick = save;
    save = async (list) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await quick(list);
    };
    const both = await Promise.all([
      devices.signIn(devices.newCode()),
      devices.signIn(devices.newCode()),
    ]);
    const next = await reopen();
    for (const { credential, device } of both)
      expect(next.find(credential)).toEqual(device);
  });
});

/** A file that is written only when the test says so, one write after the other. */
function slowly() {
  const waiting: { list: DeviceList; end: (fault?: Error) => void }[] = [];
  save = (list) =>
    new Promise((resolve, reject) => {
      const end = (fault?: Error) => {
        waiting.shift();
        if (fault) return reject(fault);
        saved.push(structuredClone(list));
        resolve();
      };
      waiting.push({ list: structuredClone(list), end });
    });
  return {
    /** The write that is running, when it has begun. */
    next: () =>
      vi.waitFor(() => {
        expect(waiting).toHaveLength(1);
        return waiting[0];
      }),
    waiting,
  };
}
const full = () => Object.assign(new Error('full'), { code: 'ENOSPC' });
const idsOf = (list: DeviceList | undefined) =>
  list?.devices.map(({ id }) => id);
/** Takes one out that is there. */
function removeFrom(devices: Devices, id: string) {
  const removed = devices.remove(id);
  if (typeof removed === 'string') throw new Error(removed);
  return removed;
}

describe('a removal and a write at the same moment', () => {
  // The prototype of B-126 set the list to what was written, and brought the device back.
  it('stays out when a sign-in was being saved', async () => {
    const devices = await open();
    const old = await devices.signIn(devices.newCode());
    const file = slowly();
    const signIn = devices.signIn(devices.newCode());
    const first = await file.next();
    expect(idsOf(first.list)).toContain(old.device.id);

    const { written } = removeFrom(devices, old.device.id);
    expect(devices.find(old.credential)).toBeUndefined();
    first.end();
    const added = await signIn;
    expect(devices.find(old.credential)).toBeUndefined();
    expect(devices.find(added.credential)).toEqual(added.device);

    (await file.next()).end();
    expect(await written).toBeNull();
    expect(idsOf(saved.at(-1))).toEqual([expect.any(String), added.device.id]);
    const next = await reopen();
    expect(next.find(old.credential)).toBeUndefined();
    expect(next.find(added.credential)).toEqual(added.device);
  });

  it('is not called written by the write that began before it', async () => {
    const devices = await open();
    const old = await devices.signIn(devices.newCode());
    const file = slowly();
    const signIn = devices.signIn(devices.newCode());
    const first = await file.next();
    const { written } = removeFrom(devices, old.device.id);
    first.end();
    await signIn;
    (await file.next()).end(full());
    expect(await written).toBe('ENOSPC');
    expect(devices.notWritten).toEqual({ count: 1, fault: 'ENOSPC' });
    expect(idsOf(saved.at(-1))).toContain(old.device.id);
  });

  it('holds for two removals, and for a sign-in that fails between them', async () => {
    const devices = await open();
    const olds = [
      await devices.signIn(devices.newCode()),
      await devices.signIn(devices.newCode()),
    ];
    const file = slowly();
    const one = removeFrom(devices, olds[0].device.id);
    const signIn = devices.signIn(devices.newCode());
    const two = removeFrom(devices, olds[1].device.id);
    (await file.next()).end();
    expect(await one.written).toBeNull();
    const failed = expect(signIn).rejects.toThrow('full');
    (await file.next()).end(full());
    await failed;
    (await file.next()).end();
    expect(await two.written).toBeNull();
    expect(devices.notWritten).toBeNull();
    expect(devices.known().map(({ client }) => client)).toEqual(['cli']);
    expect(saved.at(-1)?.devices).toHaveLength(1);
  });

  it('is the same for a note of when a device was here', async () => {
    const devices = await open();
    const old = await devices.signIn(devices.newCode());
    const file = slowly();
    devices.seen([old.device.id]);
    const note = await file.next();
    const { written } = removeFrom(devices, old.device.id);
    note.end();
    (await file.next()).end();
    expect(await written).toBeNull();
    expect(idsOf(saved.at(-1))).not.toContain(old.device.id);
    expect(devices.find(old.credential)).toBeUndefined();
  });
});

describe('a removal', () => {
  it('takes one device out, and says what it was', async () => {
    const devices = await open(listOf(stored(), stored({ id: HUB })));
    const { device, written } = removeFrom(devices, ID);
    expect(device).toEqual({
      hubId: HUB,
      id: ID,
      client: 'browser',
      place: 'this-machine',
      scopes: ['status'],
      createdAt: '2026-12-29T09:00:00.000Z',
    });
    expect(await written).toBeNull();
    // The command line is added to a list that has none.
    expect(saved.at(-1)?.devices.map(({ id, client }) => [id, client])).toEqual(
      [
        [HUB, 'browser'],
        [expect.any(String), 'cli'],
      ]
    );
    expect(devices.remove(ID)).toBe('NO_SUCH_DEVICE');
  });

  it('knows no other id', async () => {
    const devices = await open(listOf(stored()));
    const before = saved.length;
    for (const id of ['', ID.slice(0, 8), ID.toUpperCase(), '__proto__'])
      expect(devices.remove(id)).toBe('NO_SUCH_DEVICE');
    expect(devices.find('mctl_known')).toBeDefined();
    expect(saved).toHaveLength(before);
  });

  it.each<[string, Partial<StoredDevice>]>([
    ['as it should be', {}],
    ['at a place that nobody knows', { place: 'orbit' }],
  ])('refuses the command line, %s', async (_what, more) => {
    const devices = await open(
      listOf(stored({ client: 'cli', digest: null, ...more }))
    );
    expect(devices.remove(ID)).toBe('IS_THE_COMMAND_LINE');
    expect(devices.find(devices.cliCredential)?.id).toBe(ID);
    expect(saved).toEqual([]);
  });

  it.each([
    ['alone', []],
    ['before the real one', [stored({ id: HUB, client: 'cli', digest: null })]],
  ])(
    'takes out what only calls itself the command line, %s, and mctl works on',
    async (_what, more) => {
      const devices = await open(listOf(stored({ client: 'cli' }), ...more));
      const cli = devices.find(devices.cliCredential)?.id;
      expect(cli).toEqual(expect.any(String));
      expect(cli).not.toBe(ID);
      expect(devices.find('mctl_known')?.id).toBe(ID);
      expect(devices.all().map(({ id, removable }) => [id, removable])).toEqual(
        [
          [ID, true],
          [cli, false],
        ]
      );

      expect(await removeFrom(devices, ID).written).toBeNull();
      expect(devices.find('mctl_known')).toBeUndefined();
      expect(devices.find(devices.cliCredential)?.id).toBe(cli);
      expect(devices.remove(cli as string)).toBe('IS_THE_COMMAND_LINE');
      expect(saved.at(-1)?.devices.map(({ id }) => id)).toEqual([cli]);
    }
  );

  it('takes out every entry with that id, and no other', async () => {
    const devices = await open(
      listOf(
        stored(),
        stored({ id: HUB, digest: secrets.digest('mctl_other') }),
        stored({ digest: secrets.digest('mctl_twin') })
      )
    );
    expect(await removeFrom(devices, ID).written).toBeNull();
    for (const credential of ['mctl_known', 'mctl_twin'])
      expect(devices.find(credential)).toBeUndefined();
    expect(devices.find('mctl_other')?.id).toBe(HUB);
  });

  it('takes out a browser with the id of the command line, and leaves that one', async () => {
    const cli = stored({ client: 'cli', digest: null });
    const devices = await open(listOf(cli, stored()));
    const { device, written } = removeFrom(devices, ID);
    expect(device.client).toBe('browser');
    expect(await written).toBeNull();
    expect(devices.find('mctl_known')).toBeUndefined();
    expect(devices.find(devices.cliCredential)?.id).toBe(ID);
    expect(saved.at(-1)?.devices).toEqual([cli]);
    expect(devices.remove(ID)).toBe('IS_THE_COMMAND_LINE');
  });

  it('takes out what this hub does not trust, and keeps all else that it does not know', async () => {
    const list = {
      ...listOf(
        stored({ client: 'fridge', place: 'orbit', scopes: ['teleport'] }),
        stored({ id: HUB, label: 'Desk' })
      ),
      theme: 1,
    };
    const devices = await open(list);
    const { device, written } = removeFrom(devices, ID);
    // No word of the file: this goes to a log and to the audit.
    expect(device).toMatchObject({ client: 'other', scopes: [] });
    expect(await written).toBeNull();
    expect(saved.at(-1)).toMatchObject({
      theme: 1,
      devices: [{ label: 'Desk' }, { client: 'cli' }],
    });
  });

  it('leaves an open code as it is', async () => {
    const devices = await open();
    const { device } = await devices.signIn(devices.newCode());
    const code = devices.newCode();
    removeFrom(devices, device.id);
    await expect(devices.signIn(code)).resolves.toBeDefined();
  });
});

describe('a removal that cannot be written', () => {
  it('counts at once, and is written with the next change', async () => {
    const devices = await open(listOf(stored()));
    const works = save;
    save = () => Promise.reject(full());
    const { written } = removeFrom(devices, ID);
    expect(devices.find('mctl_known')).toBeUndefined();
    expect(await written).toBe('ENOSPC');
    expect(devices.notWritten).toEqual({ count: 1, fault: 'ENOSPC' });
    expect((await reopen()).find('mctl_known')).toBeDefined();

    save = works;
    await devices.signIn(devices.newCode());
    expect(devices.notWritten).toBeNull();
    expect((await reopen()).find('mctl_known')).toBeUndefined();
  });

  it('is tried again, and only then', async () => {
    const devices = await open(listOf(stored(), stored({ id: HUB })));
    const works = save;
    let tries = 0;
    save = () => {
      tries += 1;
      return Promise.reject(full());
    };
    await devices.writeAgain();
    expect(tries).toBe(0);
    for (const id of [ID, HUB]) await removeFrom(devices, id).written;
    await devices.writeAgain();
    expect(tries).toBe(3);
    expect(devices.notWritten).toEqual({ count: 2, fault: 'ENOSPC' });
    // Once for one fault, however often it is tried.
    expect(notSaved).toHaveLength(1);

    save = works;
    await devices.writeAgain();
    expect(devices.notWritten).toBeNull();
    expect(saved.at(-1)?.devices.map(({ client }) => client)).toEqual(['cli']);
  });

  it('says so also when the fault has no code', async () => {
    const devices = await open(listOf(stored()));
    save = () => Promise.reject('x');
    expect(await removeFrom(devices, ID).written).toBe('unknown');
  });
});

describe('when a device was last here', () => {
  const HOUR = 60 * 60 * 1000;
  const lastSeen = (devices: Devices, id = ID) =>
    devices.all().find((device) => device.id === id)?.lastSeenAt;
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  it('is never for a new one, and not known for one from before', async () => {
    const devices = await open(
      listOf(stored(), stored({ id: HUB, lastSeenAt: 'yesterday' }))
    );
    const { device } = await devices.signIn(devices.newCode());
    expect(lastSeen(devices, device.id)).toBeNull();
    expect(lastSeen(devices)).toBeUndefined();
    expect(lastSeen(devices, HUB)).toBeUndefined();
  });

  it('is written once an hour at most, however often it comes back', async () => {
    const ids = [1, 2, 3, 4, 5].map(idOf);
    const devices = await open(
      listOf(
        stored({ client: 'cli', digest: null }),
        ...ids.map((id) => stored({ id }))
      )
    );
    for (let round = 0; round < 100; round += 1) {
      now += 30_000;
      for (const id of ids) devices.seen([id]);
      await settle();
    }
    // 50 minutes, and five browsers.
    expect(saved.length).toBeLessThanOrEqual(5);
    expect(saved.at(-1)?.devices.at(-1)?.lastSeenAt).toBe(
      '2026-12-29T10:00:30.000Z'
    );
    const before = saved.length;
    now += HOUR;
    // All that are due go into one write.
    devices.seen(ids);
    await settle();
    expect(saved).toHaveLength(before + 1);
    for (const id of ids)
      expect(lastSeen(devices, id)).toBe(new Date(now).toISOString());
    expect(lastSeen(await reopen(), ids[0])).toBe(new Date(now).toISOString());
  });

  it('is noted again when a new day has begun here, and once', async () => {
    const devices = await open(listOf(stored()));
    now = new Date(2026, 11, 29, 23, 30).getTime();
    devices.seen([ID]);
    await settle();
    const before = saved.length;
    now = new Date(2026, 11, 29, 23, 59, 59).getTime();
    devices.seen([ID]);
    await settle();
    expect(saved).toHaveLength(before);

    now = new Date(2026, 11, 30, 0, 10).getTime();
    const here = new Date(now).toISOString();
    devices.seen([ID]);
    now += 60_000;
    devices.seen([ID]);
    await settle();
    expect(lastSeen(devices)).toBe(here);
    expect(saved).toHaveLength(before + 1);
  });

  it('does not wait for a clock that was set back', async () => {
    const devices = await open(listOf(stored()));
    devices.seen([ID]);
    now -= 24 * HOUR;
    devices.seen([ID]);
    expect(lastSeen(devices)).toBe('2026-12-28T10:00:00.000Z');
  });

  it('has no other effect when it cannot be written, and is not tried all the time', async () => {
    const devices = await open(listOf(stored()));
    const written = saved.length;
    let tries = 0;
    save = () => {
      tries += 1;
      return Promise.reject(full());
    };
    for (let round = 0; round < 10; round += 1) devices.seen([ID]);
    await settle();
    expect(tries).toBe(1);
    expect(notSaved).toHaveLength(1);
    expect(devices.find('mctl_known')).toBeDefined();
    // Only a removal has to be told, and only that is tried again.
    expect(devices.notWritten).toBeNull();
    await devices.writeAgain();
    expect(tries).toBe(1);
    expect(saved).toHaveLength(written);
  });

  it('is nothing for a device that is not there', async () => {
    const devices = await open(listOf(stored({ client: 'cli', digest: null })));
    devices.seen([HUB]);
    await settle();
    expect(saved).toEqual([]);
  });
});

describe('every entry of the file', () => {
  it('is in the list, with no word of the file that this hub does not know', async () => {
    const devices = await open(
      listOf(
        stored({ client: 'cli', digest: null, id: HUB }),
        stored({ id: idOf(1), lastSeenAt: '2026-12-28T10:00:00.000Z' }),
        stored({ id: idOf(2), client: 'browser', place: 'orbit' }),
        stored({ id: idOf(3), client: '\u001b[2J', createdAt: '\u001b[2J' })
      )
    );
    const createdAt = '2026-12-29T09:00:00.000Z';
    expect(devices.all()).toEqual([
      { id: HUB, client: 'cli', createdAt, removable: false },
      {
        id: idOf(1),
        client: 'browser',
        createdAt,
        lastSeenAt: '2026-12-28T10:00:00.000Z',
        removable: true,
      },
      { id: idOf(2), client: 'other', createdAt, removable: true },
      { id: idOf(3), client: 'other', createdAt: null, removable: true },
    ]);
  });
});

describe('a device that cannot be saved', () => {
  it('gets no credential, and its code still works', async () => {
    const devices = await open();
    const works = save;
    const code = devices.newCode();
    save = () => Promise.reject(new Error('ENOSPC'));
    await expect(devices.signIn(code)).rejects.toThrow('ENOSPC');
    expect(signedIn).toEqual([]);

    save = works;
    const { credential } = await devices.signIn(code);
    // One of them, and not the one that was lost.
    expect(saved.at(-1)?.devices).toHaveLength(2);
    expect(devices.find(credential)).toBeDefined();
  });
});

describe('what a newer hub has written', () => {
  it('stays, and allows nothing', async () => {
    const list = {
      ...listOf(
        stored({ scopes: ['status', 'teleport'], label: 'Desk' }),
        stored({
          id: HUB,
          client: 'fridge',
          place: 'orbit',
          digest: secrets.digest('mctl_fridge'),
        })
      ),
      theme: { more: 1 },
    };
    const devices = await open(list);
    // The unknown scope is none, and at an unknown place nobody is trusted.
    expect(devices.find('mctl_known')?.scopes).toEqual(['status']);
    expect(devices.find('mctl_fridge')).toBeUndefined();

    await devices.signIn(devices.newCode());
    const after = saved.at(-1) as DeviceList;
    expect(after).toMatchObject({ theme: { more: 1 }, hubId: HUB });
    expect(after.devices.slice(0, 2)).toEqual(list.devices);
    // The command line and the browser.
    expect(after.devices).toHaveLength(4);
  });
});

describe('the list of the devices', () => {
  it('has the command line from the start, and each browser that signs in', async () => {
    const devices = await open();
    const cli = devices.find(devices.cliCredential);
    expect(devices.known()).toEqual([
      { ...cli, client: 'cli', createdAt: '2026-12-29T10:00:00.000Z' },
    ]);
    now += 1000;
    const { credential, device } = await devices.signIn(devices.newCode());
    const added = {
      ...device,
      client: 'browser',
      createdAt: '2026-12-29T10:00:01.000Z',
    };
    // Whoever is told of a sign-in gets the same.
    expect(told).toEqual([added]);
    expect(devices.known()[1]).toEqual(added);
    expect((await reopen()).known()).toEqual(devices.known());

    expect(devices.hubId).toBe(cli?.hubId);
    const text = JSON.stringify([devices.known(), told]);
    for (const secret of [credential, devices.cliCredential]) {
      expect(text).not.toContain(secret);
      expect(text).not.toContain(secrets.digest(secret));
    }
  });

  it('says of the words of a newer hub what it can', async () => {
    const devices = await open(
      listOf(
        // What the file says about the scopes of the command line does not count.
        stored({ id: HUB, client: 'cli', digest: null, scopes: ALL }),
        stored({ client: 'fridge', scopes: ['status', 'teleport'] }),
        stored({ place: 'elsewhere', createdAt: 'yesterday', label: 'Desk' }),
        // Nobody can sign in from there, so it is no device for this hub.
        stored({ place: 'orbit' })
      )
    );
    const known = { hubId: HUB, id: ID, createdAt: '2026-12-29T09:00:00.000Z' };
    expect(devices.known()).toEqual([
      {
        ...known,
        id: HUB,
        client: 'cli',
        place: 'this-machine',
        scopes: ['status', 'content'],
      },
      { ...known, client: 'other', place: 'this-machine', scopes: ['status'] },
      {
        ...known,
        client: 'browser',
        place: 'elsewhere',
        scopes: ['status'],
        createdAt: null,
      },
    ]);
    for (const each of devices.known())
      expect(KnownDevice.safeParse(each).success).toBe(true);
  });
});

it('never has a credential or a code in what it saves', async () => {
  const devices = await open();
  const code = devices.newCode();
  const { credential } = await devices.signIn(code);
  const text = JSON.stringify(saved);
  for (const secret of [code, credential, devices.cliCredential]) {
    expect(secret.length).toBeGreaterThan(40);
    expect(text).not.toContain(secret);
  }
  expect(credential).toMatch(/^mctl_[\w-]{43}$/);
  expect(text).toContain(secrets.digest(credential));
});

it('keeps the digest a SHA-256 of the whole credential', () => {
  // An older and a newer hub read the same file, so this may never change.
  expect(secrets.digest('mctl_known')).toBe(
    'e0c592abd1b99e197c82c06e78eb384795c55771ac9b36238e76438f124b6527'
  );
});

describe('the credential of the hooks', () => {
  it("may report an event and nothing else, and is this hub's alone", async () => {
    const devices = await open();
    const device = devices.find(devices.hookCredential);
    expect(device).toEqual({
      hubId: devices.hubId,
      id: expect.any(String),
      place: 'this-machine',
      scopes: ['ingest'],
    });
    expect(devices.find(devices.hookCredential)).toEqual(device);
    expect(devices.hookCredential).not.toBe(devices.cliCredential);
    expect(devices.isOfCommandLine(devices.hookCredential)).toBe(false);
    expect((await reopen()).find(devices.hookCredential)).toBeUndefined();
  });

  it('is in no list and in no file, and nobody can take it out', async () => {
    const devices = await open();
    const { id } = devices.find(devices.hookCredential)!;
    await devices.signIn(devices.newCode());
    const lists = JSON.stringify([saved, devices.known(), devices.all()]);
    expect(lists).not.toContain(id);
    expect(lists).not.toContain(devices.hookCredential);
    expect(lists).not.toContain(secrets.digest(devices.hookCredential));
    expect(lists).not.toContain('ingest');
    expect(devices.remove(id)).toBe('NO_SUCH_DEVICE');
    expect(devices.find(devices.hookCredential)?.id).toBe(id);
  });

  it('gives nobody the scopes that it got', async () => {
    const devices = await open();
    devices.find(devices.hookCredential)!.scopes.push('admin');
    expect(devices.find(devices.hookCredential)!.scopes).toEqual(['ingest']);
  });
});
