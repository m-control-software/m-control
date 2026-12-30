// The tiles of the board, for smoke-page.mjs: what only a real browser with the real page can show. The
// demo hub with twenty sessions runs, and this Chrome has the scroll bar that Playwright hides.
//
//   1. In every window of WINDOWS no status and no time is cut or covered, wherever the board is scrolled to.
//   2. A name that is cut is shown in full under the mouse and with the keyboard, also when the board has
//      to scroll to it, and not after a tap. It is shortened again when the time beside it grows.
//   3. While the hub does not answer no tile is lit, and all are as before when it is back.
//   4. #/kitchen-sink comes from the hub, without a sign-in, and says that it is made up.

import assert from 'node:assert/strict';
import { findProblems } from './look/measure.mjs';
import { WINDOWS } from './smoke-page-shell.mjs';

/** Two frames: the board measures itself in the first one that has the new size. */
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
  await tab.setViewportSize({ width, height });
  await tab.waitForFunction(
    (size) => `${innerWidth}×${innerHeight}` === size,
    `${width}×${height}`
  );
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

async function checkWindows(tab) {
  const scrolled = [];
  for (const [width, height] of WINDOWS) {
    await resize(tab, width, height);
    const what = `twenty tiles in ${width} × ${height}`;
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
      if (isScrolling && share === 0) scrolled.push(`${width}×${height}`);
      await settle(tab);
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

const lit = (tab) => tab.locator('.tile[data-surface]').count();

async function checkSilence(tab, hub) {
  await resize(tab, 2560, 720);
  const before = await lit(tab);
  assert.ok(before > 0, 'some tiles are lit');
  hub('stop', '--demo');
  await tab.waitForFunction(
    () => document.querySelectorAll('.tile[data-surface]').length === 0,
    null,
    { timeout: 2000 }
  );
  const statuses = await tab
    .locator('mc-tile')
    .evaluateAll((all) => all.map((tile) => tile.dataset.status));
  assert.equal(statuses.length, 20, 'every tile is still there');
  assert.deepEqual([...new Set(statuses)].sort(), ['stale', 'unknown']);
  await tab.getByText('The board shows what it said last.').waitFor();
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
  await tab
    .getByText('Made up, to look at. None of these sessions is real.')
    .waitFor();
  await tab.locator('mc-kitchen-sink mc-tile').first().waitFor();
  await settle(tab);
  assert.deepEqual(reports, [], 'the kitchen sink: the browser reports');
  await tab.context().close();
}

/** @param newContext in a Chrome that shows its scroll bars */
export async function checkTiles({
  address,
  hub,
  newContext,
  openTab,
  openFile,
}) {
  const visit = async (options) => {
    const opened = await openTab(await newContext(options));
    await opened.tab.goto(openFile('--demo'));
    await opened.tab.locator('mc-tile').nth(19).waitFor();
    await opened.tab.evaluate(() => document.fonts.ready);
    return opened;
  };
  const mouse = await visit({ colorScheme: 'dark' });
  const touch = await visit({ colorScheme: 'light', hasTouch: true });
  await checkWindows(mouse.tab);
  await checkNames(mouse.tab, touch.tab);
  for (const { reports } of [mouse, touch])
    assert.deepEqual(reports, [], 'the tiles: the browser reports');
  await touch.tab.context().close();
  await checkSilence(mouse.tab, hub);
  await mouse.tab.context().close();
  await checkKitchenSink({ address, newContext, openTab });
}
