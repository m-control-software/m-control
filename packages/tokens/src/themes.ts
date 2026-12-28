/**
 * Every colour of the dashboard. A theme is only a list of colours, once for dark
 * and once for light, and cannot change the layout.
 *
 * The values come from the approved mockup (docs/design/). Where contrast.ts needed
 * another one, the comment has the old value.
 */

export type Hex = `#${string}`;

/** What a colour is for. In CSS, `on-need` is `--c-on-need`. */
export interface Palette {
  /** Between the tiles, and behind everything. */
  grout: Hex;
  /** The lane, and other areas that are not a tile. */
  panel: Hex;
  tile: Hex;
  /** A place on the board without a session. */
  spot: Hex;
  /** Text, and text that can wait. */
  ink: Hex;
  mute: Hex;

  /** "Needs you", and nothing else in any theme. */
  need: Hex;
  'on-need': Hex;
  'need-mute': Hex;
  'need-track': Hex;
  fail: Hex;
  'on-fail': Hex;
  'fail-track': Hex;
  /** A button, and the band of `done`. */
  plate: Hex;
  'on-plate': Hex;

  /** The icons of `working` and `starting`. */
  ok: Hex;
  start: Hex;

  /** The stripes and the edge of what is not known. The edge is also every thin line. */
  hatch: Hex;
  edge: Hex;

  /** The empty part of a wait bar outside of a lit tile. */
  'wait-track': Hex;
  /** The big number of waiting sessions. */
  count: Hex;
  /** Text of an ended session. */
  ended: Hex;
  /** A line around a lit tile, and one inside the edge that pulses. */
  'lit-ring': Hex | 'transparent';
  'alarm-line': Hex | 'transparent';

  /** Behind text that you type, code, and the ring of the keyboard focus. */
  field: Hex;
  focus: Hex;
  /** Added and deleted lines of a diff. */
  add: Hex;
  del: Hex;

  'brand-ink': Hex;
  'brand-spot': Hex;
  /** The logo in one colour, on an alert. */
  'brand-on-need': Hex;
}

export type ColourRole = keyof Palette;
export type Mode = 'dark' | 'light';
export type ThemeId =
  | 'panel'
  | 'signal'
  | 'pine'
  | 'plum'
  | 'harbour'
  | 'contrast';

export interface Theme {
  name: string;
  dark: Palette;
  light: Palette;
}

type Shared =
  | 'count'
  | 'ended'
  | 'lit-ring'
  | 'alarm-line'
  | 'wait-track'
  | 'field'
  | 'focus'
  | 'add'
  | 'del'
  | 'brand-ink'
  | 'brand-spot'
  | 'brand-on-need';
type Own = Omit<Palette, Shared> & Partial<Pick<Palette, Shared>>;

const dark = (own: Own): Palette => ({
  field: '#0d1114',
  focus: '#5cb0ff',
  add: '#1d4632',
  del: '#54282b',
  'brand-ink': '#f8f6f2',
  'brand-spot': '#ff6900',
  'brand-on-need': '#000000',
  count: own.need,
  ended: own.mute,
  'wait-track': own.hatch,
  'lit-ring': 'transparent',
  'alarm-line': 'transparent',
  ...own,
});

const light = (own: Own): Palette => ({
  field: '#f4f7f8',
  focus: '#0058c8',
  add: '#b4dcc1',
  del: '#eebfc0',
  'brand-ink': '#0c0d10',
  'brand-spot': '#ff6900',
  'brand-on-need': '#000000',
  // The strongest colour is not dark enough for text here, nor for an edge.
  count: own.ink,
  ended: own.ink,
  'wait-track': own.edge,
  'lit-ring': own.plate,
  'alarm-line': own['on-need'],
  ...own,
});

