// The tiles of the board, for smoke-page.mjs: what only a real browser with the real page can show. The
// demo hub with twenty sessions runs, and this Chrome has the scroll bar that Playwright hides.
//
//   1. In every window of WINDOWS no status and no time is cut or covered, wherever the board is scrolled to:
//      in Barlow, and in three of them in the widest font of the page too.
//      Also as soon as the page hears of a resize, before Chrome has told it that the board has another
//      size: it can do that a frame or two later. And whatever stands on the board, the page never scrolls.
//   2. A name that is cut is shown in full under the mouse and with the keyboard, also when the board has
//      to scroll to it, and not after a tap. It is shortened again when the time beside it grows. With
//      long names everywhere, the ones of every tile fit into the window, and very long ones scroll.
//   3. While the hub does not answer no tile is lit, the lane and the tiles say the same time, and all are
//      as before when it is back.
//   4. #/kitchen-sink comes from the hub, without a sign-in, and says that it is made up, also when it is
//      scrolled.
//   5. With reduced motion, chosen or asked for by the system, no tile moves. With another font, chosen in
//      another window, every text has its place again.

import assert from 'node:assert/strict';
import { findProblems } from './look/measure.mjs';
import { setLook } from './smoke-page-settings.mjs';
import { checkInsideRings, checkRings } from './smoke-page-ring.mjs';
import { WINDOWS, reachesPast, resizeWindow } from './smoke-page-shell.mjs';

/** Two frames: what the first one has moved is drawn in the second. */
const settle = (tab) =>
  tab.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(done))
        )
      )
  );

async function resize(tab, width, height) {
  await resizeWindow(tab, width, height);
  await settle(tab);
}

/**
 * Runs in the page: what is over a status or a time of the tiles that are shown whole, and how many of
 * them there are.
 */
function coveredNow() {
  const board = document.querySelector('.board');
  const { top, bottom } = board.getBoundingClientRect();
  const right = board.getBoundingClientRect().left + board.clientWidth;
  const faults = [];
  let shown = 0;
  for (const tile of board.querySelectorAll('mc-tile')) {
    const box = tile.getBoundingClientRect();
    if (box.top < top - 1 || box.bottom > bottom + 1) continue;
    shown++;
    if (box.right > right + 1) faults.push('a tile is under the scroll bar');
    for (const part of tile.querySelectorAll(
      '.tile-status .icon, .tile-status .tile-fit, .tile-time'
    )) {
      const { left, width, top: y, height } = part.getBoundingClientRect();
      if (width === 0) continue;
      for (const x of [left + 1, left + width - 1])
        if (!tile.contains(document.elementFromPoint(x, y + height / 2)))
          faults.push(`covered: ${part.textContent || 'an icon'}`);
    }
  }
  return { faults, shown };
}

/**
 * The widest letters that the page has, and where they are looked at: on the strip, where the board has a scroll bar, and
 * in the narrowest desktop. The smallest tile in every font is in `pnpm look`.
 */
const WIDEST = 'atkinson';
const IN_WIDEST = [
  [2560, 720],
  [844, 300],
  [640, 480],
];

async function checkWindows(tab, windows, font) {
  await setLook(tab, { font });
  const scrolled = [];
  for (const [width, height] of windows) {
    await resize(tab, width, height);
    const what = `twenty tiles in ${width} × ${height}, ${font}`;
    // Nothing is left out here, as smoke-page-shell.mjs does where a part of the page scrolls.
    await tab.evaluate(() =>
      document.querySelector('mc-tiles').classList.add('stage')
    );
    const { problems, words } = await tab.evaluate(findProblems, {
      touch: 0,
      onTile: 0,
      decide: 0,
      textMin: 3.5,
      minTouchPx: 0,
    });
    assert.deepEqual(problems, [], what);
    assert.ok(words >= 20 * 3, what);
    let rows = 0;
    for (const share of [0, 0.5, 1]) {
      const isScrolling = await tab.evaluate((at) => {
        const board = document.querySelector('.board');
        board.scrollTop = (board.scrollHeight - board.clientHeight) * at;
        return board.scrollHeight > board.clientHeight + 1;
      }, share);
      // Nothing has moved, and it has been looked at there.
      if (!isScrolling && share > 0) break;
      if (isScrolling && share === 0) scrolled.push(`${width}×${height}`);
      if (isScrolling) await settle(tab);
      const { faults, shown } = await tab.evaluate(coveredNow);
      assert.deepEqual(faults, [], `${what}, scrolled by ${share}`);
      rows += shown;
    }
    assert.ok(rows > 0, `${what}: no tile is shown whole`);
  }
  // Or the scroll bar and the scrolling were in none of them.
  assert.ok(scrolled.includes('844×300'), scrolled.join());
  assert.ok(!scrolled.includes('2560×720'), scrolled.join());
}

