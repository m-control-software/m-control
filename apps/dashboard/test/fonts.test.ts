import { TestBed } from '@angular/core/testing';
import { FONTS } from '@m-control/tokens';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Fonts } from '../src/shell/fonts';

/**
 * The files of a font. jsdom loads none, so these are made up: a face that asks for its file, and a hub that
 * sends it, does not have it, or says nothing at all. That no text goes meanwhile is in smoke-page-settings.mjs.
 */

const LATIN = 'U+0-FF, U+131';
const REST = 'U+100-2BA';
/** Inter Tight as the tokens have it: two weights, and the letters of each in two files. */
const FACES = [
  ['500', LATIN, 'a.woff2'],
  ['500', REST, 'b.woff2'],
  ['700', LATIN, 'c.woff2'],
  ['700', REST, 'd.woff2'],
] as const;

type Answer = 'comes' | 'fails' | 'hangs';
let asked: string[];
let answers: Record<string, Answer>;
let hanging: (() => void)[];
let added: string[];

beforeEach(() => {
  asked = [];
  answers = {};
  hanging = [];
  added = [];
  const rule = (family: string, [weight, range, file]: readonly string[]) => ({
    parentStyleSheet: { href: 'http://hub.test/styles.css' },
    style: {
      getPropertyValue: (name: string) =>
        ({
          'font-family': family,
          'font-weight': weight,
          'unicode-range': range,
          'size-adjust': '92.7%',
          src: `url("./media/${file}") format("woff2")`,
        })[name] ?? '',
    },
  });
  const rules = [
    ...FACES.map((face) => rule('"Inter Tight"', face)),
    rule('Sofia Sans Semi Condensed', ['100 900', LATIN, 'sofia.woff2']),
    rule('Sofia Sans Semi Condensed', ['100 900', REST, 'sofia-ext.woff2']),
  ];
  class FakeRule {
    static [Symbol.hasInstance] = (one: unknown) =>
      rules.includes(one as (typeof rules)[number]);
  }
  vi.stubGlobal('CSSFontFaceRule', FakeRule);
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([
    { cssRules: [{}, ...rules] },
  ] as unknown as StyleSheetList);
  vi.stubGlobal(
    'FontFace',
    class {
      constructor(
        readonly family: string,
        readonly source: string,
        readonly more: object
      ) {}
      load() {
        const file = /media\/([^"]+)"/.exec(this.source)![1];
        expect(this.source).toContain(`url("http://hub.test/media/${file}")`);
        expect(this.more).toMatchObject({ sizeAdjust: '92.7%' });
        asked.push(file);
        return new Promise<void>((resolve, reject) => {
          const answer = answers[file] ?? 'comes';
          if (answer === 'comes') resolve();
          else if (answer === 'fails') reject(new Error('NetworkError'));
          else hanging.push(resolve);
        });
      }
    }
  );
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      add: ({ source }: { source: string }) =>
        added.push(/media\/([^"]+)"/.exec(source)![1]),
    },
  });
});
afterEach(() => {
  Reflect.deleteProperty(document, 'fonts');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const fonts = () => TestBed.inject(Fonts);

it('has a font only with both weights, and with the letters of Polish', async () => {
  expect(await fonts().load('inter')).toBe(true);
  expect(asked).toEqual(['a.woff2', 'b.woff2', 'c.woff2', 'd.woff2']);
  expect(added.sort()).toEqual(asked);
});

it.each(['a.woff2', 'b.woff2', 'c.woff2', 'd.woff2'])(
  'does not have it without %s, and asks for that one again',
  async (file) => {
    answers[file] = 'fails';
    expect(await fonts().load('inter')).toBe(false);
    asked = [];
    answers = {};
    expect(await fonts().load('inter')).toBe(true);
    // What is there is not asked for again.
    expect(asked).toEqual([file]);
    expect(added).toHaveLength(4);
  }
);

it('waits for a file that does not come, and asks once', async () => {
  answers['d.woff2'] = 'hangs';
  const done: boolean[] = [];
  void fonts()
    .load('inter')
    .then((isThere) => done.push(isThere));
  void fonts()
    .load('inter')
    .then((isThere) => done.push(isThere));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(done).toEqual([]);
  expect(asked).toHaveLength(4);
  for (const send of hanging) send();
  await vi.waitFor(() => expect(done).toEqual([true, true]));
});

it('has the font of the system without any file', async () => {
  expect(FONTS.system.files).toEqual([]);
  expect(await fonts().load('system')).toBe(true);
  expect(asked).toEqual([]);
});

it('does not have a font that the styles of the page do not name', async () => {
  expect(await fonts().load('iosevka')).toBe(false);
});

it('passes over a style sheet that it may not read', async () => {
  const foreign = {
    get cssRules(): never {
      throw new DOMException('Cannot access rules', 'SecurityError');
    },
  };
  const [ours] = document.styleSheets;
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([
    foreign,
    ours,
  ] as unknown as StyleSheetList);
  expect(await fonts().load('inter')).toBe(true);
});

it('needs one file for the name of a font', async () => {
  const loaded = fonts();
  answers['sofia.woff2'] = 'fails';
  await loaded.loadNames();
  expect(asked.sort()).toEqual(['c.woff2', 'sofia.woff2']);
  expect([...loaded.named()].sort()).toEqual(['inter', 'system']);
  answers = {};
  await loaded.loadNames();
  expect([...loaded.named()].sort()).toEqual(['inter', 'sofia', 'system']);
});
