import type { HubDevice } from '@m-control/core';

/**
 * What `mctl hub devices` says, without a hub and without printing: hub.ts does both. No text of the
 * file of the devices gets here, only ids, times and the words of `HubDevice`.
 */

/** Or a slip of the finger could name a device. */
const MIN_ID = 4;

/** The beginning of an id, as the page of that browser shows it too. */
export const shortId = ({ id }: Pick<HubDevice, 'id'>): string =>
  id.slice(0, 8);

const KINDS: Record<HubDevice['client'], string> = {
  browser: 'browser',
  cli: 'command line',
  other: 'other',
};
/** One that calls itself the command line and can be removed is not that of this command. */
const kindOf = ({ client, removable }: HubDevice) =>
  client === 'cli' && removable
    ? `calls itself ${KINDS.cli}`
    : (KINDS[client] ?? KINDS.other);

/** The day on this machine. It has the same length for every day, and the order of the days. */
function dayOf(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}
const addedOn = ({ createdAt }: HubDevice) =>
  createdAt === null ? 'not known' : dayOf(new Date(createdAt));

function lastHere(device: HubDevice, now: Date): string {
  if (!device.removable) return '-';
  // It is written once an hour, so what is written can be from before midnight.
  if (device.open > 0) return 'today';
  if (device.lastSeenAt === null) return 'never';
  if (device.lastSeenAt === undefined) return 'not known';
  const day = dayOf(new Date(device.lastSeenAt));
  return day === dayOf(now) ? 'today' : day;
}

const pages = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

/** One line for each device, below a line that says what is what. */
export function tableOf(devices: HubDevice[], now: Date): string[] {
  const rows = [
    ['ID', 'WHAT', 'ADDED', 'LAST HERE', 'NOW'],
    ...devices.map((device) => [
      shortId(device),
      kindOf(device),
      addedOn(device),
      lastHere(device, now),
      !device.removable
        ? 'this command, cannot be removed'
        : device.open > 0
          ? `${pages(device.open)} open`
          : '-',
    ]),
  ];
  const widths = rows[0].map((_, i) =>
    Math.max(...rows.map((row) => row[i].length))
  );
  return rows.map((row) =>
    `  ${row.map((text, i) => text.padEnd(widths[i])).join('  ')}`.trimEnd()
  );
}

/** The devices that a removal of this id takes out: more than one when somebody has edited the file. */
export const removedWith = (devices: HubDevice[], id: string): HubDevice[] =>
  devices.filter((device) => device.id === id && device.removable);

/** A line for each id that several devices have. It is told before anybody removes one. */
export function sameIds(devices: HubDevice[]): string[] {
  return [...new Set(devices.map(({ id }) => id))].flatMap((id) => {
    const { length } = removedWith(devices, id);
    return length > 1
      ? [
          `${length} devices have the id ${id}. They can only be removed together, with the whole id.`,
        ]
      : [];
  });
}

/** After the short id: that it is out, and what it was. */
export function wasSignedOut(devices: HubDevice[]): string {
  const were = devices
    .map((device) => `${kindOf(device)}, added ${addedOn(device)}`)
    .join('; ');
  return devices.length > 1
    ? `is signed out. ${devices.length} devices had this id (${were}).`
    : `is signed out (${were}).`;
}

/** After the sentence that says that a device is out. */
export const pagesWere = (n: number): string =>
  n === 0
    ? ''
    : ` It had ${pages(n)} open, and ${n === 1 ? 'it says' : 'they say'} so now.`;

/**
 * The devices that were named by the beginning of their id, each id once, or why not: a line for
 * each name that is wrong. Whoever gets such a line removes nothing. Devices with one and the same id
 * can only go together, so a beginning is not enough for them.
 */
export function find(
  devices: HubDevice[],
  names: string[]
): { found: HubDevice[] } | { wrong: string[] } {
  const found = new Set<HubDevice>();
  const wrong: string[] = [];
  for (const name of new Set(names)) {
    const beginning = name.toLowerCase();
    // Two ids can differ only in capital letters, and then only the whole one tells them apart.
    const whole = devices.filter(({ id }) => id === name);
    const all =
      whole.length > 0
        ? whole
        : devices.filter(({ id }) => id.toLowerCase().startsWith(beginning));
    const isOneId = all.every(({ id }) => id === all[0].id);
    const meant = all.length > 0 ? removedWith(devices, all[0].id) : [];
    const quoted = JSON.stringify(name);
    if (name.length < MIN_ID)
      wrong.push(
        `${quoted} is too short. Give four characters of an id, or more.`
      );
    else if (all.length === 0)
      wrong.push(`No device has an id that begins with ${quoted}.`);
    else if (!isOneId)
      wrong.push(
        `${all.length} devices begin with ${quoted}: ${all.map(({ id }) => id).join(', ')}. Give more of the id.`
      );
    else if (meant.length === 0)
      wrong.push(
        `${shortId(all[0])} is the command line itself. It cannot be removed: its credential is in no file, and ends with the hub.`
      );
    else if (meant.length > 1 && name.length < all[0].id.length)
      wrong.push(
        `${meant.length} devices have one and the same id, ${all[0].id}. Give the whole id to remove them together.`
      );
    else found.add(meant[0]);
  }
  return wrong.length > 0 ? { wrong } : { found: [...found] };
}
