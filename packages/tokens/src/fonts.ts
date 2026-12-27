/**
 * The fonts. A font is a name and a width factor, and cannot change the layout.
 *
 * All five that ship are under the SIL Open Font License 1.1, whose text is in
 * fonts/OFL.txt. None of them reserves its name, so a file that was cut down may
 * keep it. The files are the ones of the approved mockup: split by script, and
 * Iosevka also cut down to Latin.
 */

export type FontId =
  | 'barlow'
  | 'sofia'
  | 'inter'
  | 'atkinson'
  | 'iosevka'
  | 'system';

export interface FontFile {
  /** In fonts/. */
  file: string;
  /** One weight, or the range of a variable font. */
  weight: string;
  /** The `unicode-range`. Without one, the file is for every character. */
  range?: string;
}

export interface Font {
  name: string;
  /** The value of `font-family`, without the fallback. */
  family: string;
  /**
   * Letters of the same height are wider in some fonts. Text with `fit` in sizes.ts
   * is made smaller by this, so that no word is cut off.
   */
  width: number;
  /**
   * The height of a small letter as a share of the font size, read from the file. The
   * CSS makes it `X_HEIGHT` in every font, so 3.5 mm looks equally big in all of them.
   * Not known for the font of the system.
   */
  xHeight?: number;
  copyright?: string;
  files: FontFile[];
}

const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212';
const LATIN_EXT = 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF';

const split = (name: string, weight: string, part = ''): FontFile[] => [
  { file: `${name}${part}-latin.woff2`, weight, range: LATIN },
  { file: `${name}${part}-latin-ext.woff2`, weight, range: LATIN_EXT },
];
const twoWeights = (name: string): FontFile[] => [
  ...split(name, '500', '-500'),
  ...split(name, '700', '-700'),
];

export const FONTS: Record<FontId, Font> = {
  barlow: {
    name: 'Barlow',
    family: '"Barlow Semi Condensed"',
    width: 1,
    xHeight: 0.509,
    copyright:
      'Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)',
    files: twoWeights('barlow-semi-condensed'),
  },
  sofia: {
    name: 'Sofia Sans',
    family: '"Sofia Sans Semi Condensed"',
    width: 0.965,
    xHeight: 0.487,
    copyright:
      'Copyright 2019 The Sofia Sans Project Authors (https://github.com/lettersoup/Sofia-Sans)',
    files: split('sofia-sans-semi-condensed', '100 900'),
  },
  inter: {
    name: 'Inter Tight',
    family: '"Inter Tight"',
    width: 0.96,
    xHeight: 0.546,
    copyright:
      'Copyright 2022 The Inter Project Authors (https://github.com/rsms/inter-tight)',
    files: twoWeights('inter-tight'),
  },
  atkinson: {
    name: 'Atkinson',
    family: '"Atkinson Hyperlegible Next"',
    width: 0.88,
    xHeight: 0.496,
    copyright:
      'Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next)',
    files: twoWeights('atkinson-hyperlegible-next'),
  },
  iosevka: {
    name: 'Iosevka',
    family: '"Iosevka"',
    width: 0.88,
    xHeight: 0.52,
    copyright:
      'Copyright (c) 2015-2023, Renzhi Li (aka. Belleve Invis, belleve@typeof.net)',
    files: [
      { file: 'iosevka-500-latin.woff2', weight: '500' },
      { file: 'iosevka-700-latin.woff2', weight: '700' },
    ],
  },
  system: {
    name: 'System',
    family: '"Segoe UI Variable Text","Segoe UI",system-ui',
    width: 0.89,
    files: [],
  },
};

export const DEFAULT_FONT: FontId = 'barlow';

/** Commands, code and diffs, in every font. */
export const MONO = '"Cascadia Mono",Consolas,ui-monospace,monospace';

/** About the one of Barlow. */
export const X_HEIGHT = 0.506;

export const WEIGHTS = { text: 500, strong: 700 } as const;
