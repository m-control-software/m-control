import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceList } from '../src/app/devices';
import { openDevicesFile } from '../src/adapters/devices-file';

/** `devices.json` on a real disk: whole or as it was, and shared with other versions. */

const LIST: DeviceList = {
  formatVersion: 1,
  hubId: '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11',
  devices: [
    {
      id: '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a',
      client: 'browser',
      place: 'this-machine',
      scopes: ['status'],
      digest: 'a'.repeat(64),
      createdAt: '2026-12-29T09:00:00.000Z',
    },
  ],
};
const OTHER: DeviceList = { ...LIST, devices: [] };

let state: string;
/** Without the waits: they are not what is tested. */
const open = () => openDevicesFile(state, [0, 0, 0, 0]);
const at = (name: string) => path.join(state, name);
const text = (name = 'devices.json') => fs.readFileSync(at(name), 'utf-8');

beforeEach(() => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub devices-'));
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

/** Makes a rename fail as Windows does while another program has the file. */
function failRename(code: string, times: number) {
  const rename = fs.promises.rename;
  let left = times;
  return vi
    .spyOn(fs.promises, 'rename')
    .mockImplementation(async (from, to) => {
      if (left-- > 0) throw Object.assign(new Error(code), { code });
      await rename(from, to);
    });
}

describe('the file', () => {
  it('is not there at first, and that is no loss', async () => {
    const file = await open();
    expect(file).toMatchObject({ list: undefined, lost: null });
    expect(fs.readdirSync(state)).toEqual([]);
  });

  it('is written whole, and read again', async () => {
    await (await open()).save(LIST);
    expect(await open()).toMatchObject({
      list: LIST,
      lost: null,
    });
    expect(fs.readdirSync(state)).toEqual(['devices.json']);
  });

  it.skipIf(process.platform === 'win32')(
    'is for this user only, also over a leftover that was not',
    async () => {
      fs.writeFileSync(at('devices.new.json'), 'x', { mode: 0o666 });
      fs.chmodSync(at('devices.new.json'), 0o666);
      await (await open()).save(LIST);
      expect(fs.statSync(at('devices.json')).mode & 0o777).toBe(0o600);
    }
  );

  it('keeps every field that this hub does not know', async () => {
    const newer = {
      ...LIST,
      theme: { more: [1] },
      devices: [{ ...LIST.devices[0], label: 'Desk', scopes: ['teleport'] }],
    };
    fs.writeFileSync(at('devices.json'), JSON.stringify(newer));
    const { list, save } = await open();
    await save(list as DeviceList);
    expect(JSON.parse(text())).toEqual(newer);
  });
});

describe('a crash between writing and renaming', () => {
  it('leaves the old file, and the leftover harms nobody', async () => {
    await (await open()).save(LIST);
    fs.writeFileSync(at('devices.new.json'), '{"formatVersion": 1, "hub');
    const { list, lost, save } = await open();
    expect({ list, lost }).toEqual({ list: LIST, lost: null });
    await save(OTHER);
    expect(fs.readdirSync(state)).toEqual(['devices.json']);
    expect(JSON.parse(text())).toEqual(OTHER);
  });
});

describe('a full disk', () => {
  it('leaves the old file as it was, and the caller hears of it', async () => {
    const { save } = await open();
    await save(LIST);
    const before = text();
    const openFile = fs.promises.open;
    vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      const handle = await openFile(...args);
      // The name fits on the disk, and half of the content.
      handle.writeFile = async () => {
        await handle.write('{"formatV');
        throw Object.assign(new Error('full'), { code: 'ENOSPC' });
      };
      return handle;
    });
    await expect(save(OTHER)).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(text()).toBe(before);
    expect(fs.readdirSync(state)).toEqual(['devices.json']);

    vi.restoreAllMocks();
    await save(OTHER);
    expect(JSON.parse(text())).toEqual(OTHER);
  });
});

