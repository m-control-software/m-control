import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  type HubDevice,
  type HubStatus,
  askHub,
  askHubForDevices,
  removeHubDevice,
} from '@m-control/core';
import { runHub } from '../src/commands/hub';
import { find, sameIds, tableOf } from '../src/commands/hub-devices';

/** What `mctl hub devices` prints. With real hubs: test/hub-devices.int.test.ts. */

vi.mock('@m-control/core', async (original) => ({
  ...(await original<typeof import('@m-control/core')>()),
  askHub: vi.fn(),
  askHubForDevices: vi.fn(),
  removeHubDevice: vi.fn(),
}));

/** The middle of a day here, wherever that is. */
const at = (day: number, month = 12) =>
  new Date(2026, month - 1, day, 12).toISOString();
const NOW = new Date(2026, 11, 30, 18);

const deviceOf = (
  beginning: string,
  more: Partial<HubDevice> = {}
): HubDevice => ({
  id: `${beginning}-0c1e-4f7a-8a55-1f2e3d4c5b6a`,
  client: 'browser',
  createdAt: at(12),
  lastSeenAt: at(30),
  open: 0,
  removable: true,
  ...more,
});
const KIOSK = deviceOf('3f9a1c2e', { open: 2, lastSeenAt: at(29) });
const DESK = deviceOf('77b0e4d1', { createdAt: at(28), lastSeenAt: at(28) });
const CLI = deviceOf('b61ea481', {
  client: 'cli',
  createdAt: at(2, 11),
  lastSeenAt: null,
  removable: false,
});
const DEVICES = [
  KIOSK,
  DESK,
  deviceOf('c41d9a07', { createdAt: at(30), lastSeenAt: null }),
  deviceOf('0d2e6f5b', { createdAt: null, lastSeenAt: undefined }),
  deviceOf('5e11b9aa', { client: 'other', open: 1 }),
  CLI,
];

describe('the list', () => {
  it('has one line for each device', () => {
    expect(tableOf(DEVICES, NOW)).toEqual([
      '  ID        WHAT          ADDED       LAST HERE   NOW',
      '  3f9a1c2e  browser       2026-12-12  today       2 pages open',
      '  77b0e4d1  browser       2026-12-28  2026-12-28  -',
      '  c41d9a07  browser       2026-12-30  never       -',
      '  0d2e6f5b  browser       not known   not known   -',
      '  5e11b9aa  other         2026-12-12  today       1 page open',
      '  b61ea481  command line  2026-11-02  -           this command, cannot be removed',
    ]);
  });

  it('says today by the day of this machine, and for a page that is open', () => {
    const last = (device: HubDevice) =>
      tableOf([device], NOW)[1].split(/ {2,}/)[4];
    const midnight = new Date(2026, 11, 30, 0, 0, 1).toISOString();
    const before = new Date(2026, 11, 29, 23, 59, 59).toISOString();
    expect(last(deviceOf('aaaa', { lastSeenAt: midnight }))).toBe('today');
    expect(last(deviceOf('aaaa', { lastSeenAt: before }))).toBe('2026-12-29');
    // It is written once an hour, and it has been midnight since.
    expect(last(deviceOf('aaaa', { lastSeenAt: before, open: 1 }))).toBe(
      'today'
    );
  });

  it('takes a kind of a newer hub for another one', () => {
    const fridge = deviceOf('aaaaaaaa', { client: 'fridge' as 'other' });
    expect(tableOf([fridge], NOW)[1]).toContain('other');
  });
});

