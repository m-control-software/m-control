/**
 * What each status of a session looks like: its words, its icon, its colours and
 * its motion. This is the only place that decides it.
 *
 * Colour never says anything alone: no two statuses share their words or their icon.
 * The names are those of the session model (docs/ROADMAP.md §3).
 */

import type { IconId } from './icons.js';
import type { MotionId } from './motion.js';
import type { ColourRole, SurfaceId } from './themes.js';

export type StatusId =
  | 'awaiting-permission'
  | 'awaiting-input'
  | 'failed'
  | 'done'
  | 'working'
  | 'starting'
  | 'idle'
  | 'stale'
  | 'unknown'
  | 'ended';

/**
 * How the tile is painted. Solid means known and hatched means not known.
 * - `lit`: filled with the colour of its surface
 * - `band`: plain, and the line with the status is a band of `plate`
 * - `outline`: only a thin line, on `panel`
 */
export type TileLook = 'lit' | 'plain' | 'band' | 'hatched' | 'outline';

export interface StatusLook {
  words: string;
  /** For a tile that is a few centimetres wide, next to the icon. */
  short: string;
  icon: IconId;
  look: TileLook;
  /** For `lit` only. */
  surface?: SurfaceId;
  /** Colour of the name, the title and the status. */
  ink: ColourRole;
  /** Colour of the icon, where it is not the one of the text. */
  iconInk?: ColourRole;
  /** What moves: the icon for `spin`, the tile for `arrive`. */
  motion?: MotionId;
  /** The session waits for the user, so it is in the lane and has a wait bar. */
  needsYou: boolean;
}

export const STATUSES: Record<StatusId, StatusLook> = {
  'awaiting-permission': {
    words: 'Needs permission',
    short: 'Permission',
    icon: 'permission',
    look: 'lit',
    surface: 'need',
    ink: 'ink',
    motion: 'arrive',
    needsYou: true,
  },
  'awaiting-input': {
    words: 'Needs an answer',
    short: 'Question',
    icon: 'input',
    look: 'lit',
    surface: 'need',
    ink: 'ink',
    motion: 'arrive',
    needsYou: true,
  },
  failed: {
    words: 'Failed',
    short: 'Failed',
    icon: 'failed',
    look: 'lit',
    surface: 'fail',
    ink: 'ink',
    needsYou: false,
  },
  done: {
    // No word about "read": the hub knows that a turn ended, and not what anybody has read (B-140).
    words: 'Done',
    short: 'Done',
    icon: 'done',
    look: 'band',
    ink: 'ink',
    needsYou: false,
  },
  working: {
    words: 'Working',
    short: 'Working',
    icon: 'working',
    look: 'plain',
    ink: 'ink',
    iconInk: 'ok',
    motion: 'spin',
    needsYou: false,
  },
  starting: {
    words: 'Starting',
    short: 'Starting',
    icon: 'starting',
    look: 'plain',
    ink: 'ink',
    iconInk: 'start',
    motion: 'spin',
    needsYou: false,
  },
  idle: {
    words: 'Idle',
    short: 'Idle',
    icon: 'idle',
    look: 'plain',
    ink: 'mute',
    needsYou: false,
  },
  stale: {
    words: 'No reading',
    short: 'No reading',
    icon: 'stale',
    look: 'hatched',
    ink: 'ink',
    needsYou: false,
  },
  unknown: {
    words: 'Status unknown',
    short: 'Unknown',
    icon: 'unknown',
    look: 'hatched',
    ink: 'ink',
    needsYou: false,
  },
  ended: {
    words: 'Ended',
    short: 'Ended',
    icon: 'ended',
    look: 'outline',
    ink: 'ended',
    needsYou: false,
  },
};

/** The words for a status that was inferred, not read: "Probably working". */
export function wordsOf(status: StatusId, { inferred = false } = {}): string {
  const { words } = STATUSES[status];
  return inferred
    ? `Probably ${words[0].toLowerCase()}${words.slice(1)}`
    : words;
}

/**
 * How long something has lasted, never wider than "59 min": "6 s", "59 min",
 * "1 h 05", from ten hours on "12 h", and from two days on "3 d".
 */
export function durationText(minutes: number): string {
  if (minutes < 1) return `${Math.floor(minutes * 60)} s`;
  const whole = Math.floor(minutes);
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  if (hours < 10) return `${hours} h ${String(whole % 60).padStart(2, '0')}`;
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}

/** The age of a reading, "read 2 s ago". Only its largest unit matters. */
export function readText(minutes: number): string {
  const [value, unit] = durationText(minutes).split(' ');
  return `read ${value} ${unit} ago`;
}
