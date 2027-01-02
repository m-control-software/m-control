/**
 * Every size, in units. On the strip, one unit is 1 % of the height, which is 1 mm
 * on a Xeneon Edge, so Windows scaling changes nothing you see. On the other
 * screens it is about 4 CSS px, and nowhere less.
 *
 * To change a size, change it here and nowhere else.
 */

export type LayoutId = 'strip' | 'desktop' | 'ultrawide';

/** A unit is never smaller, in any window: the smallest text is 14 px then. */
export const UNIT_MIN_PX = 4;

const unit = (share: string) => `max(${UNIT_MIN_PX}px, ${share})`;

/** What one unit is. `cqh` and `cqw` mean the window where there is no container. */
export const UNIT: Record<LayoutId, string> = {
  strip: unit('1cqh'),
  desktop: unit('calc(100cqw / 470)'),
  ultrawide: unit('calc(100cqw / 780)'),
};

/** For fingers. Not tried on a real Xeneon yet (O-6). */
export const TOUCH = {
  /** The smallest thing on the strip that you can tap: 10 mm. */
  min: 10,
  /** Approve and Deny: 14 mm. */
  decide: 14,
  /** Buttons that you use often or without looking: the chat, the steppers. */
  often: 12,
  choice: 11.5,
  close: 11,
  takeover: 20,
  /** The on-screen keyboard. */
  key: 11,
  'key-width': 10.5,
  /** Between two of them, where a slip matters. */
  gap: 2,
  'decide-gap': 8,
  'key-gap': 1.4,
} as const;

/** On the other screens the smallest control follows what the computer has. */
export const POINTER = {
  /** Only a mouse, and the same for a button on a tile. */
  mouse: 9,
  'mouse-tile': 8,
  /** Also a touch screen: this, and never less than the pixels below. */
  touch: 11,
  touchMinPx: 44,
} as const;

/** The smallest text on the strip: 3.5 mm. No width factor goes below it. */
export const TEXT_MIN = 3.5;

export interface TextSize {
  size: number;
  /**
   * How often the width factor of the font applies: 0 for text that has room in
   * every font, 2 for big numbers, whose digits differ most.
   */
  fit: 0 | 1 | 2;
}

export const TEXT = {
  /** Agent, branch, where a status comes from. */
  meta: { size: TEXT_MIN, fit: 0 },
  code: { size: 3.9, fit: 0 },
  text: { size: 4.1, fit: 1 },
  /** What a session did. */
  log: { size: 4.2, fit: 0 },
  /** Conversations. */
  chat: { size: 4.3, fit: 0 },
  choice: { size: 4.3, fit: 1 },
  theme: { size: 4.4, fit: 1 },
  item: { size: 5, fit: 1 },
  lead: { size: 5, fit: 0 },
  source: { size: 5.6, fit: 0 },
  action: { size: 6, fit: 0 },
  /** The project on a failed alert. */
  'alert-item': { size: 6.4, fit: 1 },
  /** The project on an alert, and the banner. */
  'alert-name': { size: 7, fit: 0 },
  /** A wait in the lane. */
  wait: { size: 7.2, fit: 1 },
  title: { size: 7.4, fit: 0 },
  'action-large': { size: 8, fit: 0 },
  head: { size: 9, fit: 1 },
  empty: { size: 13, fit: 0 },
  takeover: { size: 17, fit: 0 },
  'alert-wait': { size: 24, fit: 2 },
  count: { size: 25, fit: 0 },
  'takeover-wait': { size: 25, fit: 2 },
} satisfies Record<string, TextSize>;

export type TextRole = keyof typeof TEXT;

/** The text of a button. */
export const BUTTON_TEXT: Record<LayoutId, TextRole> = {
  strip: 'item',
  desktop: 'text',
  ultrawide: 'text',
};

