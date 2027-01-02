import { type Notice, SETTING_DEFAULTS } from '@m-control/contracts';
import { durationText } from '@m-control/tokens';
import type { ChangeResult } from './change-settings';
import type { HubState } from './hub';
import { timeOfDay } from '../time';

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
const DOCTOR = 'mctl doctor';

/** "1 minute", "5 minutes". */
export const minutes = (n: number) => count(n, 'minute');

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "30 December", and with its year when that is another one. */
export function dayOf(day: Date, now: Date): string {
  const isThisYear = day.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(day);
}

/** "14:29", and with its day when that is not today. */
export function timeOf(at: Date, now: Date): string {
  const time = timeOfDay(at);
  return at.toDateString() === now.toDateString()
    ? time
    : `${time} on ${dayOf(at, now)}`;
}

/** As a tile says it. A clock that was set back would make it less than nothing. */
const ageOf = (ms: number) => durationText(Math.max(1000, ms) / 60_000);

/** For the place where the board is. null: nothing is known yet, or `<mc-hub-gone>` says it. */
export function wordsFor(state: HubState): Words | null {
  switch (state.is) {
    case 'starting':
    case 'silent':
      return null;
    case 'live':
      return { is: 'This browser is signed in.' };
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

/**
 * "Signed in since 30 December, as 3f9a1c2e." The id as `mctl hub devices` lists it. Somebody can have
 * changed the storage, and that is no reason to say nothing: what is no time or no id is left out.
 */
function signedInWords(since: string, device: string): string {
  const day = Number.isNaN(Date.parse(since))
    ? ''
    : ` since ${dayOf(new Date(since), new Date())}`;
  const id = /^[0-9a-f]{8}(?=-)/i.exec(device)?.[0];
  const as = id === undefined ? '' : `${day && ','} as ${id}`;
  return `Signed in${day}${as}.`;
}

/** What About says of this screen. The place of the board says what to do about it. */
export function screenWords(state: HubState): string {
  switch (state.is) {
    case 'live':
      return signedInWords(state.since, state.device);
    case 'starting':
      // Nothing is known yet, and it takes a moment.
      return '';
    case 'silent':
      return 'Not known while the hub does not answer.';
    case 'not-signed-in':
    case 'code-refused':
    case 'sign-in-failed':
      return 'Not signed in.';
    case 'not-allowed':
    case 'full':
    case 'unfit':
      return wordsFor(state)!.is;
  }
}

/**
 * While the hub does not answer. `heard`: when it did, or null when it never did in this visit.
 * `hasBoard`: there are still tiles, and they are as old as that.
 */
export function goneWords(
  heard: number | null,
  now: number,
  hasBoard: boolean
): Words {
  return {
    is: 'The hub does not answer.',
    ...(heard !== null && {
      more: `Since ${timeOf(new Date(heard), new Date(now))}, for ${ageOf(now - heard)}.${hasBoard ? ' The board shows what it said last.' : ''}`,
    }),
    todo: ['', HUB_STATUS, ' says more. This page goes on by itself.'],
  };
}

/** What stands in the place of the board while the hub has no session. */
export function boardWords(devices: number) {
  return {
    is: 'No sessions',
    // Not that none runs: the page cannot know whether the hub can read them.
    more: 'The hub sees no agent session now. Each one gets its place here when it starts.',
    count: `The hub knows no session, and ${count(devices, 'device')}.`,
  };
}

/**
 * The section Alerts. Its rows say what the limits do today, and `yet` what they do not do: the page never claims
 * more than is true. With the first alert (B-209) the rows become those of the design, and `yet` goes.
 */
export const LIMITS = {
  rows: {
    alertMin: 'Mark on the wait bars at',
    takeoverMin: 'Wait bars are full at',
  },
  yet: 'No alert comes yet. Until then the limits move the wait bars.',
};

/** Why the limits are not what somebody has just chosen, or cannot be chosen. null: there is nothing to say. */
export function limitsWords(
  why: Exclude<ChangeResult, 'ok'> | 'silent' | null
): Words | null {
  switch (why) {
    case 'silent':
      return {
        is: 'The hub does not answer. The limits can be changed when it is back.',
      };
    case 'crossed':
      return {
        is: 'Not changed. The other limit was changed on another screen.',
      };
    case 'failed':
      return { is: 'The hub could not save this. Its log says why.' };
    case 'no-answer':
      return {
        is: 'The hub did not answer. Look at the value when it is back.',
      };
    // The whole page says that in a moment.
    case 'not-signed-in':
    case null:
      return null;
  }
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
    more: `Its store was damaged when it started, so what it had kept is gone. The limits of a wait are ${SETTING_DEFAULTS.alertMin} and ${SETTING_DEFAULTS.takeoverMin} minutes again.`,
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
  'config-not-used': {
    short: 'config not used',
    is: 'The hub could not use the config',
    more: 'So it reads only one config folder of each agent, and sessions can be missing here.',
    todo: [
      '',
      DOCTOR,
      ' says what is wrong. After you have corrected it, start the hub again.',
    ],
  },
};

export const rowFor = (kinds: readonly Notice['kind'][]) =>
  `Hub: ${kinds.length === 1 ? NOTICES[kinds[0]].short : `${kinds.length} notices`}`;