export const THEMES: Record<ThemeId, Theme> = {
  panel: {
    name: 'Panel',
    dark: dark({
      grout: '#11171b',
      panel: '#1a2329',
      tile: '#26323a',
      spot: '#1c262c',
      ink: '#e9eff2',
      mute: '#a5b4bc',
      need: '#ffb21a',
      'on-need': '#1d1300',
      'need-mute': '#4a3300',
      'need-track': '#c98500',
      fail: '#c8232c',
      'on-fail': '#ffffff',
      'fail-track': '#db7076',
      plate: '#dfe8ec',
      'on-plate': '#131b20',
      ok: '#6fd39a',
      start: '#74c9ee',
      hatch: '#33424b',
      edge: '#7b8d97',
    }),
    light: light({
      grout: '#8d9ca3',
      panel: '#b7c3c8',
      tile: '#d6dfe2',
      spot: '#9cabb2',
      ink: '#10191e',
      mute: '#314048', // was #3a4a52, 3.89 on a spot
      need: '#ffb21a',
      'on-need': '#1d1300',
      'need-mute': '#4a3300',
      'need-track': '#c98500',
      fail: '#b3141f',
      'on-fail': '#ffffff',
      'fail-track': '#ce666d',
      plate: '#17242b',
      'on-plate': '#f2f7f9',
      ok: '#0c6a39',
      start: '#0a5a86',
      hatch: '#bcc8cd',
      edge: '#4d5d65',
    }),
  },
  signal: {
    name: 'Signal',
    // The brand orange means "needs you" here, so the logo has one colour.
    dark: dark({
      grout: '#000000',
      panel: '#0c0d10',
      tile: '#1c1e23',
      spot: '#121317',
      ink: '#f8f6f2',
      mute: '#aeaca7',
      need: '#ff6900',
      'on-need': '#140600',
      'need-mute': '#381600',
      'need-track': '#b84c00',
      fail: '#b0123c',
      'on-fail': '#ffffff',
      'fail-track': '#cc6580',
      plate: '#f8f6f2',
      'on-plate': '#0c0d10',
      ok: '#7ed6a0',
      start: '#8cc8f0',
      hatch: '#30333a',
      edge: '#7c7e85',
      'brand-spot': '#f8f6f2',
    }),
    light: light({
      grout: '#aeaaa1',
      panel: '#dedad2',
      tile: '#f8f6f2',
      spot: '#c5c1b8',
      ink: '#0c0d10',
      mute: '#4d4a45',
      need: '#ff6900',
      'on-need': '#140600',
      'need-mute': '#381600',
      'need-track': '#b84c00',
      fail: '#a00f35',
      'on-fail': '#ffffff',
      'fail-track': '#c1637c',
      plate: '#0c0d10',
      'on-plate': '#f8f6f2',
      ok: '#0b6b3c',
      start: '#0a5a8c',
      hatch: '#dad5cb',
      edge: '#6a665e',
      'wait-track': '#4f4b44', // was the edge, 1.98 against the filled part
      'brand-spot': '#0c0d10',
    }),
  },
  pine: {
    name: 'Pine',
    dark: dark({
      grout: '#07181b',
      panel: '#0d252a',
      tile: '#173a40',
      spot: '#102c31',
      ink: '#e4f1e6',
      mute: '#a5c4bd',
      need: '#d3ec4a',
      'on-need': '#161c00',
      'need-mute': '#3b4600',
      'need-track': '#93a72a',
      fail: '#c9283e',
      'on-fail': '#ffffff',
      'fail-track': '#dc7382',
      plate: '#e4f1e6',
      'on-plate': '#0d252a',
      ok: '#7fd8b4',
      start: '#8fd0ee',
      hatch: '#255058',
      edge: '#6c9b95',
    }),
    light: light({
      grout: '#8fa78b',
      panel: '#c6d6bf',
      tile: '#e8f1e2',
      spot: '#a9bda4',
      ink: '#12252b',
      mute: '#374d49', // was #3a504c, 4.32 on a spot
      need: '#c4e021',
      'on-need': '#161c00',
      'need-mute': '#3b4600',
      'need-track': '#8da314',
      fail: '#a80f2c',
      'on-fail': '#ffffff',
      'fail-track': '#c66376',
      plate: '#12333a',
      'on-plate': '#eef5ea',
      ok: '#0c6848',
      start: '#0b5a80',
      hatch: '#ccdac5',
      edge: '#4c6a60',
    }),
  },
  plum: {
    name: 'Plum',
    dark: dark({
      grout: '#110a18',
      panel: '#1d1227',
      tile: '#30203f',
      spot: '#23162f',
      ink: '#f3ebf9',
      mute: '#c2b2cf',
      need: '#ff9ec4',
      'on-need': '#2b0717',
      'need-mute': '#5a1735',
      'need-track': '#c7668f',
      fail: '#c41e2e',
      'on-fail': '#ffffff',
      'fail-track': '#d96d77',
      plate: '#f3ebf9',
      'on-plate': '#1d1227',
      ok: '#86dcae',
      start: '#93c8f5',
      hatch: '#47335a',
      edge: '#8f7ba1',
    }),
    light: light({
      grout: '#9d8bb0',
      panel: '#cfc3de',
      tile: '#ece5f4',
      spot: '#b3a4c4',
      ink: '#21132c',
      mute: '#493858', // was #4e3d5d, 4.20 on a spot
      need: '#ff8fb9',
      'on-need': '#2b0717',
      'need-mute': '#5a1735',
      'need-track': '#c4547f',
      fail: '#a00d22',
      'on-fail': '#ffffff',
      'fail-track': '#c1626f',
      plate: '#2a1838',
      'on-plate': '#f3edf8',
      ok: '#0c6640',
      start: '#164f94',
      hatch: '#d2c6e0',
      edge: '#66547a',
    }),
  },
  harbour: {
    name: 'Harbour',
    dark: dark({
      grout: '#060d1b',
      panel: '#0d1930',
      tile: '#1a2c4f',
      spot: '#11203c',
      ink: '#e8f0ff',
      mute: '#a9bbdc',
      need: '#52d6fb',
      'on-need': '#001f29',
      'need-mute': '#00404f',
      'need-track': '#2592b3',
      fail: '#ce2640', // was #cf2740, 4.46 for a button under the mouse
      'on-fail': '#ffffff',
      'fail-track': '#e07383',
      plate: '#e8f0ff',
      'on-plate': '#0d1930',
      ok: '#86e0ac',
      start: '#c4b8ff',
      hatch: '#2b426f',
      edge: '#7389b3',
    }),
    light: light({
      grout: '#8399bd',
      panel: '#b9c9e3',
      tile: '#dde6f5',
      spot: '#9caecc',
      ink: '#0b1833',
      mute: '#2f4165', // was #33466a, 4.20 on a spot
      need: '#35c8f2',
      'on-need': '#001f29',
      'need-mute': '#00404f',
      'need-track': '#178dae',
      fail: '#ab1029',
      'on-fail': '#ffffff',
      'fail-track': '#c86474',
      plate: '#10244a',
      'on-plate': '#eef3fc',
      ok: '#0b6640',
      start: '#4a37a0',
      hatch: '#c0cee6',
      edge: '#465c86',
    }),
  },
  contrast: {
    name: 'High contrast',
    dark: dark({
      grout: '#8c8c8c',
      panel: '#000000',
      tile: '#000000',
      spot: '#000000',
      ink: '#ffffff',
      mute: '#e6e6e6',
      need: '#ffe600',
      'on-need': '#000000',
      'need-mute': '#000000',
      'need-track': '#a39300',
      fail: '#ff6b6b',
      'on-fail': '#000000',
      'fail-track': '#a64646',
      plate: '#ffffff',
      'on-plate': '#000000',
      ok: '#7dffb0',
      start: '#8fd8ff',
      hatch: '#3a3a3a',
      edge: '#ffffff',
      field: '#000000',
    }),
    light: light({
      grout: '#4a4a4a',
      panel: '#ffffff',
      tile: '#ffffff',
      spot: '#ffffff',
      ink: '#000000',
      mute: '#1f1f1f',
      need: '#ffd500',
      'on-need': '#000000',
      'need-mute': '#000000',
      'need-track': '#a88c00',
      fail: '#a30000',
      'on-fail': '#ffffff',
      'fail-track': '#c35959',
      plate: '#000000',
      'on-plate': '#ffffff',
      ok: '#00582a',
      start: '#00457a',
      hatch: '#d4d4d4',
      edge: '#000000',
      field: '#ffffff',
    }),
  },
};

