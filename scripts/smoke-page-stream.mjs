// How the page follows its hub, for smoke-page.mjs: a real hub that is stopped, killed, frozen and
// started again under a real page. The hub keeps its port, or no page could find it again.
//
//   1. A second browser that signs in is counted on the page that is open already.
//   2. The hub is stopped, killed, and frozen: the page says so in time, and goes on by itself.
//   3. What was wrong at the start of the hub is told, by keyboard and by mouse, and stays closed.
//   4. Two tabs that open at once are one device, and so is a sign-in at a hub that hangs meanwhile.
//   5. A page that does not fit its hub loads itself again once.
//   6. A tab that was frozen, and one that was hidden while the hub hangs: each asks when it wakes up.
//   7. The longest that it can say, in every window of smoke-page-shell.mjs.
//
// Windows cannot freeze a process, so what needs that is left out there. The hidden tab is only seen to ask.

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WINDOWS, checkWindow } from './smoke-page-shell.mjs';

const GONE = 'The hub does not answer.';
/** The board of a hub without a session. */
const NONE = 'The hub sees no agent session now';
const CAN_FREEZE = process.platform !== 'win32';
/** What the browser says by itself while nobody is at the port of the hub. */
const NOBODY_THERE = /ERR_|Failed to load resource|WebSocket connection to/;

/** When a page asks its hub for the second time by itself, counted from when it was loaded. */
const NEXT_QUESTION_MS = 5000;
/** The questions of a page to its hub that were answered: when each was asked, counted the same way. */
const QUESTIONS = `performance.getEntriesByType('resource')
  .filter(({ name }) => name.endsWith('/api/health'))
  .map(({ startTime }) => startTime)`;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A tab over a connection of our own. Playwright keeps each of its tabs visible and awake, so a test
 * with one of those says nothing about a tab that is hidden or frozen.
 */
async function bareBrowser(port) {
  const about = await fetch(`http://127.0.0.1:${port}/json/version`);
  const socket = new globalThis.WebSocket(
    (await about.json()).webSocketDebuggerUrl
  );
  await new Promise((resolve) => socket.addEventListener('open', resolve));
  const waiting = new Map();
  let last = 0;
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    waiting.get(id)?.(error ? { failed: error.message } : result);
    waiting.delete(id);
  });
  const send = async (method, params = {}, sessionId = undefined) => {
    const id = (last += 1);
    const answer = new Promise((resolve) => waiting.set(id, resolve));
    socket.send(JSON.stringify({ id, method, params, sessionId }));
    const { failed, ...result } = await answer;
    assert.equal(failed, undefined, method);
    return result;
  };
  const open = async (url) => {
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    const evaluate = async (expression) => {
      const params = { expression, returnByValue: true };
      const { result } = await send('Runtime.evaluate', params, sessionId);
      return result.value;
    };
    /** Waits until this is true on the page. */
    const until = async (expression, ms, what) => {
      const end = Date.now() + ms;
      while (!(await evaluate(expression))) {
        assert.ok(Date.now() < end, `not in ${ms} ms: ${what}`);
        await pause(20);
      }
    };
    return {
      show: () => send('Target.activateTarget', { targetId }),
      setState: (state) =>
        send('Page.setWebLifecycleState', { state }, sessionId),
      evaluate,
      until,
      startReload: () => evaluate('window.isBefore = true; location.reload()'),
      /** The new page is there, and its first question has an answer. */
      isReloaded: () =>
        until(
          `!window.isBefore && ${QUESTIONS}.length > 0`,
          5000,
          'a page that was loaded again'
        ),
      /** Waits until the page says this, or does not say it any more. */
      async says(text, ms, isThere = true) {
        const end = Date.now() + ms;
        for (;;) {
          const page = String(await evaluate('document.body?.innerText'));
          if (page.includes(text) === isThere) return;
          assert.ok(Date.now() < end, `not in ${ms} ms: ${text}\n${page}`);
          await pause(20);
        }
      },
    };
  };
  return { open, close: () => socket.close() };
}

const HUB_ID = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
/** What a hub says at first, with all that can be wrong. */
const LOUD = [
  {
    type: 'start',
    hubId: HUB_ID,
    startedAt: '2026-12-01T10:00:00Z',
    demo: false,
    resumed: false,
    notices: [
      { kind: 'store-replaced' },
      { kind: 'devices-lost' },
      { kind: 'devices-not-opened' },
      { kind: 'config-not-used' },
    ],
  },
  {
    type: 'snapshot',
    cursor: 'x',
    sessions: [],
    devices: Array.from({ length: 12 }, (_, i) => ({
      hubId: HUB_ID,
      id: `9b2d7f34-0c1e-4f7a-8a55-0000000000${10 + i}`,
      place: 'this-machine',
      scopes: ['status'],
      client: 'browser',
      createdAt: null,
    })),
    settings: { hubId: HUB_ID, alertMin: 10, takeoverMin: 30 },
  },
];

