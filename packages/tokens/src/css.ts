/**
 * The CSS, made from the data in this package. `pnpm build` writes it to
 * dist/tokens.css, and nobody edits it.
 *
 * The attributes, on any element:
 *   data-theme="panel"      a theme. Without it: Panel.
 *   data-mode="dark"        dark or light. Without it: what the system says.
 *   data-font="barlow"      a font. Without it: Barlow.
 *   data-layout="strip"     what a unit is. Sizes exist only inside of one.
 *   data-density="compact"  the sizes of a small tile, inside of a layout. Also `mini`.
 *   data-surface="need"     a lit area: the usual roles get the colours for it.
 *   data-motion="reduced"   on the root: no motion, as when the system asks for it.
 */

import { WAIT_LIMITS } from './board.js';
import { ICON_STROKE, ICON_STROKE_LARGE } from './icons.js';
import {
  DEFAULT_FONT,
  FONTS,
  MONO,
  WEIGHTS,
  X_HEIGHT,
  type FontId,
} from './fonts.js';
import { MOTION, PRESS_SCALE, STATE } from './motion.js';
import {
  BUTTON_TEXT,
  DENSITY,
  ICON,
  LANE,
  LINE,
  LINE_HEIGHT,
  POINTER,
  RADIUS,
  SPACE,
  TEXT,
  TEXT_MIN,
  TILE_JOIN,
  TOUCH,
  UNIT,
  WAIT_MARK,
  type DensityId,
  type LayoutId,
  type TextSize,
} from './sizes.js';
import {
  DEFAULT_THEME,
  SURFACES,
  THEMES,
  WAIT_BAR,
  type ColourRole,
  type SurfaceId,
  type ThemeId,
} from './themes.js';

type Declarations = Record<string, string | number>;

const rule = (selector: string, declarations: Declarations, indent = '') =>
  [
    `${indent}${selector} {`,
    ...Object.entries(declarations).map(([k, v]) => `${indent}  ${k}: ${v};`),
    `${indent}}`,
  ].join('\n');

const keys = <K extends string>(record: Record<K, unknown>) =>
  Object.keys(record) as K[];

/** `{ a: 1 }` becomes `{ --x-a: f(1) }`. */
const each = <T>(
  prefix: string,
  record: Record<string, T>,
  value: (v: T) => string | number
): Declarations =>
  Object.fromEntries(
    Object.entries(record).map(([k, v]) => [`--${prefix}-${k}`, value(v)])
  );

const units = (n: number) => (n === 0 ? '0px' : `calc(var(--u) * ${n})`);

const textSize = ({ size, fit }: TextSize) =>
  fit === 0
    ? units(size)
    : `max(var(--fs-min), var(--u) * ${size}${' * var(--fit)'.repeat(fit)})`;

function themeColours(id: ThemeId): Declarations {
  const { dark, light } = THEMES[id];
  return {
    ...Object.fromEntries(
      keys<ColourRole>(dark).map((role) => [
        `--c-${role}`,
        dark[role] === light[role]
          ? dark[role]
          : `light-dark(${light[role]}, ${dark[role]})`,
      ])
    ),
    ...each('c', WAIT_BAR, (role) => `var(--c-${role})`),
  };
}

const surface = (id: SurfaceId): Declarations => ({
  ...each('c', SURFACES[id], (role) => `var(--c-${role})`),
  background: `var(--c-${id})`,
  color: 'var(--c-ink)',
});

const font = (id: FontId): Declarations => ({
  '--font': `${FONTS[id].family},sans-serif`,
  '--fit': FONTS[id].width,
});

function density(id: DensityId): Declarations {
  return Object.fromEntries(
    Object.entries(DENSITY[id]).map(([k, v]: [string, number | TextSize]) => [
      `--tile-${k}`,
      typeof v === 'number' ? units(v) : textSize(v),
    ])
  );
}

const sizes: Declarations = {
  '--fs-min': units(TEXT_MIN),
  ...each('fs', TEXT, textSize),
  ...each('lh', LINE_HEIGHT, (v) => v),
  ...each('sp', SPACE, units),
  ...each('r', RADIUS, units),
  ...each('line', LINE, units),
  '--line-hair': `max(1px, ${units(LINE.hair)})`,
  ...each('icon', ICON, units),
  '--icon-stroke': ICON_STROKE,
  '--icon-stroke-large': ICON_STROKE_LARGE,
  ...each('lane', LANE, units),
  '--tile-join': units(TILE_JOIN),
  '--wait-mark': units(WAIT_MARK.gap),
  '--wait-mark-side': units(WAIT_MARK.side),
  '--wait-mark-at': `${(WAIT_LIMITS.alertMin / WAIT_LIMITS.takeoverMin) * 100}%`,
  ...each('touch', TOUCH, units),
  '--touch': units(TOUCH.min),
  '--touch-tile': units(TOUCH.min),
};

