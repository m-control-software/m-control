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
const kindOf = ({ client }: HubDevice) => KINDS[client] ?? KINDS.other;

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

/** What a device was, for the line that says that it is out. */
export const describeDevice = (device: HubDevice): string =>
  `${kindOf(device)}, added ${addedOn(device)}`;

/** After the sentence that says that a device is out. */
export const pagesWere = (n: number): string =>
  n === 0
    ? ''
    : ` It had ${pages(n)} open, and ${n === 1 ? 'it says' : 'they say'} so now.`;

/**
 * The devices that were named by the beginning of their id, each of them once, or why not: a line for
 * each name that is wrong. Whoever gets such a line removes nothing.
 */
export function find(
  devices: HubDevice[],
  names: string[]
): { found: HubDevice[] } | { wrong: string[] } {
  const found = new Set<HubDevice>();
  const wrong: string[] = [];
  for (const name of new Set(names)) {
    const beginning = name.toLowerCase();
    const all = devices.filter(({ id }) =>
      id.toLowerCase().startsWith(beginning)
    );
    const quoted = JSON.stringify(name);
    if (name.length < MIN_ID)
      wrong.push(
        `${quoted} is too short. Give four characters of an id, or more.`
      );
    else if (all.length === 0)
      wrong.push(`No device has an id that begins with ${quoted}.`);
    else if (all.length > 1)
      wrong.push(
        `${all.length} devices begin with ${quoted}: ${all.map(({ id }) => id).join(', ')}. Give more of the id.`
      );
    else if (!all[0].removable)
      wrong.push(
        `${shortId(all[0])} is the command line itself. It cannot be removed: its credential is in no file, and ends with the hub.`
      );
    else found.add(all[0]);
  }
  return wrong.length > 0 ? { wrong } : { found: [...found] };
}
