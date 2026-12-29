import { KnownDevice } from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { secrets } from '../src/adapters/secrets';
import {
  type DeviceList,
  Devices,
  MAX_CODES,
  type StoredDevice,
} from '../src/app/devices';

/** The list in memory, with a clock and a file of the test. The real file: devices-file.test.ts. */

const HUB = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const ID = '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a';
const ALL = ['status', 'content', 'approve', 'control', 'admin'];

let now: number;
let saved: DeviceList[];
let save: (list: DeviceList) => Promise<void>;
let signedIn: string[];
let told: KnownDevice[];

beforeEach(() => {
  now = Date.parse('2026-12-29T10:00:00Z');
  saved = [];
  signedIn = [];
  told = [];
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
    onNotSaved: () => signedIn.push('NOT SAVED'),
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
    expect(signedIn).toEqual(['NOT SAVED']);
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
