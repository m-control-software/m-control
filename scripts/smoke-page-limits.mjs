// The two limits that all screens share, for smoke-page.mjs: one browser changes them in the section Alerts, and
// another one shows the board. The demo hub runs, with twenty sessions, and some of them wait.
//
//   1. By finger, by mouse and by the keyboard alone: the value is there, and every wait bar of the other
//      browser follows without a reload.
//   2. No button moves while a value gets longer, and one at its end keeps the focus and does nothing.
//   3. While the hub is stopped nothing can be pressed, and the section says so. After a start the limits are
//      as they were, in both browsers.
//
// How the section looks in every window and font is in smoke-page-settings.mjs and in `pnpm look`.

import assert from 'node:assert/strict';
import { LIMIT } from './chrome.mjs';

const ALERT = 'Mark on the wait bars at';
const TAKEOVER = 'Wait bars are full at';
/** What the browser says by itself while nobody is at the port of the hub. */
const NOT_THERE = /ERR_|Failed to load resource|WebSocket connection to/;

const button = (tab, row, which) =>
  tab
    .getByRole('group', { name: row })
    .getByRole('button', { name: new RegExp(`${which}$`) });

const values = (tab, alert, takeover) =>
  tab.waitForFunction(
    (texts) =>
      [...document.querySelectorAll('.step output')]
        .map((one) => one.textContent.trim())
        .join() === texts,
    `${alert} min,${takeover} min`,
    { polling: 20, timeout: LIMIT }
  );

/** Every wait bar has its mark there. In a tab behind another one too, which has hardly a frame. */
const marksAt = (tab, alert, takeover) =>
  tab.waitForFunction(
    (at) => {
      const bars = [...document.querySelectorAll('mc-tile .wait')];
      return (
        bars.length > 1 &&
        bars.every((bar) => {
          const mark = getComputedStyle(bar, '::after').left;
          return Math.abs(parseFloat(mark) / bar.clientWidth - at) < 0.01;
        })
      );
    },
    alert / takeover,
    { polling: 20, timeout: LIMIT }
  );

export async function checkLimits({ hub, newContext, openTab, openFile }) {
  const visit = async (options) => {
    const opened = await openTab(await newContext(options));
    await opened.tab.goto(openFile('--demo'));
    await opened.tab.locator('mc-tile').nth(19).waitFor();
    await opened.tab.evaluate(() => (window.isSame = true));
    return opened;
  };
  const other = await visit();
  const { tab, reports } = await visit({ hasTouch: true });
  await marksAt(other.tab, 10, 30);

  await tab.getByRole('link', { name: 'Settings' }).tap();
  await values(tab, 10, 30);
  await button(tab, ALERT, 'more').tap();
  await values(tab, 15, 30);
  await marksAt(other.tab, 15, 30);
  await button(tab, ALERT, 'less').click();
  await values(tab, 10, 30);
  await marksAt(other.tab, 10, 30);

  // By the keyboard alone, from the list of the sections on.
  const more = button(tab, TAKEOVER, 'more');
  await tab.locator('.sections [aria-current]').focus();
  const isThere = () => more.evaluate((one) => one === document.activeElement);
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowRight'])
    await tab.keyboard.press(key);
  assert.ok(await isThere(), 'the arrows lead to the last button');
  for (let i = 0; i < 3; i++) await tab.keyboard.press('Enter');
  await values(tab, 10, 45);
  await marksAt(other.tab, 10, 45);

  const placesOf = () =>
    tab.evaluate(() =>
      [...document.querySelectorAll('.step .btn')].map((one) => {
        const { x, y, width, height } = one.getBoundingClientRect();
        return [x, y, width, height];
      })
    );
  const before = await placesOf();
  for (let minutes = 50; minutes <= 120; minutes += 5)
    await tab.keyboard.press('Enter');
  await values(tab, 10, 120);
  assert.deepEqual(await placesOf(), before, 'the buttons, with a long value');
  await tab.keyboard.press('Enter');
  assert.equal(await more.getAttribute('aria-disabled'), 'true');
  assert.ok(await isThere(), 'a button at its end keeps the focus');
  await marksAt(other.tab, 10, 120);

  // At once, and not with the next question of the page, which comes in up to five seconds.
  const askTheHub = () =>
    Promise.all(
      [tab, other.tab].map((one) =>
        one.evaluate(() => void dispatchEvent(new Event('online')))
      )
    );
  hub('stop', '--demo');
  try {
    await askTheHub();
    await tab.getByText('The limits can be changed when it is back.').waitFor();
    assert.equal(
      await tab.locator('.step .btn[aria-disabled=true]').count(),
      4,
      'every button, while the hub is stopped'
    );
    await button(tab, ALERT, 'more').click({ force: true });
    await values(tab, 10, 120);
  } finally {
    hub('start', '--demo=twenty');
  }
  await askTheHub();
  await tab
    .getByText('The limits can be changed when it is back.')
    .waitFor({ state: 'detached' });
  await values(tab, 10, 120);
  await marksAt(other.tab, 10, 120);
  await button(tab, TAKEOVER, 'less').click();
  await marksAt(other.tab, 10, 115);

  for (const one of [tab, other.tab])
    assert.equal(await one.evaluate(() => window.isSame), true, 'a reload');
  for (const report of [...reports, ...other.reports])
    assert.match(report, NOT_THERE);
  await tab.context().close();
  await other.tab.context().close();
}