/** In the page, before anything else: from `isHeld` on, nobody hears that something has another size. */
function holdObservers() {
  const { ResizeObserver } = window;
  window.isHeld = false;
  window.ResizeObserver = class extends ResizeObserver {
    constructor(tell) {
      super((...all) => window.isHeld || tell(...all));
    }
  };
}

async function checkJustResized(tab) {
  await tab.evaluate(() => (window.isHeld = true));
  for (const [width, height] of [
    ...WINDOWS,
    ...WINDOWS.toReversed().slice(1),
  ]) {
    await resize(tab, width, height);
    const what = `just after a resize to ${width} × ${height}`;
    assert.deepEqual(await tab.evaluate(reachesPast), [], what);
    const pageScrolls = () =>
      tab.evaluate(() => {
        const root = document.documentElement;
        return (
          root.scrollHeight > root.clientHeight ||
          root.scrollWidth > root.clientWidth
        );
      });
    assert.equal(await pageScrolls(), false, `${what}: the page scrolls`);
    await tab.evaluate(() =>
      document.querySelector('mc-tiles').classList.add('stage')
    );
    const { problems } = await tab.evaluate(findProblems, {
      touch: 0,
      onTile: 0,
      decide: 0,
      textMin: 3.5,
      minTouchPx: 0,
    });
    assert.deepEqual(problems, [], what);
  }
  // A board that is wrong for whatever reason.
  await resize(tab, 640, 240);
  assert.equal(
    await tab.evaluate(() => {
      const board = document.querySelector('.board');
      board.classList.remove('is-scrolling');
      board.style.setProperty('--row', '60');
      const root = document.documentElement;
      return root.scrollHeight > root.clientHeight;
    }),
    false,
    'a board that is too high: the page scrolls'
  );
}

/** Runs in the page: the names that are wider than their place, and what the tile shows of them. */
const tooWide = () =>
  [...document.querySelectorAll('.tile-name')]
    .filter((name) => {
      const range = document.createRange();
      range.selectNodeContents(name);
      return (
        range.getBoundingClientRect().width >
        name.getBoundingClientRect().width + 0.5
      );
    })
    .map((name) => name.textContent);

async function checkNames(tab, touchTab) {
  const tip = tab.getByRole('tooltip');
  await resize(tab, 844, 300);
  await tab.evaluate(() => (document.querySelector('.board').scrollTop = 0));
  const cut = tab.locator('mc-tile:has([data-full])');
  const full = await cut
    .first()
    .locator('[data-full]')
    .getAttribute('data-full');
  await cut.first().hover();
  assert.ok((await tip.innerText()).includes(full), 'the name under the mouse');
  const [box, view] = [await tip.boundingBox(), tab.viewportSize()];
  assert.ok(
    box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= view.width &&
      box.y + box.height <= view.height,
    'the tooltip is in the window'
  );
  await tab.keyboard.press('Escape');
  await settle(tab);
  assert.equal(await tip.count(), 0, 'after Esc');
  await tab.mouse.move(1, 1);

  // Down through the whole board: to tiles that it has to scroll to.
  await tab.locator('mc-tile').first().focus();
  let seen = 0;
  for (let i = 0; i < 6; i++) {
    await tab.keyboard.press('ArrowDown');
    await settle(tab);
    const focused = await tab.evaluate(() => {
      const tile = document.activeElement;
      const { top, bottom } = tile.getBoundingClientRect();
      return {
        isTile: tile.matches('mc-tile'),
        isShown: top >= 0 && bottom <= innerHeight,
        full: [...tile.querySelectorAll('[data-full]')].map(
          (one) => one.dataset.full
        ),
      };
    });
    assert.ok(focused.isTile && focused.isShown, 'an arrow key to a tile');
    for (const name of focused.full) {
      assert.ok((await tip.innerText()).includes(name), 'the name on focus');
      seen++;
    }
  }
  assert.ok(seen > 0, 'no name was cut on the way');
  assert.ok(
    (await tab.evaluate(() => document.querySelector('.board').scrollTop)) > 0,
    'the arrow keys have scrolled the board'
  );

  await resize(touchTab, 844, 300);
  await touchTab.locator('mc-tile:has([data-full])').first().tap();
  await settle(touchTab);
  assert.equal(await touchTab.getByRole('tooltip').count(), 0, 'after a tap');

  // No reading has come, and no window has changed: only the time is wider now.
  await tab.evaluate(() => {
    for (const time of document.querySelectorAll('.tile-time'))
      time.firstChild.data = '9 h 59';
  });
  await settle(tab);
  assert.deepEqual(await tab.evaluate(tooWide), [], 'beside a wider time');
}