describe('two odd entries of the file', () => {
  const POSING = deviceOf('c11c11c1', { client: 'cli', lastSeenAt: at(28) });
  const TWIN = { ...KIOSK, createdAt: at(1) };

  it('that call themselves the command line can be removed, and the list says so', () => {
    const [, posing, cli] = tableOf([POSING, CLI], NOW);
    expect(posing).toBe(
      '  c11c11c1  calls itself command line  2026-12-12  2026-12-28  -'
    );
    expect(cli).toMatch(/ {2}command line .* this command, cannot be removed$/);
    expect(find([POSING, CLI], ['c11c'])).toEqual({ found: [POSING] });
  });

  it('that have one id go together, and only with all of it', () => {
    const all = [KIOSK, DESK, TWIN];
    for (const name of [KIOSK.id, KIOSK.id.toUpperCase()])
      expect(find(all, [name, name])).toEqual({ found: [KIOSK] });
    expect(find(all, ['3f9a1c2e'])).toEqual({
      wrong: [
        `2 devices have one and the same id, ${KIOSK.id}. Give the whole id to remove them together.`,
      ],
    });
    expect(sameIds(all)).toEqual([
      `2 devices have the id ${KIOSK.id}. They can only be removed together, with the whole id.`,
    ]);
    expect(sameIds([...DEVICES, POSING])).toEqual([]);
  });

  it('that differ only in capital letters are told apart by the whole id', () => {
    const capital = { ...KIOSK, id: KIOSK.id.toUpperCase() };
    for (const device of [KIOSK, capital])
      expect(find([KIOSK, capital], [device.id])).toEqual({ found: [device] });
    expect(find([KIOSK, capital], ['3f9a'])).toHaveProperty('wrong');
  });

  it('of which one is the command line: only the other one is meant', () => {
    const browser = { ...KIOSK, id: CLI.id };
    expect(find([CLI, browser], ['b61e'])).toEqual({ found: [browser] });
    expect(sameIds([CLI, browser])).toEqual([]);
  });
});

describe('the device that is meant', () => {
  it.each([
    ['3f9a'],
    ['3F9A1C2E'],
    [KIOSK.id],
    ['3f9a', '3f9a1c2e', KIOSK.id, '3f9a'],
  ])('is found by %s, once', (...names) => {
    expect(find(DEVICES, names)).toEqual({ found: [KIOSK] });
  });

  it('is one of several, in the order in which they were named', () => {
    expect(find(DEVICES, ['77b0', '3f9a'])).toEqual({ found: [DESK, KIOSK] });
  });

  it('is none when one of the names is wrong, and each wrong one is explained', () => {
    const twin = deviceOf('3f9a0000');
    expect(
      find(
        [...DEVICES, twin],
        ['77b0', '3f9', '', '3f9a', 'dead', '\u001b[2J', 'b61e']
      )
    ).toEqual({
      wrong: [
        '"3f9" is too short. Give four characters of an id, or more.',
        '"" is too short. Give four characters of an id, or more.',
        `2 devices begin with "3f9a": ${KIOSK.id}, ${twin.id}. Give more of the id.`,
        'No device has an id that begins with "dead".',
        'No device has an id that begins with "\\u001b[2J".',
        'b61ea481 is the command line itself. It cannot be removed: its credential is in no file, and ends with the hub.',
      ],
    });
  });
});

