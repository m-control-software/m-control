// `pnpm look`: the specimen page (scripts/look/specimen.mjs) and the real tiles of the built
// page (scripts/look/kitchen-sink.mjs) in the installed Chrome, in every font. It fails when
//   - a text of m-control is cut off, leaves its area or lies over another text,
//   - a text is smaller than the smallest size, or a control than a finger,
//   - two colours meet that packages/tokens/src/contrast.ts does not check,
//   - a screen looks different in the file that --page writes,
//   - something still moves with reduced motion.
// Only a browser can say this, and only Windows has Segoe UI, so `pnpm verify` runs it
// on both systems in CI. The font "System" is checked on Windows only. It downloads no
// browser.
//
//   pnpm look                      the checks
//   pnpm look --page=<file.html>   write the specimen as one file to look at
//   node scripts/look.mjs --probe  exit code 1 when no Chrome is installed
//
// LOOK_CHROME is the path of another Chrome or Chromium to use.
//
// Exit codes: 0 fine, 1 a problem, 2 the check could not run or saw nothing.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LIMIT, launchChrome } from './chrome.mjs';

const file = (path) => fileURLToPath(new URL(path, import.meta.url));

function cannotRun(message) {
  console.error(`look: ${message}`);
  process.exit(2);
}

function within(promise, what) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${what} took more than ${LIMIT / 1000} s.`)),
      LIMIT
    );
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

const target = /^--page=(.+)$/.exec(process.argv[2] ?? '')?.[1];
const isProbe = process.argv[2] === '--probe';
if (process.argv.length > (target || isProbe ? 3 : 2)) {
  cannotRun(
    `unknown argument '${process.argv.at(-1)}'. Use --page=<file.html>.`
  );
}

// First, because the probe has to work before anything is built.
let browser;
if (!target) {
  try {
    browser = await launchChrome();
  } catch (error) {
    const missing = /is not found|doesn't exist at/.test(error.message);
    if (isProbe) {
      // Only a missing Chrome may skip this check. One that does not start has to
      // fail in the step itself, with what it says.
      if (missing) console.error(error.message);
      process.exit(missing ? 1 : 0);
    }
    cannotRun(
      missing
        ? `there is no Google Chrome. ${error.message}`
        : `Chrome is installed, but it did not start. ${error.message}`
    );
  }
}
if (isProbe) {
  await browser.close();
  process.exit(0);
}
// Anything that throws from here on: the check could not run.
process.on('uncaughtException', (error) => cannotRun(error.stack));

const tokens = await import('@m-control/tokens');
const { SCREENS } = await import('./look/specimen.mjs');
const { computedLooks, findPairs, findProblems, shortenNames } =
  await import('./look/measure.mjs');
const { specimenPage } = await import('./look/page.mjs');
const { lookAtKitchenSink, whyNotBuilt } =
  await import('./look/kitchen-sink.mjs');
const { FONTS, GRAPHIC_PAIRS, POINTER, TEXT_MIN, TEXT_PAIRS, THEMES, TOUCH } =
  tokens;

const CSS =
  tokens.tokensCss('fonts') + readFileSync(file('look/specimen.css'), 'utf-8');

if (target) {
  writeFileSync(target, specimenPage());
  console.log(`look: open ${target} in a browser.`);
  process.exit(0);
}
const reason = whyNotBuilt();
if (reason) cannotRun(reason);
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

/** `evaluate` of Playwright has no time limit of its own. */
const ask = (tab, run, argument) =>
  within(tab.evaluate(run, argument), 'A step in the page');

/** The real problems, once it is sure that the planted ones were found. */
function withoutPlanted(found, expected) {
  const planted = found.filter((p) => p.screen === 'mistakes');
  const missed = expected.filter((k) => !planted.some((p) => p.kind === k));
  if (missed.length > 0)
    cannotRun(`it does not find a planted mistake: ${missed.join(', ')}.`);
  return found.filter((p) => p.screen !== 'mistakes');
}

const ORIGIN = 'http://look.invalid';

/** A page with every screen. Nothing leaves this process, and no port is opened. */
async function open(browser, options = {}, body) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    ...options,
  });
  await context.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: body ?? page(MISTAKES + SCREENS.map(stageOf).join('')),
      });
    }
    const font = file(`../packages/tokens${pathname}`);
    return existsSync(font)
      ? route.fulfill({ contentType: 'font/woff2', body: readFileSync(font) })
      : route.abort();
  });
  const tab = await context.newPage();
  await tab.goto(`${ORIGIN}/`);
  const failed = await ask(tab, async () => {
    const all = await Promise.allSettled(
      [...document.fonts].map((f) => f.load())
    );
    return all.filter((r) => r.status === 'rejected').length;
  });
  if (failed > 0) cannotRun(`${failed} font files could not be loaded.`);
  return tab;
}

const show = (tab, { layout, width, height }, { id, family, only }) =>
  ask(
    tab,
    ([of, w, h, f, family]) => {
      const root = document.documentElement;
      root.dataset.font = f;
      root.style.setProperty('--font', family);
      for (const s of document.querySelectorAll('.stage')) {
        const shown = s.dataset.of === of || s.id === 'mistakes';
        s.style.display = shown ? '' : 'none';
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
    await ask(tab, () => new Promise(requestAnimationFrame));
    ({ fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId }));
  }
  await cdp.detach();
  return fonts.map((f) => f.familyName).join(', ');
}

const started = Date.now();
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
    const found = await ask(tab, findProblems, {
      touch: round.layout === 'strip' ? TOUCH.min : POINTER.mouse,
      onTile: round.layout === 'strip' ? TOUCH.min : POINTER['mouse-tile'],
      decide: TOUCH.decide,
      textMin: TEXT_MIN,
      minTouchPx: 0,
    });
    words += found.words;
    for (const p of withoutPlanted(found.problems, EXPECTED)) {
      const place = `${round.layout} ${round.name}, ${p.screen}`;
      add(p.kind, `“${p.what}”`, p.by, name, place, p.size);
    }
  }
  await show(tab, ROUNDS[0], font);
  used[name] = await fontInUse(tab);
  if (!used[name].includes(family))
    cannotRun(`${name} is shown in ${used[name]}, not in ${family}.`);
}

// The page for a person has rules of its own, which must not reach into a screen.
const pageTab = await open(browser, {}, specimenPage());
await ask(pageTab, () => {
  document.documentElement.dataset.mode = 'dark';
});
// An icon that turns has another box every time.
const still = await Promise.all(
  [tab, pageTab].map((t) =>
    t.addStyleTag({ content: `* { animation: none !important; } ${FULL_SIZE}` })
  )
);
for (const round of ROUNDS.filter((r) => /^(?:100|1920|3440)/.test(r.name))) {
  const [here, there] = await Promise.all(
    [tab, pageTab].map(async (t) => {
      await show(t, round, { id: 'barlow' });
      await ask(t, shortenNames);
      return ask(t, computedLooks);
    })
  );
  for (const [screen, looks] of Object.entries(here)) {
    const i = looks.findIndex((l, n) => l !== there[screen]?.[n]);
    if (i >= 0)
      add(
        'different in the file of --page',
        screen,
        `${looks[i]}, there ${there[screen]?.[i]}`,
        '',
        ''
      );
  }
}
await ask(still[0], (style) => style.remove());
await pageTab.close();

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
const pairs = await ask(tab, findPairs, colours);
const listed = (list) => list.map((p) => `${p.front} on ${p.back}`);
const allowed = {
  text: listed(TEXT_PAIRS),
  icon: listed([...TEXT_PAIRS, ...GRAPHIC_PAIRS]),
};
const isAllowed = (key) => {
  const [kind, pair] = key.split(': ');
  return allowed[kind].includes(pair);
};
const unknown = Object.entries(pairs).filter(([key]) => !isAllowed(key));
if (!unknown.some(([, where]) => where.startsWith('mistakes')))
  cannotRun('it does not find a planted pair of colours.');
for (const [key, where] of unknown) {
  if (!where.startsWith('mistakes'))
    add('colours without a limit', key, 'add it to contrast.ts', '', where);
}

// Reduced motion, asked for by the system and by the setting.
const moving = () =>
  ask(tab, async () => {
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
await ask(tab, () => {
  document.documentElement.dataset.motion = 'reduced';
});
if ((await moving()) > 0)
  add('still moves', 'with reduced motion', 'asked by data-motion', '', '');

// With a touch screen, controls on the other layouts are for fingers too.
const touchTab = await open(browser, { hasTouch: true });
if (!(await ask(touchTab, () => matchMedia('(any-pointer: coarse)').matches)))
  cannotRun('Chrome does not act as if it had a touch screen.');
for (const round of ROUNDS.filter((r) => r.layout !== 'strip')) {
  await show(touchTab, round, { id: 'barlow' });
  const found = await ask(touchTab, findProblems, {
    touch: 0,
    onTile: 0,
    decide: 0,
    textMin: 0,
    minTouchPx: POINTER.touchMinPx,
  });
  for (const p of withoutPlanted(found.problems, ['too small to touch']))
    add(p.kind, `“${p.what}”`, p.by, 'With a touch screen', p.screen);
}

// ----- The real components -----
const real = await lookAtKitchenSink({
  browser,
  fonts: checked,
  rounds: ROUNDS,
  mistakes: MISTAKES,
  roles: colours,
  isAllowed,
  ask,
  report: add,
  cannotRun,
});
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
  `look: ${SCREENS.length} screens and ${real.tiles} tiles of the built page, ${words + real.words} texts in ${fontList}: nothing is cut off, too small or without a limit for its contrast. ${seconds} s.`
);