export const DEFAULT_THEME: ThemeId = 'panel';

/**
 * On a lit area the same roles have other colours. A tile, a lane and what is inside
 * use `tile`, `ink`, `mute` and `plate` as everywhere else, and get the right ones.
 */
export type SurfaceId = 'need' | 'fail';
/** Roles that exist only in the CSS: the two colours of a wait bar. */
export type WaitRole = 'wait-fill' | 'wait-empty';

export const WAIT_BAR: Record<WaitRole, ColourRole> = {
  'wait-fill': 'need',
  'wait-empty': 'wait-track',
};

export const SURFACES: Record<
  SurfaceId,
  Partial<Record<ColourRole | WaitRole, ColourRole>>
> = {
  need: {
    tile: 'need',
    panel: 'need',
    ink: 'on-need',
    mute: 'need-mute',
    count: 'on-need',
    edge: 'on-need',
    plate: 'on-need',
    'on-plate': 'need',
    'wait-fill': 'on-need',
    'wait-empty': 'need-track',
    'brand-ink': 'brand-on-need',
    'brand-spot': 'brand-on-need',
  },
  fail: {
    tile: 'fail',
    panel: 'fail',
    ink: 'on-fail',
    mute: 'on-fail',
    count: 'on-fail',
    edge: 'on-fail',
    plate: 'on-fail',
    'on-plate': 'fail',
    'wait-fill': 'on-fail',
    'wait-empty': 'fail-track',
    'brand-ink': 'on-fail',
    'brand-spot': 'on-fail',
  },
};
