// The shell of the page, for smoke-page.mjs: what only a real browser with the built page can show.
//
//   1. In every window of WINDOWS the right layout, and nothing cut, covered, too small or past the edge. The ring
//      of the keyboard focus is whole on every control (smoke-page-ring.mjs).
//   2. A brightness that is not the one of the system: from the first frame on, in every window of
//      the browser, and in the colour for the bar of an installed app.
//   3. The places after `#`, and codes that come into an open page.
//   4. Nothing keeps Chrome from installing the page.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMIT } from './chrome.mjs';
import { findProblems } from './look/measure.mjs';
import { checkRings, checkTheCheck } from './smoke-page-ring.mjs';

/** `roomy`: everything has its place there, and no part of the page scrolls. */
export const WINDOWS = [
  [2560, 720, 'strip', 'roomy'],
  [1707, 480, 'strip', 'roomy'],
  [844, 300, 'strip', 'roomy'],
  [640, 240, 'strip'],
  [1920, 1080, 'desktop', 'roomy'],
  [1536, 864, 'desktop', 'roomy'],
  [960, 1040, 'desktop', 'roomy'],
  [640, 480, 'desktop', 'roomy'],
  [640, 700, 'desktop', 'roomy'],
  [3440, 1440, 'ultrawide', 'roomy'],
  [960, 480, 'ultrawide', 'roomy'],
];
const PLACES = {
  '': 'mc-board',
  nowhere: 'mc-no-such-place',
};
const WORDS = {
  'not signed in': 'signed in before',
  'signed in': 'This browser is signed in.',
};
/** The smallest text, in pixels, in every window. */
const TEXT_MIN_PX = 14;

/**
 * Runs in the page: what reaches past the inside of the shell. The shell cuts it off, so the page never scrolls
 * for it. A part that cuts off or scrolls its own has a place for that, and only its edges count.
 */
export function reachesPast() {
  const shell = document.querySelector('mc-shell');
  const { left, right, top, bottom } = shell.getBoundingClientRect();
  const space = parseFloat(getComputedStyle(shell).paddingTop);
  const faults = [];
  const lookInto = (part) => {
    for (const el of part.children) {
      const box = el.getBoundingClientRect();
      // One with `display: contents` has no box, and its children have.
      const isThere = box.width > 0 || box.height > 0;
      const past = Math.max(
        left + space - box.left,
        box.right - (right - space),
        top + space - box.top,
        box.bottom - (bottom - space)
      );
      if (isThere && past > 0.5)
        faults.push(
          `${[el.localName, ...el.classList].join('.')} reaches ${past.toFixed(1)} px past the shell`
        );
      else if (getComputedStyle(el).overflow === 'visible') lookInto(el);
    }
  };
  lookInto(shell);
  return faults;
}

/** Runs in the page. A text that is too small, a control that is, and what scrolls. */
function measure(textMin) {
  const root = document.documentElement;
  const shell = document.querySelector('mc-shell');
  const faults = [];
  const probe = document.createElement('div');
  probe.style.height = 'var(--touch)';
  shell.append(probe);
  const touch = parseFloat(getComputedStyle(probe).height);
  probe.remove();
  const scrolls = [...shell.querySelectorAll('*')].filter(
    (el) =>
      /auto|scroll/.test(getComputedStyle(el).overflowY) &&
      (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)
  );
  for (const el of shell.querySelectorAll('a, button')) {
    // Below an opened view, where nobody gets to it.
    if (el.closest('[inert]')) continue;
    // In a lane that an open session covers, which says itself what was there.
    if (el.closest('.is-filled .lane')) continue;
    // Its left and its right end are what somebody hits there.
    const { left, right, top, height } = el.getBoundingClientRect();
    const isHit = (x) =>
      el.contains(document.elementFromPoint(x, top + height / 2));
    if (
      !scrolls.some((one) => one.contains(el)) &&
      !(isHit(left + 2) && isHit(right - 2))
    )
      faults.push(`${el.ariaLabel ?? el.innerText}: covered, or outside`);
    const { offsetWidth, offsetHeight } = el;
    if (Math.min(offsetWidth, offsetHeight) < touch - 0.5)
      faults.push(
        `${el.innerText}: ${offsetWidth} × ${offsetHeight}, and a finger needs ${touch}`
      );
  }
  const walker = document.createTreeWalker(shell, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement } = walker.currentNode;
    const size = parseFloat(getComputedStyle(parentElement).fontSize);
    if (data.trim() && size < textMin - 0.01)
      faults.push(`“${data.trim()}” is ${size} px`);
  }
  return {
    faults,
    pageScrolls:
      root.scrollHeight > root.clientHeight ||
      root.scrollWidth > root.clientWidth,
    scrolls: scrolls.map((el) => el.className),
  };
}

