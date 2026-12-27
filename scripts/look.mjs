// `pnpm look`: the specimen page (scripts/look/specimen.mjs) in the installed Chrome,
// in every font. It fails when
//   - a text of m-control is cut off, leaves its area or covers another one,
//   - a text is smaller than the smallest size, or a control than a finger,
//   - two colours meet that packages/tokens/src/contrast.ts does not check,
//   - something still moves with reduced motion.
// Only a browser can say this, and only Windows has Segoe UI, so `pnpm verify` runs it
// on both systems in CI. The font "System" is checked on Windows only. It downloads no
// browser.
//
//   pnpm look                      the checks
//   pnpm look --page=<file.html>   write the specimen as one file to look at
//   node scripts/look.mjs --probe  exit code 0 when there is a Chrome to use
//
// Exit codes: 0 fine, 1 a problem, 2 the check could not run or saw nothing.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const launch = () => chromium.launch({ channel: 'chrome' });

if (process.argv[2] === '--probe') {
  try {
    await (await launch()).close();
    process.exit(0);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

// Only now: the probe has to work before anything is built.
const tokens = await import('@m-control/tokens');
const { SCREENS } = await import('./look/specimen.mjs');
const { findPairs, findProblems } = await import('./look/measure.mjs');
const { FONTS, GRAPHIC_PAIRS, TEXT_MIN, TEXT_PAIRS, THEMES, TOUCH } = tokens;

const CSS =
  tokens.tokensCss('fonts') + readFileSync(file('look/specimen.css'), 'utf-8');

const target = /^--page=(.+)$/.exec(process.argv[2] ?? '')?.[1];
if (target) {
  const { specimenPage } = await import('./look/page.mjs');
  writeFileSync(target, specimenPage());
  console.log(`look: open ${target} in a browser.`);
  process.exit(0);
}
if (process.argv.length > 2) {
  cannotRun(`unknown argument '${process.argv[2]}'. Use --page=<file.html>.`);
}

/** The sizes of the screens. The strip has the three scales of Windows. */
const SIZES = {
  strip: { '100 %': [2560, 720], '125 %': [2048, 576], '150 %': [1707, 480] },
  desktop: { '1920 × 1080': [1920, 1080] },
  ultrawide: { '3440 × 1440': [3440, 1440] },
};
const ROUNDS = Object.entries(SIZES).flatMap(([layout, sizes]) =>
  Object.entries(sizes).map(([name, [width, height]]) => ({
    layout,
    name,
    width,
    height,
  }))
);

/** One of each mistake. A check that does not find them would pass on anything. */
const MISTAKES = `<div class="stage" id="mistakes" data-of="strip"><div data-layout="strip">
  <p class="t" style="width: 3%; overflow: hidden">This text is cut off</p>
  <p class="t" style="position: absolute; top: 20%">This one is covered</p>
  <p class="t" style="position: absolute; top: 20%">by this one</p>
  <p class="t" style="position: absolute; top: 40%; scale: 1; font-size: 0.5em">Tiny</p>
  <button style="position: absolute; top: 60%; width: 1%; height: 1%"></button>
  <p class="t" style="position: absolute; top: 80%; color: var(--c-hatch)">Faint</p>
</div></div>`;
const EXPECTED = ['cut off', 'covered', 'too small', 'too small to touch'];

const stageOf = ({ id, layout, html }) =>
  `<div class="stage" id="${id}" data-of="${layout}">${html}</div>`;
/** A pressed control is a little smaller, and its text too. That is no fault. */
const FULL_SIZE = '.is-press { transform: none; }';
const page = (body) =>
  `<!doctype html><html lang="en" data-mode="dark"><head><meta charset="utf-8"><title>m-control specimen</title><style>${CSS}${FULL_SIZE}</style></head><body>${body}</body></html>`;

function cannotRun(message) {
  console.error(`look: ${message}`);
  process.exit(2);
}

const problems = new Map();
/** One entry per problem, with the worst place in each font. */
function add(kind, what, by, font, place, size = 0) {
  const key = `${kind}: ${what}`;
  const fonts = problems.get(key) ?? new Map();
  problems.set(key, fonts);
  const known = fonts.get(font) ?? { count: 0, size: -1 };
  fonts.set(font, {
    ...(size > known.size ? { size, by, place } : known),
    count: known.count + 1,
  });
}

const ORIGIN = 'http://look.invalid';

/** A page with every screen. Nothing leaves this process, and no port is opened. */
async function open(browser, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    ...options,
  });
  await context.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: page(MISTAKES + SCREENS.map(stageOf).join('')),
      });
    }
    const font = file(`../packages/tokens${pathname}`);
    return existsSync(font)
      ? route.fulfill({ contentType: 'font/woff2', body: readFileSync(font) })
      : route.abort();
  });
  const tab = await context.newPage();
  await tab.goto(`${ORIGIN}/`);
  const failed = await tab.evaluate(async () => {
    const all = await Promise.allSettled(
      [...document.fonts].map((f) => f.load())
    );
    return all.filter((r) => r.status === 'rejected').length;
  });
  if (failed > 0) cannotRun(`${failed} font files could not be loaded.`);
  return tab;
}