/** `long`: a text of many lines, which somebody reads from its start to its end. */
export const LINE_HEIGHT = {
  solid: 1,
  label: 1.12,
  read: 1.3,
  long: 1.45,
} as const;

export const SPACE = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  /** Between two lines of labels, from letters to letters. */
  label: 2.6,
} as const;

/** A wait in the lane: above it, above its second line, and above its bar. */
export const LANE = { item: 2.8, words: 2, bar: 2.3 } as const;

export const RADIUS = { button: 1.4, swatch: 0.4 } as const;

/** Lines. The thinnest one is never less than a pixel. */
export const LINE = {
  hair: 0.18,
  /** The outline of a control, and dashes. */
  control: 0.5,
  /** Around a lit tile, on light themes. */
  ring: 0.9,
  selected: 1.1,
  /** The edge of the strip during an alert. */
  edge: 1.8,
  /** The keyboard focus, and the line on both sides that keeps it visible. */
  focus: 1.1,
  'focus-halo': 0.4,
} as const;

export const ICON = {
  choice: 4.2,
  text: 4.6,
  title: 5,
  button: 5.4,
  action: 6,
  banner: 7,
  alert: 17,
  takeover: 44,
} as const;

/** The mark of the alert limit on a wait bar: a gap with a line on each side. */
export const WAIT_MARK = { gap: 0.7, side: 0.5 } as const;

export type DensityId = 'large' | 'compact' | 'mini';

/** A tile. Up to 8 sessions are `large`, up to 20 `compact`. `mini` is next to a chat. */
export interface Density {
  /** Space inside the tile, and below the text when there is a wait bar. */
  top: number;
  bottom: number;
  'bottom-lit': number;
  name: TextSize;
  status: TextSize;
  age: TextSize;
  icon: number;
  /** Above the name, the title, the branch, and the line below the status. */
  'gap-name': number;
  'gap-title': number;
  'gap-branch': number;
  'gap-sub': number;
  /** Above and below the line with "Answer here", and the band of `done`. */
  'gap-answer': number;
  'under-answer': number;
  band: number;
  /** The wait bar, and the space below it. */
  wait: number;
  'wait-bottom': number;
}

export const DENSITY: Record<DensityId, Density> = {
  large: {
    top: 3.4,
    bottom: 3.2,
    'bottom-lit': 6.8,
    name: { size: 6.2, fit: 1 },
    status: { size: 5.4, fit: 1 },
    age: { size: 5.4, fit: 1 },
    icon: 6.6,
    'gap-name': 3.1,
    'gap-title': 2.6,
    'gap-branch': 2.3,
    'gap-sub': 2.5,
    'gap-answer': 1.4,
    'under-answer': 0.8,
    band: 1.1,
    wait: 2.4,
    'wait-bottom': 2.4,
  },
  compact: {
    top: 2.7,
    bottom: 2.2,
    'bottom-lit': 4.5,
    name: { size: 5, fit: 1 },
    status: { size: 4.7, fit: 1 },
    age: { size: 4.7, fit: 0 },
    icon: 5.2,
    'gap-name': 0,
    'gap-title': 2.2,
    'gap-branch': 0,
    'gap-sub': 0,
    'gap-answer': 0,
    'under-answer': 0,
    band: 1.1,
    wait: 1.7,
    'wait-bottom': 1.7,
  },
  mini: {
    top: 0,
    bottom: 0,
    'bottom-lit': 1.6,
    name: { size: 4.1, fit: 1 },
    status: { size: TEXT_MIN, fit: 0 },
    age: { size: TEXT_MIN, fit: 0 },
    icon: 5,
    'gap-name': 0,
    'gap-title': 0,
    'gap-branch': 0,
    'gap-sub': 1.9,
    'gap-answer': 0,
    'under-answer': 0,
    band: 0,
    wait: 1.3,
    'wait-bottom': 1.2,
  },
};

/** Tiles of one project stand closer together by this. */
export const TILE_JOIN = 0.75;