export const groundOf = (tab) =>
  tab.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor
  );
const barOf = (tab) =>
  tab.evaluate(() => document.querySelector('meta[name=theme-color]').content);

/**
 * As a browser that was signed in once, to another hub: the page has the most to say then. A
 * page of a file has a storage of its own.
 */
export function keepOldCredential() {
  if (location.protocol === 'http:')
    localStorage['m-control.credential'] ??= JSON.stringify({
      credential: 'x',
      device: 'x',
      since: '2026-12-01T10:00:00Z',
    });
}

/**
 * Gives the window this size, and waits until the page has been told. Chrome can draw a frame that has the
 * new size already, and send the event with the next one, so neither a frame nor `innerWidth` says that.
 */
export async function resizeWindow(tab, width, height) {
  const resize = async () => {
    await tab.evaluate((size) => {
      const isIt = () => `${innerWidth}×${innerHeight}` === size;
      window.isTold = new Promise((done) => {
        if (isIt()) return done();
        // Behind those of the page, so the page has done what it does.
        addEventListener('resize', function told() {
          if (!isIt()) return;
          removeEventListener('resize', told);
          done();
        });
      });
    }, `${width}×${height}`);
    await tab.setViewportSize({ width, height });
    await tab.evaluate(() => window.isTold);
  };
  // `evaluate` waits without a limit.
  let timer;
  const tooLate = new Promise((_done, fail) => {
    timer = setTimeout(
      () =>
        fail(
          new Error(
            `The window did not get ${width} × ${height}, or the page got no event 'resize' for it, in ${LIMIT / 1000} s.`
          )
        ),
      LIMIT
    );
  });
  await Promise.race([resize(), tooLate]).finally(() => clearTimeout(timer));
}

/**
 * What the page shows now, in this window: the right layout, and nothing cut, covered or too small.
 *
 * @param isOver a view lies over the board, so what is below it does not count
 * @param mayScroll the classes of what may scroll here. Without it: anything, or nothing in a roomy window
 * @param rings false where only colours or letters are others than in a window that was looked at
 */
export async function checkWindow(
  tab,
  [width, height, layout, roomy],
  what,
  { shots, name, isOver = false, mayScroll = roomy ? [] : null, rings = true }
) {
  await resizeWindow(tab, width, height);
  // The layout of a new page: none of these windows is close enough to a border for the layout
  // before it to hold.
  await tab.locator(`html[data-layout=${layout}]`).waitFor();
  await tab.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
  );
  if (shots)
    await tab.screenshot({
      path: join(shots, `${name.replaceAll(' ', '-')}.png`),
    });
  assert.deepEqual(await tab.evaluate(reachesPast), [], what);
  const found = await tab.evaluate(measure, TEXT_MIN_PX);
  assert.deepEqual(found.faults, [], what);
  assert.equal(found.pageScrolls, false, `${what}: the page scrolls`);
  if (mayScroll)
    assert.deepEqual(
      found.scrolls.filter((one) => !mayScroll.includes(one)),
      [],
      `${what}: scrolls`
    );
  await tab.evaluate(() =>
    document.querySelector('mc-shell').classList.add('stage')
  );
  // What is below a view is away only while this looks: the page never draws a frame without it.
  const { problems, words } = await tab.evaluate(
    `(() => {
      const { style } = document.querySelector('.under');
      style.display = ${JSON.stringify(isOver ? 'none' : '')};
      try {
        return (${findProblems})(${JSON.stringify({
          touch: 0,
          onTile: 0,
          decide: 0,
          textMin: 3.5,
          minTouchPx: 0,
        })});
      } finally {
        style.display = '';
      }
    })()`
  );
  assert.ok(words >= 4, what);
  // A text that is scrolled away has a place below what covers it.
  const isScrolled = found.scrolls.length > 0;
  assert.deepEqual(
    problems.filter(({ kind }) => !(isScrolled && kind === 'covered')),
    [],
    what
  );
  if (rings) await checkRings(tab, what);
}