const show = (tab, { layout, width, height }, { id, family, only }) =>
  tab.evaluate(
    ([of, w, h, f, family]) => {
      const root = document.documentElement;
      root.dataset.font = f;
      root.style.setProperty('--font', family);
      for (const s of document.querySelectorAll('.stage')) {
        s.style.display = s.dataset.of === of ? '' : 'none';
        s.style.width = `${w}px`;
        s.style.height = `${h}px`;
      }
    },
    [layout, width, height, id, only ? `"${family}"` : '']
  );

/** The font that the browser really used. `System` is another one on each system. */
async function fontInUse(tab) {
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: '#waiting .tile .st .t',
  });
  // Empty until the text has been painted.
  let fonts = [];
  for (let i = 0; i < 50 && fonts.length === 0; i++) {
    await tab.evaluate(() => new Promise(requestAnimationFrame));
    ({ fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId }));
  }
  await cdp.detach();
  return fonts.map((f) => f.familyName).join(', ');
}

const started = Date.now();
let browser;
try {
  browser = await launch();
} catch (error) {
  cannotRun(`Chrome did not start. ${error.message}`);
}

let words = 0;
const used = {};
const tab = await open(browser);

/** The fonts to check: which one, its name here, and the one that has to appear. */
const checked = Object.entries(FONTS)
  .filter(([, { files }]) => files.length > 0)
  .map(([id, { name, family }]) => ({
    id,
    name,
    family: family.replaceAll('"', ''),
  }));
// The width factor of `System` is made for Segoe UI, which only Windows has: Windows 11
// in a variable version, Windows 10 in the old one, whose letters have other widths.
const isWindows = process.platform === 'win32';
if (isWindows) {
  const id = 'system';
  checked.push(
    { id, name: 'System', family: 'Segoe UI' },
    { id, name: 'System of Windows 10', family: 'Segoe UI', only: true }
  );
}
for (const font of checked) {
  const { name, family } = font;
  for (const round of ROUNDS) {
    await show(tab, round, font);
    const found = await tab.evaluate(findProblems, {
      touch: round.layout === 'strip' ? TOUCH.min : TOUCH.mouse,
      decide: TOUCH.decide,
      textMin: TEXT_MIN,
      minTouchPx: 0,
    });
    words += found.words;
    const planted = found.problems.filter((p) => p.screen === 'mistakes');
    if (round.layout === 'strip') {
      const missed = EXPECTED.filter((k) => !planted.some((p) => p.kind === k));
      if (missed.length > 0)
        cannotRun(`it does not find a planted mistake: ${missed.join(', ')}.`);
    }
    for (const p of found.problems) {
      if (p.screen === 'mistakes') continue;
      const place = `${round.layout} ${round.name}, ${p.screen}`;
      add(p.kind, `“${p.what}”`, p.by, name, place, p.size);
    }
  }
  await show(tab, ROUNDS[0], font);
  used[name] = await fontInUse(tab);
  if (!used[name].includes(family))
    cannotRun(`${name} is shown in ${used[name]}, not in ${family}.`);
}

