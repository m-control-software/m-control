/**
 * Which colours meet on the screen, how far apart they have to be, and why.
 * test/contrast.test.ts checks every pair in every theme, dark and light.
 *
 * The limits are those of WCAG 2.2, level AA: 4.5 for text (1.4.3), and 3 for what
 * you need to see to understand or use something (1.4.11, 2.4.7). High contrast
 * reaches level AAA for text, which is 7 (1.4.6). We never use the lower limit for
 * large text. `pnpm look` fails when text on the specimen page has a pair that is not
 * listed here.
 */

import {
  SURFACES,
  THEMES,
  WAIT_BAR,
  type ColourRole,
  type Hex,
  type Mode,
  type Palette,
  type SurfaceId,
  type ThemeId,
} from './themes.js';
import { STATE } from './motion.js';

export const LIMITS = { text: 4.5, textHighContrast: 7, graphic: 3 } as const;

export interface Pair {
  front: ColourRole;
  back: ColourRole;
  why: string;
  /** Text of something you can tap: also checked under the mouse. */
  hover?: boolean;
}

const text = (
  front: ColourRole,
  back: ColourRole,
  why: string,
  hover = false
): Pair => ({ front, back, why, hover });
const graphic = (front: ColourRole, back: ColourRole, why: string): Pair => ({
  front,
  back,
  why,
});

/** Text on its background. */
export const TEXT_PAIRS: Pair[] = [
  text('ink', 'tile', 'Names, titles and statuses.', true),
  text('ink', 'panel', 'The lane, the settings.', true),
  text('ink', 'hatch', 'The dark stripes of a tile with no reading.', true),
  text('ink', 'spot', 'How many sessions are not shown.'),
  text('ink', 'field', 'What you type, and commands.'),
  text('ink', 'add', 'An added line of a diff.'),
  text('ink', 'del', 'A deleted line of a diff.'),
  text('mute', 'tile', 'Agent, branch, idle sessions.', true),
  text('mute', 'panel', 'The lane, and tiles that step back.', true),
  text('mute', 'spot', 'Whatever a free place says.'),
  text('mute', 'field', 'The hint in an empty text box.'),
  text('ended', 'panel', 'An ended session.', true),
  text('count', 'panel', 'The number of sessions that need you.'),
  text('on-need', 'need', 'Everything on a lit tile or lane.', true),
  text('need-mute', 'need', 'Agent, branch and source on a lit tile.', true),
  text('need', 'on-need', 'A button on a lit tile or lane.', true),
  text('on-fail', 'fail', 'Everything on a failed tile or lane.', true),
  text('fail', 'on-fail', 'A button on a failed lane.', true),
  text('on-plate', 'plate', 'Buttons, and the band of `done`.', true),
];

/** Shapes that you need to see. */
export const GRAPHIC_PAIRS: Pair[] = [
  graphic('ok', 'tile', 'The icon of a working session.'),
  graphic('ok', 'panel', 'The same, while other tiles step back.'),
  graphic('start', 'tile', 'The icon of a starting session.'),
  graphic('start', 'panel', 'The same, while other tiles step back.'),
  graphic('plate', 'tile', 'A button, and what is selected.'),
  graphic('plate', 'panel', 'A button, and what is selected.'),
  graphic('edge', 'field', 'The outline of a text box.'),
  graphic('edge', 'panel', 'The outline of an ended session.'),
  graphic(
    'focus',
    'field',
    'The keyboard focus. The ring has a line of `field` on both sides, because no blue reaches 3 on amber, on red and on the grout at once.'
  ),
  ...[undefined, ...(Object.keys(SURFACES) as SurfaceId[])].map((surface) => {
    const bar = { ...WAIT_BAR, ...(surface && SURFACES[surface]) };
    return graphic(
      bar['wait-fill'],
      bar['wait-empty'],
      'A wait bar: where the wait is now, and the mark of the alert limit, which is a gap in the colour of the empty part between two lines in the colour of the full one.'
    );
  }),
];

/**
 * Pairs that stay below 3 on purpose. Each says what carries the meaning instead.
 * Do not add one to make a check pass.
 */
export const NOT_NEEDED: Pair[] = [
  graphic(
    'need',
    'tile',
    'A lit tile next to a plain one. It also has an icon and words, which pass, and on light themes a line around it.'
  ),
  graphic('fail', 'tile', 'The same for a failed session.'),
  graphic(
    'need-track',
    'need',
    'The empty part of a wait bar on its tile. Every bar runs from edge to edge of its tile, so its end is known, and the tile says the minutes.'
  ),
  graphic('fail-track', 'fail', 'The same in a failed lane.'),
  graphic('wait-track', 'panel', 'The same in the lane.'),
  graphic(
    'hatch',
    'tile',
    'The stripes of a session that cannot be read. Its icon and its words say it too.'
  ),
  graphic('edge', 'hatch', 'The dashed edge of the same tile.'),
  graphic('tile', 'grout', 'Where a tile ends. Its text shows where it is.'),
  graphic('tile', 'panel', 'A choice in the settings. Its text is the choice.'),
  graphic('spot', 'grout', 'A free place says nothing.'),
  graphic('brand-spot', 'panel', 'A logo has no limit.'),
];

const channels = (hex: Hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(hex: Hex): number {
  const [r, g, b] = channels(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio of WCAG, from 1 to 21. */
export function contrast(a: Hex, b: Hex): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** `top` with this opacity over `bottom`. */
export function blend(top: Hex, bottom: Hex, opacity: number): Hex {
  const under = channels(bottom);
  const mixed = channels(top).map((c, i) =>
    Math.round(c * opacity + under[i] * (1 - opacity))
      .toString(16)
      .padStart(2, '0')
  );
  return `#${mixed.join('')}`;
}

/** The colour of the text that a control is covered with under the mouse. */
const coverOn = (back: ColourRole): ColourRole =>
  TEXT_PAIRS.find((p) => p.back === back)!.front;

export interface Finding {
  theme: ThemeId;
  mode: Mode;
  pair: string;
  ratio: number;
  limit: number;
}

function colour(palette: Palette, role: ColourRole): Hex {
  const value = palette[role];
  if (value === 'transparent') {
    // Only the two extra lines of light themes can be that, and no pair uses them.
    throw new RangeError(`${role} is transparent, so it has no contrast.`);
  }
  return value;
}

/** Every pair in one palette, with its ratio and its limit. */
export function measure(theme: ThemeId, mode: Mode): Finding[] {
  const palette = THEMES[theme][mode];
  const textLimit =
    theme === 'contrast' ? LIMITS.textHighContrast : LIMITS.text;
  const row = (name: string, a: Hex, b: Hex, limit: number): Finding => ({
    theme,
    mode,
    pair: name,
    ratio: contrast(a, b),
    limit,
  });
  return [
    ...TEXT_PAIRS.flatMap(({ front, back, hover }) => {
      const [a, b] = [colour(palette, front), colour(palette, back)];
      const rows = [row(`${front} on ${back}`, a, b, textLimit)];
      if (hover) {
        const covered = blend(colour(palette, coverOn(back)), b, STATE.hover);
        // Only for a moment, so AA is enough in High contrast too.
        rows.push(
          row(`${front} on ${back}, mouse over`, a, covered, LIMITS.text)
        );
      }
      return rows;
    }),
    ...GRAPHIC_PAIRS.map(({ front, back }) =>
      row(
        `${front} on ${back}`,
        colour(palette, front),
        colour(palette, back),
        LIMITS.graphic
      )
    ),
  ];
}