async function checkLayouts({ address, newContext, openTab, openFile, shots }) {
  if (shots) mkdirSync(shots, { recursive: true });
  // Both ways to use it. The languages have 12 hours, and one has digits of its own.
  let isTested = false;
  for (const [colorScheme, hasTouch, states, locale] of [
    ['dark', false, ['not signed in', 'signed in'], 'en-US'],
    ['light', true, ['signed in'], 'ar-EG'],
  ]) {
    const context = await newContext({
      colorScheme,
      hasTouch,
      locale,
      timezoneId: 'UTC',
    });
    await context.addInitScript(keepOldCredential);
    const { tab, reports } = await openTab(context);
    await tab.clock.setFixedTime(new Date('2026-12-30T12:48:00Z'));
    for (const state of states) {
      await tab.goto(state === 'signed in' ? openFile() : address);
      await tab.getByRole('status').getByText(WORDS[state]).waitFor();
      assert.equal(await tab.locator('mc-clock').innerText(), '12:48');
      await tab.evaluate(() => document.fonts.ready);
      if (!isTested) await checkTheCheck(tab);
      isTested = true;
      for (const one of WINDOWS) {
        const [width, height] = one;
        for (const [place, component] of Object.entries(PLACES)) {
          const what = `${width} × ${height}, ${colorScheme}, ${state}, #/${place}`;
          await tab.evaluate((to) => (location.hash = `#/${to}`), place);
          await tab.locator(component).waitFor();
          await checkWindow(tab, one, what, {
            shots,
            name: `${width}x${height}-${colorScheme}-${state}-${component}`,
            // In the other rounds the controls are the same.
            rings: colorScheme === 'dark' && state === 'signed in',
          });
        }
      }
    }
    await tab.goto(address);
    // Dragged: it holds a little beyond a border.
    for (const [height, layout] of [
      [1080, 'desktop'],
      [940, 'desktop'],
      [900, 'ultrawide'],
      [970, 'ultrawide'],
      [1080, 'desktop'],
    ]) {
      await tab.setViewportSize({ width: 1920, height });
      await tab.locator(`html[data-layout=${layout}]`).waitFor();
    }
    // Below the smallest size the window scrolls, and the text is as large as above it.
    await tab.setViewportSize({ width: 500, height: 200 });
    const small = await tab.evaluate(measure, TEXT_MIN_PX);
    assert.equal(small.pageScrolls, true);
    // What is outside can be scrolled to.
    assert.deepEqual(
      small.faults.filter((fault) => !fault.endsWith('outside')),
      []
    );
    assert.deepEqual(reports, [], 'the layouts: the browser reports');
    await tab.context().close();
  }
}

/** In the page, before anything else: what each frame of it looks like. */
export function recordFrames() {
  window.frames_ = [];
  const record = () => {
    const root = document.documentElement;
    if (document.body)
      window.frames_.push(getComputedStyle(root).backgroundColor);
    requestAnimationFrame(record);
  };
  requestAnimationFrame(record);
}

async function checkBrightness({ address, newContext, openTab }) {
  const context = await newContext({ colorScheme: 'light' });
  await context.addInitScript(recordFrames);
  const { tab, reports } = await openTab(context);
  const other = await openTab(context);
  await tab.goto(address);
  await other.tab.goto(address);
  const light = await groundOf(tab);
  const logoOf = (one) =>
    one.evaluate(
      () => getComputedStyle(document.querySelector('.logo-ink')).fill
    );
  const darkLogo = await logoOf(tab);

  // Chrome gives a tab behind another one hardly a frame, and every step would wait for some.
  await tab.bringToFront();
  // By touch or mouse to the settings, and by keyboard there.
  await tab.getByRole('link', { name: 'Settings' }).click();
  await tab.getByRole('link', { name: 'Appearance' }).click();
  await tab
    .getByRole('radiogroup', { name: 'Brightness' })
    .getByRole('radio', { name: 'System' })
    .focus();
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await tab.getByRole('radio', { name: 'Dark', checked: true }).waitFor();
  const dark = await groundOf(tab);
  assert.notEqual(dark, light);
  assert.notEqual(await logoOf(tab), darkLogo, 'the logo follows its ground');
  assert.equal(await barOf(tab), dark);
  // The browser tells the other window, or nobody does: it does not look again by itself.
  await other.tab.locator('html[data-mode=dark]').waitFor();
  assert.equal(await groundOf(other.tab), dark);
  assert.equal(await barOf(other.tab), dark);

  await tab.reload();
  await tab.getByRole('radio', { name: 'Dark', checked: true }).waitFor();
  const frames = await tab.evaluate(() => window.frames_);
  assert.ok(frames.length > 0);
  assert.deepEqual([...new Set(frames)], [dark], 'every frame after a reload');

  await tab
    .getByRole('radiogroup', { name: 'Brightness' })
    .getByRole('radio', { name: 'System' })
    .click();
  assert.equal(await groundOf(tab), light);
  await tab.emulateMedia({ colorScheme: 'dark' });
  await tab.waitForFunction(
    (colour) =>
      document.querySelector('meta[name=theme-color]').content === colour,
    dark
  );
  assert.deepEqual(reports, [], 'the brightness: the browser reports');
  assert.deepEqual(other.reports, []);
  await context.close();
}