// Which colours meet: each role gets a colour that no other one has.
const roles = Object.keys(THEMES.panel.dark);
const colours = Object.fromEntries(
  roles.map((role, i) => [`rgb(${i + 1}, 100, 200)`, role])
);
await tab.addStyleTag({
  content: `:root { ${Object.entries(colours)
    .map(([colour, role]) => `--c-${role}: ${colour} !important;`)
    .join(' ')} }`,
});
const pairs = await tab.evaluate(findPairs, colours);
const listed = (list) => list.map((p) => `${p.front} on ${p.back}`);
const allowed = {
  text: listed(TEXT_PAIRS),
  icon: listed([...TEXT_PAIRS, ...GRAPHIC_PAIRS]),
};
const unknown = Object.entries(pairs).filter(([key]) => {
  const [kind, pair] = key.split(': ');
  return !allowed[kind].includes(pair);
});
if (!unknown.some(([, where]) => where.startsWith('mistakes')))
  cannotRun('it does not find a planted pair of colours.');
for (const [key, where] of unknown) {
  if (!where.startsWith('mistakes'))
    add('colours without a limit', key, 'add it to contrast.ts', '', where);
}

// Reduced motion, asked for by the system and by the setting.
const moving = () =>
  tab.evaluate(async () => {
    await new Promise((done) => setTimeout(done, 50));
    return document.getAnimations().filter((a) => a.playState === 'running')
      .length;
  });
await tab.emulateMedia({ reducedMotion: 'no-preference' });
if ((await moving()) === 0) cannotRun('nothing on the page moves.');
await tab.emulateMedia({ reducedMotion: 'reduce' });
if ((await moving()) > 0)
  add('still moves', 'with reduced motion', 'asked by the system', '', '');
await tab.emulateMedia({ reducedMotion: 'no-preference' });
await tab.evaluate(() => {
  document.documentElement.dataset.motion = 'reduced';
});
if ((await moving()) > 0)
  add('still moves', 'with reduced motion', 'asked by data-motion', '', '');

// With a touch screen, controls on the other layouts are for fingers too.
const touchTab = await open(browser, { hasTouch: true });
if (
  !(await touchTab.evaluate(() => matchMedia('(any-pointer: coarse)').matches))
)
  cannotRun('Chrome does not act as if it had a touch screen.');
for (const round of ROUNDS.filter((r) => r.layout !== 'strip')) {
  await show(touchTab, round, { id: 'barlow' });
  const found = await touchTab.evaluate(findProblems, {
    touch: 0,
    decide: 0,
    textMin: 0,
    minTouchPx: TOUCH.touchMinPx,
  });
  for (const p of found.problems)
    add(p.kind, `“${p.what}”`, p.by, 'With a touch screen', p.screen);
}
await browser.close();

const seconds = ((Date.now() - started) / 1000).toFixed(1);
const fontList = Object.entries(used)
  .map(([name, real]) =>
    name.startsWith('System') ? `${name} (${real})` : name
  )
  .concat(isWindows ? [] : 'not System, which only Windows can check')
  .join(', ');
if (problems.size > 0) {
  for (const [key, fonts] of problems) {
    console.error(`✗ ${key}`);
    for (const [font, { by, place, count }] of fonts) {
      const more = count > 1 ? `, and ${count - 1} more` : '';
      console.error(
        `    ${[font, by, place].filter(Boolean).join(', ')}${more}`
      );
    }
  }
  console.error(
    `\nlook: ${problems.size} ${problems.size === 1 ? 'problem' : 'problems'}. Make the text shorter, or the font narrower (\`width\` in packages/tokens/src/fonts.ts). See packages/tokens/AGENTS.md.`
  );
  process.exit(1);
}
console.log(
  `look: ${SCREENS.length} screens, ${words} texts in ${fontList}: nothing is cut off, too small or without a limit for its contrast. ${seconds} s.`
);