const motion: Declarations = {
  ...Object.fromEntries(
    Object.entries(MOTION).map(([id, { duration, easing, repeat }]) => [
      `--motion-${id}`,
      `mc-${id} ${duration} ${easing} ${repeat}`,
    ])
  ),
  ...each('state', STATE, (v) => v),
  '--press-scale': PRESS_SCALE,
};

/** Ends at once instead of `none`, so that code that waits for the end goes on. */
const still: Declarations = {
  'animation-duration': '0.01ms !important',
  'animation-delay': '0s !important',
  'animation-iteration-count': '1 !important',
  'transition-duration': '0.01ms !important',
  'transition-delay': '0s !important',
  'scroll-behavior': 'auto !important',
};
/** `*` does not reach the parts of a view transition. */
const everything = (scope: string) =>
  [
    '*',
    '*::before',
    '*::after',
    '::view-transition-group(*)',
    '::view-transition-old(*)',
    '::view-transition-new(*)',
  ]
    .map((s) => (s.startsWith('*') ? `${scope} ${s}` : `${scope}${s}`))
    .join(', ');

const pointerLayouts = keys<LayoutId>(UNIT)
  .filter((id) => id !== 'strip')
  .map((id) => `[data-layout='${id}']`)
  .join(', ');

/**
 * @param fontFolder where the font files are, seen from the CSS file
 */
export function tokensCss(fontFolder = '../fonts'): string {
  const licences = Object.values(FONTS)
    .filter((f) => f.copyright)
    .map((f) => ` * ${f.name}: ${f.copyright}`);
  // `size-adjust` and not the property `font-size-adjust`: Chrome 159 applies that one
  // twice at some sizes, and then a word is cut that fits at every other size.
  const fontFaces = Object.values(FONTS).flatMap(({ family, xHeight, files }) =>
    files.map(({ file, weight, range }) =>
      rule('@font-face', {
        'font-family': family,
        'font-weight': weight,
        'font-display': 'block',
        ...(xHeight
          ? { 'size-adjust': `${((X_HEIGHT / xHeight) * 100).toFixed(1)}%` }
          : {}),
        src: `url('${fontFolder}/${file}') format('woff2')`,
        ...(range ? { 'unicode-range': range } : {}),
      })
    )
  );

  return `${[
    // `/*!` survives a minifier, and the licence asks for the copyright lines.
    ['/*! Fonts under the SIL Open Font License 1.1, see OFL.txt.', ...licences]
      .join('\n')
      .concat(' */'),
    '/* Made by packages/tokens. Change the data there, not this file. */',
    ...fontFaces,

    '/* A length, so that a container inside of a layout does not change it. */',
    rule('@property --u', {
      syntax: "'<length>'",
      inherits: 'true',
      'initial-value': '4px',
    }),

    rule(':root', {
      'color-scheme': 'light dark',
      '--mono': MONO,
      ...each('fw', WEIGHTS, (v) => v),
      ...motion,
    }),
    rule("[data-mode='dark']", { 'color-scheme': 'dark' }),
    rule("[data-mode='light']", { 'color-scheme': 'light' }),

    ...keys(THEMES).map((id) =>
      rule(
        `${id === DEFAULT_THEME ? ':root, ' : ''}[data-theme='${id}']`,
        themeColours(id)
      )
    ),
    ...keys(FONTS).map((id) =>
      rule(
        `${id === DEFAULT_FONT ? ':root, ' : ''}[data-font='${id}']`,
        font(id)
      )
    ),
    ...keys(SURFACES).map((id) => rule(`[data-surface='${id}']`, surface(id))),

    ...keys(UNIT).map((id) =>
      rule(`[data-layout='${id}']`, {
        '--u': UNIT[id],
        '--fs-button': `var(--fs-${BUTTON_TEXT[id]})`,
      })
    ),
    rule('[data-layout]', {
      ...sizes,
      ...density('large'),
      'font-family': 'var(--font)',
      'font-weight': 'var(--fw-text)',
      'font-size': 'var(--fs-text)',
      'font-variant-ligatures': 'none',
      'line-height': 'var(--lh-label)',
    }),
    rule(pointerLayouts, {
      '--touch': units(POINTER.mouse),
      '--touch-tile': units(POINTER['mouse-tile']),
    }),
    `@media (any-pointer: coarse) {\n${rule(
      pointerLayouts,
      {
        '--touch': `max(${POINTER.touchMinPx}px, ${units(POINTER.touch)})`,
        '--touch-tile': `max(${POINTER.touchMinPx}px, ${units(POINTER.touch)})`,
      },
      '  '
    )}\n}`,
    ...(['compact', 'mini'] as const).map((id) =>
      rule(`[data-density='${id}']`, density(id))
    ),

    ...Object.entries(MOTION).map(
      ([id, { frames }]) =>
        `@keyframes mc-${id} {\n${Object.entries(frames)
          .map(([at, look]) => rule(at, look, '  '))
          .join('\n')}\n}`
    ),
    `@media (prefers-reduced-motion: reduce) {\n${rule(everything(':root'), still, '  ')}\n}`,
    rule(everything(":root[data-motion='reduced']"), still),
  ].join('\n\n')}\n`;
}