const LONG_NAMES = {
  project: 'quillbase-document-renderer-service',
  title: 'Tables overflow the page when a cell has more than one paragraph',
  branch: 'feature/1482-rate-limit-headers-and-retry-after',
};

/** Every session on this page gets these names, on the way from the hub. */
const renameAll = (tab, names) =>
  tab.routeWebSocket(/\/api\/stream/, (page) => {
    const server = page.connectToServer();
    page.onMessage((message) => server.send(message));
    server.onMessage((text) => {
      const message = JSON.parse(text);
      message.sessions = message.sessions?.map((one) => ({ ...one, ...names }));
      if (message.topic === 'sessions' && message.entity)
        Object.assign(message.entity, names);
      page.send(JSON.stringify(message));
    });
  });

/** Runs in the page: gives the focus to one tile after the other, and tells what is wrong with its names. */
async function walkTips() {
  const faults = [];
  const root = document.documentElement;
  for (const [i, tile] of [...document.querySelectorAll('mc-tile')].entries()) {
    tile.focus();
    for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame);
    const say = (what) => faults.push(`tile ${i + 1}: ${what}`);
    if (!tile.matches(':focus-visible')) say('has no ring');
    const tip = document.querySelector('[role=tooltip]');
    if (!tip) {
      say('has no tooltip');
      continue;
    }
    const { left, top, right, bottom } = tip.getBoundingClientRect();
    if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight)
      say(
        `the names are outside: ${[left, top, right, bottom].map(Math.round)}`
      );
    if (tip.scrollHeight > tip.clientHeight + 1) say('the names are cut');
    const own = tile.getBoundingClientRect();
    if (
      Math.min(right, own.right) - Math.max(left, own.left) > 0.5 &&
      Math.min(bottom, own.bottom) - Math.max(top, own.top) > 0.5
    )
      say('the names lie over their own tile');
    if (
      root.scrollHeight > root.clientHeight ||
      root.scrollWidth > root.clientWidth
    )
      say('the page scrolls');
  }
  return faults;
}

async function checkLongNames(tab) {
  await tab.keyboard.press('Tab');
  for (const [width, height] of WINDOWS) {
    if (width > 1920 && height > 720) continue;
    await resize(tab, width, height);
    assert.deepEqual(
      await tab.evaluate(walkTips),
      [],
      `long names in ${width} × ${height}, tile by tile`
    );
    await checkRings(tab, `long names in ${width} × ${height}`);
  }
}

/** Names that no board has room for: the arrow keys and the wheel go through them, and then on. */
async function checkVeryLongNames(tab) {
  await tab.keyboard.press('Tab');
  await resize(tab, 640, 240);
  const seen = () =>
    tab.evaluate(() => {
      const tip = document.querySelector('[role=tooltip]');
      const { top, bottom } = tip.getBoundingClientRect();
      return {
        isInside: top >= 0 && bottom <= innerHeight,
        isAtEnd: tip.scrollTop + tip.clientHeight >= tip.scrollHeight - 1,
        at: [...document.querySelectorAll('mc-tile')].indexOf(
          document.activeElement
        ),
      };
    });
  await tab.locator('mc-tile').nth(2).focus();
  await settle(tab);
  assert.deepEqual(await seen(), { isInside: true, isAtEnd: false, at: 2 });
  for (let i = 0; i < 200 && !(await seen()).isAtEnd; i++)
    await tab.keyboard.press('ArrowDown');
  assert.deepEqual(await seen(), { isInside: true, isAtEnd: true, at: 2 });
  await tab.keyboard.press('ArrowDown');
  await settle(tab);
  assert.deepEqual(await seen(), { isInside: true, isAtEnd: false, at: 4 });
  await tab.locator('mc-tile').nth(4).hover();
  await tab.mouse.wheel(0, 100);
  await settle(tab);
  assert.ok(
    await tab.evaluate(
      () => document.querySelector('[role=tooltip]').scrollTop > 0
    ),
    'the wheel scrolls the names'
  );
}