async function checkPlaces({
  address,
  newContext,
  openTab,
  openFile,
  browsers,
}) {
  const { tab, reports } = await openTab(await newContext());
  const hash = () => tab.evaluate(() => location.hash);
  const goTo = (to) => tab.evaluate((one) => (location.hash = one), to);
  await tab.goto(`${address}/#/nowhere`);
  await tab.getByText('No such place').waitFor();
  await goTo('#/settings');
  await tab.getByRole('heading', { name: 'Alerts' }).waitFor();
  assert.equal(await hash(), '#/settings/alerts');
  await tab.goBack();
  await tab.getByText('No such place').waitFor();
  await tab.getByRole('link', { name: 'Go to the board' }).click();
  await tab.getByText('Not signed in.').waitFor();
  await tab.getByRole('link', { name: 'Settings' }).click();
  await tab.goBack();
  await tab.getByText('Not signed in.').waitFor();
  await tab.getByRole('link', { name: 'Settings' }).click();

  // Two codes, one right after the other: both leave the address, and make one device.
  const before = browsers();
  const newCode = () =>
    /#code=[\w-]+/.exec(readFileSync(fileURLToPath(openFile()), 'utf8'))[0];
  // One after the other: both are in the same file.
  const codes = [newCode(), newCode()];
  assert.notEqual(codes[0], codes[1]);
  await tab.evaluate(([one, two]) => {
    location.hash = one;
    location.hash = two;
  }, codes);
  assert.equal(await hash(), '#/settings/alerts');
  // By a navigation too, as from the address bar.
  await tab.goto(`${address}/${codes[0]}`);
  assert.equal(await hash(), '#/settings/alerts');
  await tab.getByRole('link', { name: 'Close' }).click();
  await tab.getByText('This browser is signed in.').waitFor();
  assert.equal(browsers(), before + 1, 'devices after three codes');
  for (let i = 0; i < 6; i++) {
    await tab.goBack();
    assert.doesNotMatch(tab.url(), /code/);
  }
  assert.deepEqual(reports, [], 'the places: the browser reports');
  await tab.context().close();
}

async function checkApp({ address, newContext, openTab }) {
  const { tab, reports } = await openTab(await newContext());
  await tab.goto(address);
  await tab.getByRole('status').getByText('Not signed in.').waitFor();
  const cdp = await tab.context().newCDPSession(tab);
  const { installabilityErrors } = await cdp.send(
    'Page.getInstallabilityErrors'
  );
  // Of the check itself: its windows keep nothing.
  assert.deepEqual(
    installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito'),
    []
  );
  const { url, errors } = await cdp.send('Page.getAppManifest');
  assert.deepEqual([url, errors], [`${address}/site.webmanifest`, []]);
  for (const [file, type] of [
    ['site.webmanifest', 'application/manifest+json'],
    ['icons/maskable-512.png', 'image/png'],
  ]) {
    const answer = await tab.request.get(`${address}/${file}`);
    assert.equal(answer.headers()['content-type'], type);
  }
  assert.deepEqual(reports, [], 'the app: the browser reports');
  await tab.context().close();
}

export async function checkShell(use) {
  await checkPlaces(use);
  await checkBrightness(use);
  await checkApp(use);
  await checkLayouts(use);
}
