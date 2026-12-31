// The second part of `pnpm look`: the real tiles, the top of the lane and the whole pages, in the built page at
// #/kitchen-sink (apps/dashboard/src/kitchen-sink). No hub runs and no port is opened: this answers every
// request from the files of the build, and refuses the ones to the hub.
//
// The sessions there are made up, with every status, every text of a tile beside the longest time that can
// stand next to it, on the board of the Xeneon and on the smallest tiles.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUSES, TEXT_MIN, UNIT } from '@m-control/tokens';
import { findPairs, findProblems } from './measure.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const builtIn = (repo) => join(repo, 'apps', 'dashboard', 'dist', 'browser');
const built = builtIn(root);
const SOURCES = ['apps/dashboard/src', 'packages/tokens/src'];
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

/** What it has to find of the mistakes that look.mjs plants, or this would pass on anything. */
const EXPECTED = ['cut off', 'covered', 'too small'];

/** Why the built page cannot be looked at, or nothing. */
export function whyNotBuilt(repo = root) {
  const page = join(builtIn(repo), 'index.html');
  if (!existsSync(page))
    return "there is no built page. Run 'pnpm build' first.";
  const builtAt = statSync(page).mtimeMs;
  const newer = SOURCES.flatMap((folder) =>
    readdirSync(join(repo, folder), { recursive: true }).map((name) =>
      join(folder, name)
    )
  ).find((name) => {
    const file = statSync(join(repo, name));
    return file.isFile() && file.mtimeMs > builtAt;
  });
  return (
    newer &&
    `the built page is older than ${newer}. Run 'pnpm build' first, or this looks at the page of before.`
  );
}

/** The names of all components of the page, but for those of the kitchen sink itself. */
function componentsOf(repo) {
  const sources = join(repo, 'apps', 'dashboard', 'src');
  return readdirSync(sources, { recursive: true })
    .filter((name) => name.endsWith('.ts') && !name.startsWith('kitchen-sink'))
    .flatMap((name) => {
      const text = readFileSync(join(sources, name), 'utf-8');
      return [...text.matchAll(/^ {2}selector: '(mc-[\w-]+)',$/gm)];
    })
    .map(([, name]) => name);
}

const ORIGIN = 'http://look.invalid';

async function open(browser) {
  const context = await browser.newContext({ colorScheme: 'dark' });
  await context.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    const file = resolve(
      built,
      `.${pathname === '/' ? '/index.html' : pathname}`
    );
    return existsSync(file)
      ? route.fulfill({
          contentType: TYPES[extname(file)] ?? 'application/octet-stream',
          body: readFileSync(file),
        })
      : route.abort();
  });
  const tab = await context.newPage();
  await tab.goto(`${ORIGIN}/#/kitchen-sink`);
  await tab.locator('mc-kitchen-sink mc-tile').first().waitFor();
  return tab;
}

/** Runs in the page: loads every font, and gives how many did not come. */
const loadFonts = async () => {
  const all = await Promise.allSettled(
    [...document.fonts].map((f) => f.load())
  );
  return all.filter((one) => one.status === 'rejected').length;
};

/** Runs in the page: one layout on a screen of this size, in this font. The board fits its texts then. */
async function show([layout, width, height, unit, font, family]) {
  const { documentElement } = document;
  documentElement.dataset.font = font;
  documentElement.style.setProperty('--font', family);
  // What a unit is on such a screen, by the tokens.
  const screen = document.createElement('div');
  screen.style.cssText = `position: absolute; container-type: size; width: ${width}px; height: ${height}px`;
  screen.innerHTML = `<div style="width: calc(${unit})"></div>`;
  document.body.append(screen);
  const px = screen.firstElementChild.getBoundingClientRect().width;
  screen.remove();
  for (const stage of document.querySelectorAll('.stage')) {
    const isShown = stage.dataset.of === layout;
    stage.style.display = isShown ? '' : 'none';
    stage.firstElementChild.style.setProperty('--u', `${px}px`);
  }
  await document.fonts.ready;
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  await new Promise((done) => setTimeout(done));
}