describe('a file that another program holds, as on Windows', () => {
  it.each(['EPERM', 'EACCES', 'EBUSY'])(
    'is replaced as soon as it is free (%s)',
    async (code) => {
      const { save } = await open();
      await save(LIST);
      const rename = failRename(code, 3);
      await save(OTHER);
      expect(rename).toHaveBeenCalledTimes(4);
      expect(JSON.parse(text())).toEqual(OTHER);
    }
  );

  it('stays as it was when it is never free, and nothing is left over', async () => {
    const { save } = await open();
    await save(LIST);
    failRename('EPERM', Infinity);
    await expect(save(OTHER)).rejects.toMatchObject({ code: 'EPERM' });
    expect(JSON.parse(text())).toEqual(LIST);
    expect(fs.readdirSync(state)).toEqual(['devices.json']);
  });

  it('is not tried again for an error that does not pass', async () => {
    const { save } = await open();
    const rename = failRename('ENOSPC', Infinity);
    await expect(save(LIST)).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('is not taken for a broken one while it cannot be read', async () => {
    await (await open()).save(LIST);
    const read = fs.promises.readFile;
    let left = 3;
    vi.spyOn(fs.promises, 'readFile').mockImplementation((async (
      ...args: Parameters<typeof read>
    ) => {
      if (left-- > 0) throw Object.assign(new Error('x'), { code: 'EBUSY' });
      return read(...args);
    }) as typeof read);
    expect(await open()).toMatchObject({
      list: LIST,
      lost: null,
    });
  });
});

describe('a good file that cannot be opened', () => {
  const failRead = (code: string) =>
    vi
      .spyOn(fs.promises, 'readFile')
      .mockRejectedValue(Object.assign(new Error(code), { code }));

  it.each(['EACCES', 'EPERM', 'EBUSY', 'EMFILE', 'EIO'])(
    'stays where it is, and is never written over (%s)',
    async (code) => {
      await (await open()).save(LIST);
      const before = text();
      failRead(code);
      const { list, lost, fault, save } = await open();
      expect({ list, lost, fault }).toEqual({
        list: undefined,
        lost: null,
        fault: code,
      });
      await expect(save(OTHER)).rejects.toMatchObject({
        code: 'DEVICES_NOT_OPENED',
      });
      expect(fs.readdirSync(state)).toEqual(['devices.json']);
      expect(text()).toBe(before);

      // Also when it is free by now: this hub does not know what is in it. The next one does.
      vi.restoreAllMocks();
      await expect(save(OTHER)).rejects.toThrow('start the hub again');
      expect(await open()).toMatchObject({
        list: LIST,
        lost: null,
        fault: null,
      });
    }
  );
});

describe('a file with the wrong content', () => {
  const device = LIST.devices[0];
  const without = (key: string) => ({
    ...LIST,
    devices: [{ ...device, [key]: undefined }],
  });
  it.each<[string, string]>([
    ['is empty', ''],
    ['was cut off', JSON.stringify(LIST).slice(0, -20)],
    ['is no JSON', 'x'],
    ['is null', 'null'],
    ['has another format', JSON.stringify({ ...LIST, formatVersion: 2 })],
    ['has no id of the hub', JSON.stringify({ ...LIST, hubId: undefined })],
    ['has no list', JSON.stringify({ ...LIST, devices: undefined })],
    ['has a device without a place', JSON.stringify(without('place'))],
    ['has a device without an id', JSON.stringify(without('id'))],
    ['has a device without scopes', JSON.stringify(without('scopes'))],
    ['has a device without a digest', JSON.stringify(without('digest'))],
    [
      'has a digest that is none',
      JSON.stringify({ ...LIST, devices: [{ ...device, digest: 'x' }] }),
    ],
  ])('is kept under another name when it %s', async (_what, content) => {
    fs.writeFileSync(at('devices.json'), content);
    const { list, lost, save } = await open();
    expect(list).toBeUndefined();
    expect(lost).toBe(at('devices.unreadable.json'));
    expect(fs.readdirSync(state)).toEqual(['devices.unreadable.json']);
    expect(text('devices.unreadable.json')).toBe(content);
    await save(LIST);
    // That hub has perhaps never run, for example because its port was in use.
    const next = await open();
    expect(next).toMatchObject({
      list: LIST,
      lost: at('devices.unreadable.json'),
    });
    await next.save(OTHER);
    await next.told();
    // The one after a hub that ran has nothing to say about it.
    expect(await open()).toMatchObject({ list: OTHER, lost: null });
    expect(JSON.parse(text())).toEqual(OTHER);
  });

  it('is told also when the new list was never saved', async () => {
    fs.writeFileSync(at('devices.json'), 'x');
    await open();
    expect(fs.readdirSync(state)).toEqual(['devices.unreadable.json']);
    expect(await open()).toMatchObject({
      list: undefined,
      lost: at('devices.unreadable.json'),
    });
  });

  it('is told once more when that could not be written down', async () => {
    fs.writeFileSync(at('devices.json'), 'x');
    const { save, told } = await open();
    await save(LIST);
    failRename('ENOSPC', 1);
    await expect(told()).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(await open()).toMatchObject({
      list: LIST,
      lost: at('devices.unreadable.json'),
    });
  });

  // A browser that is back before the hub has told it: "last here" is written then.
  it('is told while another change is being written, and neither is lost', async () => {
    fs.writeFileSync(at('devices.json'), 'x');
    await (await open()).save(OTHER);
    for (let round = 0; round < 20; round += 1) {
      const { save, told } = await open();
      const both = round % 2 ? [told(), save(LIST)] : [save(LIST), told()];
      expect(await Promise.allSettled(both)).toEqual(
        both.map(() => ({ status: 'fulfilled', value: undefined }))
      );
      expect(JSON.parse(text())).toEqual(LIST);
      expect(fs.readdirSync(state).sort()).toEqual([
        'devices.json',
        'devices.unreadable.json',
      ]);
      // As a hub that did not run leaves it.
      const untold = { ...OTHER, replaced: 'devices.unreadable.json' };
      fs.writeFileSync(at('devices.json'), JSON.stringify(untold));
    }
  });

  it('writes nothing when there is nothing to tell', async () => {
    const { save, told } = await open();
    await save(LIST);
    const rename = failRename('EPERM', 0);
    await told();
    expect(rename).not.toHaveBeenCalled();
  });

  it('replaces an earlier one', async () => {
    fs.writeFileSync(at('devices.unreadable.json'), 'the earlier one');
    fs.writeFileSync(at('devices.json'), 'the later one');
    await open();
    expect(text('devices.unreadable.json')).toBe('the later one');
  });

  it('is never written over when it cannot be moved away', async () => {
    fs.writeFileSync(at('devices.json'), 'precious');
    failRename('EPERM', Infinity);
    const { list, lost, save } = await open();
    expect({ list, lost }).toEqual({
      list: undefined,
      lost: at('devices.json'),
    });
    await expect(save(LIST)).rejects.toMatchObject({ code: 'EPERM' });
    expect(text()).toBe('precious');

    // As soon as it can be moved, it is, and then there is room for the new one.
    vi.restoreAllMocks();
    await save(LIST);
    expect(text('devices.unreadable.json')).toBe('precious');
    expect(JSON.parse(text())).toMatchObject(LIST);
  });
});