/** A page whose hub is made up, so that it can say all of it at once. */
async function checkWindows({ address, newContext, openTab, shots }) {
  const { contractVersion } = await (
    await fetch(`${address}/api/health`)
  ).json();
  for (const colorScheme of ['dark', 'light']) {
    const context = await newContext({
      colorScheme,
      hasTouch: colorScheme === 'light',
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    await context.addInitScript(() => {
      localStorage['m-control.credential'] = JSON.stringify({
        credential: 'x',
        device: 'x',
        since: '2026-12-01T10:00:00Z',
      });
    });
    const { tab, reports } = await openTab(context);
    await tab.clock.setFixedTime(new Date('2026-12-26T12:48:00Z'));
    let socket;
    await tab.routeWebSocket('**/api/stream', (one) => {
      // One is all that this hub gives.
      if (socket) return void one.close({ code: 1001 });
      socket = one;
      one.onMessage(() => {
        for (const message of LOUD)
          one.send(JSON.stringify({ ...message, contractVersion }));
      });
    });
    await tab.goto(address);
    const row = tab.getByRole('button', { name: 'Hub: 4 notices' });
    const check = async (what, isOver) => {
      for (const window of WINDOWS) {
        const [width, height] = window;
        const name = `${width}x${height}-${colorScheme}-${what}`;
        await checkWindow(tab, window.slice(0, 3), name, {
          shots,
          name,
          isOver,
        });
      }
    };
    await row.waitFor();
    await check('row');
    await row.click();
    await tab.getByRole('dialog').waitFor();
    await check('notices', true);
    await tab.clock.setFixedTime(new Date('2026-12-30T12:48:00Z'));
    await tab.route('**/api/health', (route) => route.abort());
    await socket.close({ code: 1001 });
    await tab.getByText('on 26 December, for 4 d.').waitFor();
    await tab.keyboard.press('Escape');
    await tab.getByRole('dialog').waitFor({ state: 'hidden' });
    await check('gone');
    await tab.getByText('on 26 December, for 4 d.').waitFor();
    for (const report of reports) assert.match(report, NOBODY_THERE);
    await context.close();
  }
}

export async function checkStream({
  address,
  debugPort,
  hub,
  newContext,
  openTab,
  openFile,
  browsers,
  stateDir,
  shots,
}) {
  const inState = (name) => join(stateDir, name);
  const pid = () => JSON.parse(readFileSync(inState('hub.json'), 'utf8')).pid;
  const allReports = [];

  const says = (tab, text, timeout) =>
    tab.getByText(text, { exact: false }).first().waitFor({ timeout });
  const saysNoMore = (tab, text, timeout) =>
    tab.getByText(text).waitFor({ state: 'hidden', timeout });
  /** A tab that is signed in with a code of its own when its browser is new. */
  async function signedIn(context) {
    const { tab, reports } = await openTab(context);
    allReports.push(reports);
    await tab.goto(openFile());
    await says(tab, NONE);
    return { tab, reports };
  }
  const devices = (n) => `The hub knows no session, and ${n} devices.`;

  // ----- 1. It follows -----
  const mine = await newContext();
  const { tab, reports } = await signedIn(mine);
  // The command line is one too.
  let known = browsers() + 1;
  // This comes on the stream, or never: no question of the page asks for it.
  await says(tab, devices(known));
  await signedIn(await newContext());
  await says(tab, devices((known += 1)));
  assert.deepEqual(reports, [], 'the hub is there: the browser reports');
  // It is still this page at the end, and no other that was loaded.
  await tab.evaluate('window.isTheSame = true');

  // ----- 2. The hub is gone, and comes back -----
  const isGone = async (ms) => {
    await says(tab, GONE, ms);
    const lane = await tab.locator('mc-hub-gone').innerText();
    assert.match(lane, /Since \d\d:\d\d, for \d+ s\./);
    // Nothing on it looks as it did.
    assert.equal(await tab.getByText(NONE).count(), 0);
  };
  const isBack = async () => {
    await saysNoMore(tab, GONE, 10_000);
    await says(tab, devices(known));
  };
  const damageTheStore = () =>
    writeFileSync(inState('hub.db'), 'damaged'.repeat(1000));

  hub('stop');
  await isGone(2000);
  damageTheStore();
  hub('start');
  await isBack();

  // ----- 3. What was wrong at its start -----
  const row = tab.getByRole('button', { name: 'Hub: began an empty store' });
  const dialog = tab.getByRole('dialog');
  await row.focus();
  await tab.keyboard.press('Enter');
  await dialog.getByText('so what it had kept is gone.').waitFor();
  await tab.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await row.count(), 0);
  const second = (await signedIn(mine)).tab;
  assert.equal(await second.getByText('began an empty store').count(), 0);
  await second.reload();
  await says(second, NONE);
  assert.equal(await second.getByText('began an empty store').count(), 0);

  process.kill(pid(), 'SIGKILL');
  await isGone(2000);
  damageTheStore();
  hub('start');
  await isBack();
  // The same again from a later start is news, in both.
  await row.click();
  await dialog.waitFor();
  await pause(1000);
  await dialog.getByRole('button', { name: 'Got it' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await second
    .getByText('began an empty store')
    .waitFor({ state: 'hidden', timeout: 10_000 });
  await second.close();

  if (CAN_FREEZE) {
    process.kill(pid(), 'SIGSTOP');
    try {
      await isGone(10_000);
    } finally {
      process.kill(pid(), 'SIGCONT');
    }
    await isBack();
  }
  assert.equal(await tab.evaluate('window.isTheSame'), true);

  // ----- 4. The sign-in -----
  const linkOf = (file) =>
    /url=(http[^"]+)/.exec(readFileSync(new URL(file), 'utf8'))[1];
  const both = await newContext();
  const tabs = [await openTab(both), await openTab(both)];
  allReports.push(...tabs.map((one) => one.reports));
  const links = [linkOf(openFile()), linkOf(openFile())];
  assert.notEqual(links[0], links[1]);
  await Promise.all(tabs.map((one, i) => one.tab.goto(links[i])));
  for (const one of tabs) await says(one.tab, NONE);
  assert.equal(browsers() + 1, (known += 1), 'devices after two tabs at once');

  if (CAN_FREEZE) {
    const late = await openTab(await newContext());
    await late.tab.route('**/api/sign-in', async (route) => {
      process.kill(pid(), 'SIGSTOP');
      await route.continue();
    });
    await late.tab.goto(linkOf(openFile()));
    try {
      await says(late.tab, GONE, 5000);
    } finally {
      process.kill(pid(), 'SIGCONT');
    }
    await says(late.tab, NONE, 10_000);
    assert.equal(browsers() + 1, (known += 1), 'devices after a late answer');
  }

  // ----- 5. Another version -----
  const other = (await signedIn(mine)).tab;
  await other.waitForLoadState('load');
  let loads = 0;
  other.on('load', () => (loads += 1));
  await other.route('**/api/health', (route) =>
    route.fulfill({ json: { status: 'ok', contractVersion: 9999 } })
  );
  // Or it asks only in up to five seconds.
  await other.evaluate('void window.dispatchEvent(new Event("online"))');
  await says(other, 'This page and the hub do not fit together.', 10_000);
  await pause(1000);
  assert.equal(loads, 1, 'it loads itself again once');
  await other.close();

  // ----- 6. A tab that sleeps, and one that nobody sees -----
  const bare = await bareBrowser(debugPort);
  try {
    const frozen = await bare.open(openFile());
    await frozen.says(NONE, 5000);
    const unseen = await bare.open(address);
    await unseen.says(devices((known += 1)), 5000);

    await frozen.setState('frozen');
    await signedIn(await newContext());
    await unseen.says(devices((known += 1)), 10_000);
    await pause(500);
    // Or it does not sleep, and all that follows would show nothing.
    await frozen.says(devices(known - 1), 0);
    await frozen.setState('active');
    await frozen.says(devices(known), 10_000);

    // A page asks every five seconds anyway, and finds out in the end. So both are loaded again, and
    // what happens before their next question is due comes from the waking up.
    for (const one of [frozen, unseen]) await one.startReload();
    for (const one of [frozen, unseen]) await one.isReloaded();
    const asksAtOnce = async (one, what) => {
      await one.until(
        `${QUESTIONS}.length > 1`,
        10_000,
        `a question of ${what}`
      );
      const [, at] = await one.evaluate(QUESTIONS);
      assert.ok(at < NEXT_QUESTION_MS, `${what} asked only after ${at} ms`);
    };
    await (await bare.open('about:blank')).show();
    await unseen.until('document.hidden', 1000, 'a tab that is hidden');
    await frozen.setState('frozen');
    await frozen.setState('active');
    // It loses its stream too, so with a hub that hangs it would say so without a question.
    await asksAtOnce(frozen, 'a tab that was frozen');
    if (CAN_FREEZE) {
      process.kill(pid(), 'SIGSTOP');
      try {
        await unseen.show();
        await unseen.says(GONE, 10_000);
        // Two seconds after its next question it would say so in any case.
        const at = await unseen.evaluate('performance.now()');
        const limit = NEXT_QUESTION_MS + 1500;
        assert.ok(at < limit, `a tab that was hidden said it after ${at} ms`);
      } finally {
        process.kill(pid(), 'SIGCONT');
      }
      await unseen.says(GONE, 10_000, false);
      await unseen.says(devices(known), 10_000);
    } else {
      await unseen.show();
      await asksAtOnce(unseen, 'a tab that was hidden');
    }
    assert.equal(await unseen.evaluate('document.visibilityState'), 'visible');
  } finally {
    bare.close();
  }

  await checkWindows({ address, newContext, openTab, shots });

  for (const report of allReports.flat())
    assert.match(report, NOBODY_THERE, 'the browser reports');
  assert.doesNotMatch(allReports.flat().join(), /mctl_|code=/);
  assert.doesNotMatch(await tab.evaluate('location.href'), /mctl_|code=/);
  assert.equal(new URL(await tab.evaluate('location.href')).origin, address);
}