/**
 * @param fonts the fonts to check, as look.mjs has them
 * @param rounds the screens
 * @param mistakes the stage with planted ones
 * @param report gets each problem: its kind, its text, how much, the font and the place
 * @returns how many texts it has seen
 */
export async function lookAtKitchenSink({
  browser,
  fonts,
  rounds,
  mistakes,
  roles,
  isAllowed,
  ask,
  report,
  cannotRun,
}) {
  const tab = await open(browser);
  if ((await ask(tab, loadFonts)) > 0)
    cannotRun('a font file of the built page could not be loaded.');

  const seen = await ask(tab, () =>
    [...document.querySelectorAll('.stage mc-tile')].map(
      ({ dataset }) => `${dataset.density} ${dataset.status}`
    )
  );
  const missing = ['large', 'compact']
    .flatMap((density) =>
      Object.keys(STATUSES).map((status) => `${density} ${status}`)
    )
    .filter((one) => !seen.includes(one));
  if (missing.length > 0)
    cannotRun(`#/kitchen-sink has no such tile: ${missing.join(', ')}.`);
  const absent = await ask(
    tab,
    (names) => names.filter((one) => !document.querySelector(`.stage ${one}`)),
    componentsOf(root)
  );
  if (absent.length > 0)
    cannotRun(
      `#/kitchen-sink does not show ${absent.join(', ')}. Put it on a stage in apps/dashboard/src/kitchen-sink.`
    );

  await ask(
    tab,
    (html) => {
      const sink = document.querySelector('mc-kitchen-sink .stages');
      sink.insertAdjacentHTML('beforeend', html);
      // The specimen has rules for this, and the page has none.
      const stage = document.getElementById('mistakes');
      stage.style.cssText = 'width: 1000px; height: 300px';
      stage.firstElementChild.style.cssText =
        'position: relative; height: 100%; white-space: nowrap';
    },
    mistakes
  );

  let words = 0;
  for (const { id, name, family, only } of fonts)
    for (const round of rounds) {
      const { layout, width, height } = round;
      await ask(tab, show, [
        layout,
        width,
        height,
        UNIT[layout],
        id,
        only ? `"${family}"` : '',
      ]);
      const found = await ask(tab, findProblems, {
        touch: 0,
        onTile: 0,
        decide: 0,
        textMin: TEXT_MIN,
        minTouchPx: 0,
      });
      words += found.words;
      const planted = found.problems.filter((p) => p.screen === 'mistakes');
      const missed = EXPECTED.filter(
        (kind) => !planted.some((p) => p.kind === kind)
      );
      if (layout === 'strip' && missed.length > 0)
        cannotRun(
          `it does not find a mistake planted into the built page: ${missed.join(', ')}.`
        );
      for (const p of found.problems)
        if (p.screen !== 'mistakes')
          report(
            p.kind,
            `“${p.what}”`,
            p.by,
            name,
            `built page, ${layout} ${round.name}, ${p.screen}`,
            p.size
          );
    }

  // Which colours meet, as look.mjs finds it for the specimen. A rule that is added as a style element
  // would do here: the policy of the hub is not in this page.
  await tab.addStyleTag({
    content: `:root { ${Object.entries(roles)
      .map(([colour, role]) => `--c-${role}: ${colour} !important;`)
      .join(' ')} } .stage { display: block !important; }`,
  });
  const pairs = Object.entries(await ask(tab, findPairs, roles)).filter(
    ([pair]) => !isAllowed(pair)
  );
  if (!pairs.some(([, where]) => where.startsWith('mistakes')))
    cannotRun(
      'it does not find a pair of colours planted into the built page.'
    );
  for (const [pair, where] of pairs)
    if (!where.startsWith('mistakes'))
      report(
        'colours without a limit',
        pair,
        'add it to contrast.ts',
        '',
        where
      );
  await tab.context().close();
  return { words, tiles: seen.length };
}