const lit = (tab) => tab.locator('.tile[data-surface]').count();

/** Longer than some pauses between two questions to the hub, and less than a minute: from then on it says minutes. */
const SILENT_MS = 20_000;

/** Runs in the page: how long the hub is silent, in the lane and on each tile that was read before. */
function silentFor(old) {
  const lane = /, for (.+?)\. The board/.exec(
    document.querySelector('.gone').textContent
  )?.[1];
  return [...document.querySelectorAll('mc-tile')].flatMap((tile, i) =>
    tile.dataset.status === 'stale' && !old.includes(i)
      ? [`${lane} and ${tile.querySelector('.tile-time').textContent}`]
      : []
  );
}

/**
 * This tab has the clock of Playwright (`context.clock`), and here it stands still but for the steps that this makes. So a
 * slow machine cannot make a second go by unseen, and none has to be waited for.
 */
async function checkSilence(tab, hub) {
  await resize(tab, 2560, 720);
  // Ahead, or the moment could be over when the page hears of it. For the page, the machine has slept.
  await tab.clock.pauseAt(Date.now() + 60_000);
  const before = await lit(tab);
  assert.ok(before > 0, 'some tiles are lit');
  /** Which tiles were not read before, and since when. */
  const old = await tab.evaluate(() =>
    [...document.querySelectorAll('mc-tile')].flatMap((tile, i) =>
      tile.dataset.status === 'stale'
        ? [[i, tile.querySelector('.tile-time').textContent]]
        : []
    )
  );
  assert.ok(old.length > 0, 'some tiles were not read before');
  hub('stop', '--demo');
  // The news needs a while of the machine to get here, and hardly any time of the page.
  for (let ms = 0; (await lit(tab)) > 0; ms += 20) {
    assert.ok(ms < 2000, 'the hub is gone, and tiles are lit');
    await tab.clock.runFor(20);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const statuses = await tab
    .locator('mc-tile')
    .evaluateAll((all) => all.map((tile) => tile.dataset.status));
  assert.equal(statuses.length, 20, 'every tile is still there');
  assert.deepEqual([...new Set(statuses)].sort(), ['stale', 'unknown']);
  await tab.getByText('The board shows what it said last.').waitFor();
  const seen = new Set();
  for (let ms = 0; ms < SILENT_MS; ms += 500) {
    await tab.clock.runFor(500);
    for (const one of await tab.evaluate(
      silentFor,
      old.map(([i]) => i)
    ))
      seen.add(one);
  }
  // Every second, and the same one in both. A page that looks at the clock only when it asks the hub leaves some out.
  const times = [...seen];
  const first = parseInt(times[0]);
  assert.ok(times.length >= SILENT_MS / 1000, times.join());
  assert.deepEqual(
    times,
    times.map((_, i) => `${first + i} s and ${first + i} s`),
    'the time in the lane and on a tile'
  );
  // Minutes and hours, and never the seconds since the hub went.
  const minutes = (text) =>
    /^\d+ min$/.test(text)
      ? parseInt(text)
      : Number(/^(\d+) h/.exec(text)?.[1] ?? NaN) * 60;
  for (const [i, before] of old) {
    const now = await tab
      .locator('mc-tile')
      .nth(i)
      .locator('.tile-time')
      .textContent();
    assert.ok(
      minutes(now) >= minutes(before),
      `tile ${i + 1} was not read for ${before}, and says ${now}`
    );
  }
  await tab.clock.resume();
  hub('start', '--demo=twenty');
  await tab.waitForFunction(
    (count) =>
      document.querySelectorAll('.tile[data-surface]').length === count,
    before
  );
}

async function checkKitchenSink({ address, newContext, openTab }) {
  const { tab, reports } = await openTab(await newContext());
  await tab.goto(`${address}/#/kitchen-sink`);
  const madeUp = tab.getByText(
    'Made up, to look at. None of these sessions is real.'
  );
  await madeUp.waitFor();
  await tab.locator('mc-kitchen-sink mc-tile').first().waitFor();
  for (const [width, height] of [
    [2560, 720],
    [640, 240],
  ]) {
    await resize(tab, width, height);
    for (const [x, y] of [
      [0, 0],
      [0, 0.5],
      [1, 1],
    ]) {
      const hasScrolled = await tab.evaluate(
        ([right, down]) => {
          const place = [
            ...document.querySelectorAll('mc-kitchen-sink, mc-kitchen-sink *'),
          ].find((one) => /auto/.test(getComputedStyle(one).overflowY));
          place.scrollTo(place.scrollWidth * right, place.scrollHeight * down);
          return place.scrollTop > 0;
        },
        [x, y]
      );
      assert.equal(hasScrolled, y > 0);
      await settle(tab);
      const isSeen = await madeUp.evaluate((sentence) => {
        const range = document.createRange();
        range.selectNodeContents(sentence);
        return [...range.getClientRects()].every(
          ({ left, right, top, bottom }) =>
            [left + 1, right - 1].every((at) =>
              sentence.contains(
                document.elementFromPoint(at, (top + bottom) / 2)
              )
            )
        );
      });
      assert.ok(isSeen, `"Made up" in ${width} × ${height}, scrolled by ${y}`);
    }
  }
  await resize(tab, 2880, 1100);
  await checkInsideRings(tab);
  // Its settings are those of nobody.
  await tab
    .locator('mc-kitchen-sink .theme[data-theme=signal]')
    .first()
    .click({ force: true });
  await settle(tab);
  assert.deepEqual(
    await tab.evaluate(() => [
      document.documentElement.dataset.theme,
      document.activeElement.localName,
      localStorage.length,
    ]),
    [undefined, 'body', 0],
    'a click in the kitchen sink'
  );
  assert.deepEqual(reports, [], 'the kitchen sink: the browser reports');
  await tab.context().close();
}

async function checkLook(tab) {
  await resize(tab, 1920, 1080);
  const isMoving = async (isIt, what) => {
    await settle(tab);
    const count = await tab.evaluate(
      () =>
        document
          .getAnimations()
          .filter(({ playState }) => playState === 'running').length
    );
    assert.equal(count > 0, isIt, `${what}: ${count} things move`);
  };
  await isMoving(true, 'full motion');
  await setLook(tab, { motion: 'reduced' });
  await isMoving(false, 'reduced motion');
  await setLook(tab, { motion: 'full' });
  await isMoving(true, 'full motion again');
  await tab.emulateMedia({ reducedMotion: 'reduce' });
  await isMoving(false, 'a system that asks for less');
  await tab.emulateMedia({ reducedMotion: 'no-preference' });
  for (const font of ['inter', 'barlow']) {
    await setLook(tab, { font });
    await settle(tab);
    await tab.evaluate(() =>
      document.querySelector('mc-tiles').classList.add('stage')
    );
    const { problems } = await tab.evaluate(findProblems, {
      touch: 0,
      onTile: 0,
      decide: 0,
      textMin: 3.5,
      minTouchPx: 0,
    });
    assert.deepEqual(problems, [], `twenty tiles in ${font}`);
  }
}

/** @param newContext in a Chrome that shows its scroll bars */
export async function checkTiles({
  address,
  hub,
  newContext,
  openTab,
  openFile,
}) {
  const visit = async (options, names, prepare) => {
    const context = await newContext(options);
    await prepare?.(context);
    const opened = await openTab(context);
    if (names) await renameAll(opened.tab, names);
    await opened.tab.goto(openFile('--demo'));
    await opened.tab.locator('mc-tile').nth(19).waitFor();
    await opened.tab.evaluate(() => document.fonts.ready);
    return opened;
  };
  const mouse = await visit({ colorScheme: 'dark' });
  const touch = await visit({ colorScheme: 'light', hasTouch: true });
  await checkWindows(mouse.tab, IN_WIDEST, WIDEST);
  await checkWindows(mouse.tab, WINDOWS, 'barlow');
  await checkNames(mouse.tab, touch.tab);
  await checkLook(mouse.tab);
  for (const { reports } of [mouse, touch])
    assert.deepEqual(reports, [], 'the tiles: the browser reports');
  await mouse.tab.context().close();
  await touch.tab.context().close();
  for (const [names, check, prepare] of [
    [null, checkJustResized, (context) => context.addInitScript(holdObservers)],
    [LONG_NAMES, checkLongNames],
    [
      { ...LONG_NAMES, title: `${LONG_NAMES.title}. `.repeat(40) },
      checkVeryLongNames,
    ],
  ]) {
    const { tab, reports } = await visit({}, names, prepare);
    await check(tab);
    assert.deepEqual(reports, [], `${check.name}: the browser reports`);
    await tab.context().close();
  }
  const silent = await visit({}, null, (context) => context.clock.install());
  await checkSilence(silent.tab, hub);
  await silent.tab.context().close();
  await checkKitchenSink({ address, newContext, openTab });
}
