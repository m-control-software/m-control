import type { Notice } from '@m-control/contracts';
import type { HubState } from './hub';

/** Every sentence that the page says about its hub, and nothing else has one. */

/** Text and commands in turn: the first one is text, and every second one is a command. */
export type Todo = readonly string[];

/** A command as somebody has to type it. In a demo, all of them mean the demo hub. */
export const commandFor = (command: string, isDemo: boolean) =>
  isDemo ? `${command} --demo` : command;

export interface Words {
  is: string;
  more?: string;
  todo?: Todo;
}

const HUB_OPEN = 'mctl hub open';
const HUB_STATUS = 'mctl hub status';
const HUB_DEVICES = 'mctl hub devices';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function dayOf(day: Date, now: Date): string {
  const isThisYear = day.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(day);
}

/** "14:29", and with its day when that is not today. */
function timeOf(at: Date, now: Date): string {
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
  return at.toDateString() === now.toDateString()
    ? time
    : `${time} on ${dayOf(at, now)}`;
}

/** As the design has it: "12 s", "3 min", "1 h 05", from ten hours on "12 h", from two days on "3 d". */
export function ageOf(ms: number): string {
  // A clock that was set back would make it less than nothing.
  const seconds = Math.max(1, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (minutes < 1) return `${seconds} s`;
  if (hours < 1) return `${minutes} min`;
  if (hours < 10) return `${hours} h ${String(minutes % 60).padStart(2, '0')}`;
  if (hours < 48) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}

/**
 * "This browser is signed in since 30 December, as 3f9a1c2e." The id as `mctl hub devices` lists it.
 * Somebody can have changed the storage, and that is no reason to say nothing: what is no time or no
 * id is left out.
 */
function signedInWords(since: string, device: string): string {
  const day = Number.isNaN(Date.parse(since))
    ? ''
    : ` since ${dayOf(new Date(since), new Date())}`;
  const id = /^[0-9a-f]{8}(?=-)/i.exec(device)?.[0];
  const as = id === undefined ? '' : `${day && ','} as ${id}`;
  return `This browser is signed in${day}${as}.`;
}

/** For the place where the board is. null: nothing is known yet, or `<mc-hub-gone>` says it. */
export function wordsFor(state: HubState): Words | null {
  switch (state.is) {
    case 'starting':
    case 'silent':
      return null;
    case 'live':
      return { is: signedInWords(state.since, state.device) };
    case 'not-signed-in':
      return state.wasBefore
        ? {
            is: 'Not signed in. This browser was signed in before, but the hub does not know it now.',
            // The hub does not say which of the two it is, and not to a stranger either.
            todo: [
              'It was removed with ',
              HUB_DEVICES,
              ', or the hub lost its list of devices: ',
              HUB_STATUS,
              ' says whether it did. To sign in, run ',
              HUB_OPEN,
              ' in a terminal.',
            ],
          }
        : {
            is: 'Not signed in.',
            todo: ['Run ', HUB_OPEN, ' in a terminal.'],
          };
    case 'code-refused':
      return {
        is: 'That code is used up or older than a minute.',
        todo: ['Run ', HUB_OPEN, ' again.'],
      };
    case 'sign-in-failed':
      return {
        is: 'The hub could not sign this browser in.',
        todo: ['', HUB_STATUS, ' says why.'],
      };
    case 'not-allowed':
      return {
        is: 'The hub lets this browser see nothing.',
        todo: ['Run ', HUB_OPEN, ' to sign it in anew.'],
      };
    case 'full':
      return {
        is: 'The hub has too many pages open. This one tries again.',
      };
    case 'unfit':
      return {
        is: 'This page and the hub do not fit together.',
        todo: [
          'Start the hub again: ',
          'mctl hub stop',
          ', then ',
          'mctl hub start',
          '.',
        ],
      };
  }
}

/** While the hub does not answer. `heard`: when it did, or null when it never did in this visit. */
export function goneWords(heard: number | null, now: number): Words {
  return {
    is: 'The hub does not answer.',
    ...(heard !== null && {
      more: `Since ${timeOf(new Date(heard), new Date(now))}, for ${ageOf(now - heard)}.`,
    }),
    todo: ['', HUB_STATUS, ' says more. This page goes on by itself.'],
  };
}

/** What stands where the board will be, until there are tiles (B-125). In a demo, no session is real. */
export function boardWords(sessions: number, devices: number, isDemo: boolean) {
  const known = count(sessions, isDemo ? 'made-up session' : 'session');
  return sessions === 0
    ? {
        is: 'No agents yet',
        more: 'This version of m-control cannot read an agent session yet. When it can, each session gets its place here.',
        count: `The hub knows no session, and ${count(devices, 'device')}.`,
      }
    : {
        is: `${known}, not shown yet`,
        more: 'This version of m-control cannot draw a session.',
        count: `The hub knows ${known}, and ${count(devices, 'device')}.`,
      };
}

export interface NoticeWords {
  /** For the row in the lane, after "Hub: ". */
  short: string;
  is: string;
  more: string;
  todo: Todo;
}

const WHERE: Todo = ['', HUB_STATUS, ' says where the damaged file is.'];

export const NOTICES: Record<Notice['kind'], NoticeWords> = {
  'store-replaced': {
    short: 'began an empty store',
    is: 'The hub began an empty store',
    more: 'Its store was damaged when it started, so what it had kept is gone.',
    todo: WHERE,
  },
  'devices-lost': {
    short: 'lost its devices',
    is: 'The hub lost its list of devices',
    more: 'The file was damaged, so every browser has to sign in again.',
    todo: WHERE,
  },
  // No page can get this one so far: such a hub knows no browser. A new way in may change that.
  'devices-not-opened': {
    short: 'devices not opened',
    is: 'The hub could not open its list of devices',
    more: 'Nobody can sign in until it is started again.',
    todo: ['', HUB_STATUS, ' says why.'],
  },
};

export const rowFor = (kinds: readonly Notice['kind'][]) =>
  `Hub: ${kinds.length === 1 ? NOTICES[kinds[0]].short : `${kinds.length} notices`}`;