describe('mctl hub devices', () => {
  let output: string;
  let errors: string;
  const status = { phase: 'running', port: 29641, pid: 5 } as HubStatus;
  const answered = { outcome: 'answered', status } as const;
  const run = async (...args: string[]) => {
    [output, errors] = ['', ''];
    return runHub(['devices', ...args]);
  };
  const removed = { outcome: 'removed', streams: 0, fault: null } as const;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    vi.spyOn(console, 'log').mockImplementation((t) => (output += `${t}\n`));
    vi.spyOn(console, 'error').mockImplementation((t) => (errors += `${t}\n`));
    vi.mocked(askHub).mockReset().mockResolvedValue(answered);
    vi.mocked(removeHubDevice).mockReset().mockResolvedValue(removed);
    vi.mocked(askHubForDevices)
      .mockReset()
      .mockResolvedValue({ ...answered, devices: DEVICES, notWritten: null });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const asked = () => vi.mocked(removeHubDevice).mock.calls.map(([, id]) => id);

  it('says where, who, and how to remove one', async () => {
    expect(await run()).toBe(0);
    expect(output).toBe(
      `Signed in to the hub at http://127.0.0.1:29641\n\n${tableOf(DEVICES, NOW).join('\n')}\n\n` +
        'To sign out one or more of them: mctl hub devices remove <id> [<id> ...]\n'
    );
    expect(errors).toBe('');
  });

  it('says how to sign one in when there is none', async () => {
    vi.mocked(askHubForDevices).mockResolvedValue({
      ...answered,
      devices: [CLI],
      notWritten: null,
    });
    expect(await run()).toBe(0);
    expect(output).toContain('No browser is signed in');
    expect(output).toContain('mctl hub open');
  });

  it('says that a removal is not written, and that the list was not opened', async () => {
    vi.mocked(askHubForDevices).mockResolvedValue({
      outcome: 'answered',
      status: { ...status, devicesFault: 'EACCES' },
      devices: [CLI],
      notWritten: { count: 2, fault: 'ENOSPC' },
    });
    expect(await run()).toBe(0);
    expect(output).toContain(
      '2 removals are not on the disk yet (ENOSPC). The hub tries again every minute.'
    );
    expect(output).toContain('could not be opened');
  });

  it('removes one, or several, with a line for each', async () => {
    vi.mocked(removeHubDevice).mockResolvedValueOnce({
      ...removed,
      streams: 2,
    });
    expect(await run('remove', '3f9a', '77b0')).toBe(0);
    expect(asked()).toEqual([KIOSK.id, DESK.id]);
    expect(output).toBe(
      'OK 3f9a1c2e is signed out (browser, added 2026-12-12). It had 2 pages open, and they say so now.\n' +
        'OK 77b0e4d1 is signed out (browser, added 2026-12-28).\n'
    );
    vi.mocked(removeHubDevice).mockResolvedValueOnce({
      ...removed,
      streams: 1,
    });
    await run('remove', '3f9a');
    expect(output).toContain('It had 1 page open, and it says so now.');
  });

  it('says before and after a removal that two devices have one id', async () => {
    const twin = { ...KIOSK, createdAt: at(1) };
    vi.mocked(askHubForDevices).mockResolvedValue({
      ...answered,
      devices: [KIOSK, twin, DESK, CLI],
      notWritten: null,
    });
    expect(await run()).toBe(0);
    expect(output).toContain(
      `\n2 devices have the id ${KIOSK.id}. They can only be removed together, with the whole id.\n`
    );
    expect(await run('remove', '3f9a')).toBe(1);
    expect(asked()).toEqual([]);
    expect(errors).toContain('Give the whole id');

    expect(await run('remove', KIOSK.id, '77b0')).toBe(0);
    expect(asked()).toEqual([KIOSK.id, DESK.id]);
    expect(output).toBe(
      'OK 3f9a1c2e is signed out. 2 devices had this id (browser, added 2026-12-12; browser, added 2026-12-01).\n' +
        'OK 77b0e4d1 is signed out (browser, added 2026-12-28).\n'
    );
  });

  it('removes nothing when one of them is wrong', async () => {
    expect(await run('remove', '3f9a', 'dead', '77b0')).toBe(1);
    expect(asked()).toEqual([]);
    expect(output).toBe('');
    expect(errors).toBe(
      'No device has an id that begins with "dead".\nNothing was removed. Look with: mctl hub devices\n'
    );
  });

  it('goes on after one that could not be written, and says what that means', async () => {
    vi.mocked(removeHubDevice).mockResolvedValueOnce({
      ...removed,
      fault: 'ENOSPC',
    });
    expect(await run('remove', '3f9a', '77b0')).toBe(1);
    expect(asked()).toHaveLength(2);
    expect(errors).toContain(
      '3f9a1c2e is signed out now, but the list of devices could not be written (ENOSPC).'
    );
    expect(errors).toContain('If the hub ends before that works');
    expect(output).toContain('OK 77b0e4d1');
  });

  it('goes on after one that is out already', async () => {
    vi.mocked(removeHubDevice).mockResolvedValueOnce({
      outcome: 'refused',
      reason: 'NO_SUCH_DEVICE',
    });
    expect(await run('remove', '3f9a', '77b0')).toBe(1);
    expect(errors).toContain('3f9a1c2e is not signed in any more');
    expect(output).toContain('OK 77b0e4d1');
  });

  it.each([
    [
      'IS_THE_COMMAND_LINE',
      'The hub says that 3f9a1c2e is the command line itself, so it was not removed.',
    ],
    ['ANOTHER', 'The hub refused to remove 3f9a1c2e (ANOTHER).'],
  ])('goes on after one that the hub refuses as %s', async (reason, text) => {
    vi.mocked(removeHubDevice).mockResolvedValueOnce({
      outcome: 'refused',
      reason: reason as 'IS_THE_COMMAND_LINE',
    });
    expect(await run('remove', '3f9a', '77b0')).toBe(1);
    expect(errors).toBe(`${text}\nLook with: mctl hub devices\n`);
    expect(output).toContain('OK 77b0e4d1');
  });

  it.each([
    [{ outcome: 'nobody' }, 'it is not known whether 3f9a1c2e was removed'],
    [
      { outcome: 'silent', reason: 'no answer' },
      'it is not known whether 3f9a1c2e was removed',
    ],
    [
      { outcome: 'refused', reason: 'NOT_RUNNING' },
      'The hub is starting or stopping, so 3f9a1c2e was not removed',
    ],
    [
      { outcome: 'refused', reason: 'UNKNOWN_COMMAND' },
      'The hub that runs is older than this mctl, and cannot remove devices. 3f9a1c2e was not removed.',
    ],
  ] as const)('tries no other one after %j', async (answer, text) => {
    vi.mocked(removeHubDevice).mockResolvedValue(answer);
    expect(await run('remove', '3f9a', '77b0')).toBe(1);
    expect(asked()).toEqual([KIOSK.id]);
    expect(errors).toContain(text);
    expect(errors).toMatch(/(Look with: mctl hub devices|Replace it: .*)\n/);
    expect(errors).toContain('Not tried: 77b0e4d1');
    expect(output).toBe('');
  });

  it.each([[], ['remove', '3f9a']])(
    'says for %j why a hub has no answer',
    async (...args) => {
      const says = async (
        answer: Awaited<ReturnType<typeof askHubForDevices>>
      ) => {
        vi.mocked(askHubForDevices).mockResolvedValue(answer);
        expect(await run(...args)).toBe(1);
        expect(output).toBe('');
        expect(errors).not.toMatch(/ \n/);
        return errors;
      };
      vi.mocked(askHub).mockResolvedValueOnce({ outcome: 'nobody' });
      expect(await run(...args)).toBe(1);
      expect(errors).toContain('No hub runs');
      expect(askHubForDevices).not.toHaveBeenCalled();
      expect(await says({ outcome: 'nobody' })).toBe(
        'No hub runs, so nobody can say who is signed in. Start it with: mctl hub start\n'
      );
      expect(
        await says({ outcome: 'refused', reason: 'UNKNOWN_COMMAND' })
      ).toMatch(
        /^The hub that runs is older than this mctl, and cannot list or remove devices\.[^]*Replace it: mctl hub stop, then mctl hub start\n$/
      );
      expect(await says({ outcome: 'silent', reason: 'x' })).toContain(
        'does not answer (x)'
      );
      expect(asked()).toEqual([]);
    }
  );

  it.each([
    ['remove'],
    ['list'],
    ['remove', '--unused'],
    ['remove', '3f9a', '--force'],
    ['--demo', '--demo'],
    ['--demo=day'],
  ])('is no command with %s %s', async (...args) => {
    expect(await run(...args)).toBe(1);
    expect(errors).toMatch(/^Usage:[^]*mctl hub devices remove <id>/);
    expect(askHubForDevices).not.toHaveBeenCalled();
    expect(asked()).toEqual([]);
  });

  it('means the demo with --demo, wherever that is, and names its commands', async () => {
    vi.mocked(askHub).mockResolvedValue({
      ...answered,
      status: { ...status, demo: true },
    });
    for (const args of [
      ['remove', '--demo', 'dead'],
      ['--demo', 'remove', 'dead'],
      ['remove', 'dead', '--demo'],
    ]) {
      expect(await run(...args)).toBe(1);
      expect(errors).toContain('Look with: mctl hub devices --demo\n');
    }
    expect(await run('--demo')).toBe(0);
    expect(output).toContain('Signed in to the demo hub');
    expect(output).toContain('mctl hub devices remove --demo <id>');
    const [[folder]] = vi.mocked(askHubForDevices).mock.calls;
    expect(folder).toMatch(/demo$/);
  });

  it('leaves a demo alone without --demo', async () => {
    vi.mocked(askHub).mockResolvedValue({
      ...answered,
      status: { ...status, demo: true },
    });
    for (const [args, end] of [
      [[], 'use --demo.\n'],
      [['remove', '3f9a'], 'Nothing was removed.\n'],
    ] as const) {
      expect(await run(...args)).toBe(1);
      expect(errors).toContain('belongs to a demo hub');
      expect(errors.endsWith(end), errors).toBe(true);
    }
    expect(askHubForDevices).not.toHaveBeenCalled();
    expect(asked()).toEqual([]);
  });

  it('leaves a hub alone that is no demo', async () => {
    vi.mocked(askHub).mockResolvedValue({ ...answered });
    expect(await run('remove', '3f9a', '--demo')).toBe(1);
    expect(errors).toContain('is no demo. It was left alone.');
    expect(errors).toContain('Nothing was removed.');
    expect(askHubForDevices).not.toHaveBeenCalled();
  });
});
