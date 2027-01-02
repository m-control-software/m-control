// An open session, for smoke-page.mjs: what only a real browser with the real page can show. The demo hub has the
// scene `open-session`. What has to be exact, such as a text of 30 kB before a question, is put into the answers of the
// hub on their way to the page.
//
//   1. In every window of WINDOWS, beside the lane and over the whole window: nothing of the view is cut, covered or
//      too small, and only its text scrolls. A branch of 90 characters is there in full on the strip.
//   2. What waits is on the screen when the view opens, below a text of 30 kB.
//   3. A long answer: its last line is reached with a finger alone and with the keys alone, on the strip. No line of
//      text has more than 100 characters, and a long line of code makes nothing wider. The page never scrolls.
//      The whole window shows at least half as much running text again, in lines of 140 characters at most.
//   4. Older entries move nothing under the pointer, and newer ones move nothing for a reader who is further up. In a
//      window of another width he is at the same paragraph.
//   5. A hostile conversation asks no other host for anything, and makes no element that it names. No message makes more
//      than 2,000 elements. A tap on a text that looks like a link does nothing.
//   6. The hub goes and comes back: the view says so, and keeps its text.

import assert from 'node:assert/strict';
import { join } from 'node:path';
import { showDemo } from '@m-control/core';
import { WINDOWS, checkWindow, resizeWindow } from './smoke-page-shell.mjs';

/** What may scroll: the text, a piece of code in it, the lane, and the board below, which nobody sees. */
const SCROLLS = [
  'session-scroll',
  'message-table',
  '',
  'lane-body',
  'board is-scrolling',
];
/** The head too, in the lowest windows. */
const IN_LOWEST = [...SCROLLS, 'session-top'];

const settle = (tab) =>
  tab.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(done))
        )
      )
  );

const STRIP = [2560, 720];
const scrollerOf = (tab) => tab.locator('.session-scroll');

async function open(tab, title) {
  await tab.locator('mc-tile', { hasText: title }).first().click();
  await tab.locator('mc-session').waitFor();
  await tab.getByText('Reading the conversation.').waitFor({ state: 'hidden' });
  await settle(tab);
}
async function close(tab) {
  await tab.getByRole('button', { name: 'Close' }).click();
  await tab.locator('mc-session').waitFor({ state: 'detached' });
}

const AT = '2026-12-30T12:00:00.000Z';
const said = (id, text, by = 'agent') => ({
  kind: 'said',
  id,
  at: AT,
  by,
  text,
  cut: 0,
  failed: false,
});
/**
 * From here on the page gets this conversation for every session, as far as `log` has grown when it is answered.
 * `hold`: what an answer waits for.
 */
async function answerWith(tab, log, hold) {
  await tab.route(/\/api\/session-conversation/, async (route) => {
    const response = await route.fetch();
    const answer = await response.json();
    const after = /\.(\d+)$/.exec(
      new URL(route.request().url()).searchParams.get('after') ?? ''
    )?.[1];
    await hold?.();
    const from = after === undefined ? 0 : Number(after);
    await route.fulfill({
      response,
      json: {
        ...answer,
        readable: 'yes',
        reset: after === undefined,
        entries: log.slice(from),
        more: false,
        older: null,
        newer: `00000000.${log.length}`,
      },
    });
  });
}
const answerAsBefore = (tab) => tab.unroute(/\/api\/session-conversation/);

async function checkWindows(tab) {
  for (const one of WINDOWS) {
    const [width, height] = one;
    for (const isWhole of [false, true]) {
      const what = `an open session in ${width} × ${height}${isWhole ? ', over the whole window' : ''}`;
      await resizeWindow(tab, width, height);
      await open(tab, 'Move the build to workspaces');
      if (isWhole)
        await tab.getByRole('button', { name: 'Whole window' }).click();
      await checkWindow(tab, one, what, {
        isOver: true,
        mayScroll: height <= 300 ? IN_LOWEST : SCROLLS,
        // Each layout once: the controls are the same in every window.
        rings: [2560, 640, 1920].includes(width),
      });
      await close(tab);
    }
  }
}

/** Runs in the page: whether every letter of the head has a place that somebody sees. */
function headFaults(names) {
  const head = document.querySelector('.session-top');
  const box = head.getBoundingClientRect();
  const faults = [];
  if (head.scrollHeight > head.clientHeight + 1)
    faults.push('the head scrolls');
  const texts = [...head.querySelectorAll('.session-names [data-user]')];
  for (const name of names) {
    const one = texts.find((el) => el.textContent.trim() === name);
    if (!one) {
      faults.push(`no ${name}`);
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(one);
    for (const r of range.getClientRects()) {
      if (r.left < box.left || r.right > box.right || r.bottom > box.bottom)
        faults.push(`${name} is cut`);
      for (const x of [r.left + 1, r.right - 1])
        if (!one.contains(document.elementFromPoint(x, r.top + r.height / 2)))
          faults.push(`${name} is covered`);
    }
  }
  return faults;
}

const NAMES = {
  project: 'quillbase-document-renderer-service',
  title: 'Tables overflow the page when a cell has more than one paragraph',
  branch: `feature/1482-${'rate-limit-headers-and-'.repeat(3)}retry-it`,
};

async function checkNames(tab) {
  assert.equal(NAMES.branch.length, 90);
  for (const [width, height] of [STRIP, [1707, 480], [1920, 1080]]) {
    await resizeWindow(tab, width, height);
    await tab.locator('mc-tile').first().click();
    await settle(tab);
    assert.deepEqual(
      await tab.evaluate(headFaults, Object.values(NAMES)),
      [],
      `long names in ${width} × ${height}`
    );
    await close(tab);
  }
}

const isOnScreen = (tab, selector) =>
  tab.evaluate((one) => {
    const el = document.querySelector(one);
    const { left, top, bottom } = el.getBoundingClientRect();
    const view = el.closest('.session-scroll').getBoundingClientRect();
    return (
      top >= view.top &&
      bottom <= view.bottom + 1 &&
      el.contains(document.elementFromPoint(left + 2, (top + bottom) / 2))
    );
  }, selector);

async function checkInSight(tab) {
  const words = 'The old lockfile is still used by the release script. ';
  await answerWith(tab, [
    said('a', 'Go on.', 'user'),
    said('b', `${words.repeat(8)}\n\n`.repeat(70)),
    {
      kind: 'call',
      id: 'c',
      at: AT,
      does: 'ask',
      tool: 'x',
      about: 'Keep it?',
      whole: null,
      cut: 0,
      questions: [
        {
          text: 'Keep it?',
          heading: 'Lockfile',
          choices: [{ label: 'Yes', description: 'It stays.' }],
        },
      ],
    },
  ]);
  for (const size of [STRIP, [1920, 1080]]) {
    await resizeWindow(tab, ...size);
    await open(tab, 'Move the build to workspaces');
    for (const part of ['.session-wait', '.question-text', '.question li'])
      assert.ok(
        await isOnScreen(tab, part),
        `${part} is on the screen in ${size.join(' × ')}`
      );
    await close(tab);
  }
  await answerAsBefore(tab);
}

const place = (tab) =>
  scrollerOf(tab).evaluate((one) => ({
    at: one.scrollTop,
    isAtEnd: one.scrollTop + one.clientHeight >= one.scrollHeight - 2,
    isWide: one.scrollWidth > one.clientWidth,
    page: document.documentElement.scrollTop,
  }));

/** Runs in the page: how many characters the longest line of the running text has. */
function longestLine() {
  const range = document.createRange();
  let most = 0;
  for (const p of document.querySelectorAll('.message > p')) {
    const lines = new Map();
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const { data } = walker.currentNode;
      for (let i = 0; i < data.length; i++) {
        range.setStart(walker.currentNode, i);
        range.setEnd(walker.currentNode, i + 1);
        const { top, height } = range.getBoundingClientRect();
        // Code has other letters, and is in the middle of the same line.
        const line = Math.round((top + height / 2) / 8);
        lines.set(line, (lines.get(line) ?? 0) + 1);
      }
    }
    most = Math.max(most, ...lines.values());
  }
  return most;
}

/** Runs in the page: how many characters of the answer a screen of it has, over its whole length. */
const lettersOnScreen = () => {
  const answer = document.querySelector('.message');
  const { clientHeight } = document.querySelector('.session-scroll');
  return Math.round(
    (answer.textContent.length / answer.getBoundingClientRect().height) *
      clientHeight
  );
};

const PROSE =
  'The renderer decides the widths of the columns twice, and most of the time both give the same widths, because the widest cell is in the header. When the widest cell is in the body they do not, and the last column falls outside of the page. '.repeat(
    2
  );

/**
 * The whole window is for reading, so a screen of it has half as much running text again as the view beside the lane. Code,
 * a table and short points gain less: their lines do not get longer.
 */
async function checkRoomToRead(tab) {
  const found = [];
  for (const [text, least] of [
    ['running text', 1.5],
    ['the long answer', 1.15],
  ]) {
    if (text === 'running text')
      await answerWith(tab, [
        said('a', 'Go on.', 'user'),
        said('b', `${PROSE}\n\n`.repeat(20)),
      ]);
    for (const [name, size] of [
      ['strip', STRIP],
      ['desktop', [1920, 1080]],
    ]) {
      await resizeWindow(tab, ...size);
      await open(tab, 'Tables overflow the page');
      const beside = await tab.evaluate(lettersOnScreen);
      await tab.getByRole('button', { name: 'Whole window' }).click();
      await settle(tab);
      const whole = await tab.evaluate(lettersOnScreen);
      const most = await tab.evaluate(longestLine);
      found.push(`${text}, ${name}: ${beside} and ${whole}`);
      assert.ok(whole >= least * beside, found.at(-1));
      assert.ok(
        most > 110 && most <= 140,
        `${text}, ${name}: a line of ${most} characters`
      );
      await close(tab);
    }
    if (text === 'running text') await answerAsBefore(tab);
  }
  console.log(
    `  Characters on a screen, beside the lane and in the whole window. ${found.join('; ')}.`
  );
}

/** Runs in the page. */
const isAtEnd = () => {
  const one = document.querySelector('.session-scroll');
  return one.scrollTop + one.clientHeight >= one.scrollHeight - 2;
};

async function fingerOf(tab) {
  const cdp = await tab.context().newCDPSession(tab);
  return (type, ...ys) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: ys.map((y) => ({ x: 1200, y })),
    });
}

async function checkLongAnswer(tab, touchTab) {
  const title = 'Tables overflow the page';
  await resizeWindow(tab, ...STRIP);
  await open(tab, title);
  const first = await place(tab);
  assert.equal(first.isAtEnd, false, 'a long answer begins at its beginning');
  assert.ok(await isOnScreen(tab, '.is-said .message > :first-child'));
  assert.equal(first.isWide, false, 'nothing makes the text wider');
  const most = await tab.evaluate(longestLine);
  assert.ok(most > 50 && most <= 100, `a line of ${most} characters`);
  assert.ok(
    await tab.evaluate(() =>
      [...document.querySelectorAll('.message pre')].some(
        (one) => one.scrollWidth > one.clientWidth
      )
    ),
    'some code scrolls sideways'
  );

  // The keys, from where the focus is after the tap.
  await tab.keyboard.press('ArrowDown');
  await tab.waitForFunction(
    (at) => document.querySelector('.session-scroll').scrollTop > at,
    first.at
  );
  for (let i = 0; i < 400 && !(await place(tab)).isAtEnd; i++) {
    await tab.keyboard.press('PageDown');
    await settle(tab);
  }
  assert.ok((await place(tab)).isAtEnd, 'the end, with the keys alone');
  await tab.keyboard.press('Home');
  await tab.waitForFunction(
    () => document.querySelector('.session-scroll').scrollTop === 0
  );
  await tab.keyboard.press('End');
  await tab.waitForFunction(isAtEnd);
  assert.equal((await place(tab)).page, 0, 'the page does not scroll');
  await close(tab);

  // A finger alone.
  await resizeWindow(touchTab, ...STRIP);
  await touchTab.locator('mc-tile', { hasText: title }).first().tap();
  await touchTab.locator('.message').first().waitFor();
  const finger = await fingerOf(touchTab);
  for (let i = 0; i < 200 && !(await place(touchTab)).isAtEnd; i++) {
    await finger('touchStart', 690);
    for (const y of [660, 500, 340, 180]) await finger('touchMove', y);
    await finger('touchEnd');
  }
  const last = await place(touchTab);
  assert.ok(last.isAtEnd, 'the end, with a finger alone');
  assert.equal(last.page, 0, 'the page does not scroll under a finger');
  await touchTab.getByRole('button', { name: 'Close' }).tap();
}

/**
 * The agent goes on while the reader scrolls: what comes in the middle of a movement does not stop it, and does not
 * put him back. The answer of the hub is held until the movement has begun.
 */
async function checkMoving(tab, touchTab) {
  const title = 'Tables overflow the page';
  const text = `${PROSE}\n\n`;
  for (const one of [tab, touchTab]) {
    const log = [said('a', 'Go on.', 'user'), said('b', text.repeat(60))];
    let letGo = () => {};
    let isHeld = false;
    const comes = () => {
      log.push(said(`n${log.length}`, text));
      letGo();
    };
    await answerWith(one, log, () => {
      isHeld = true;
      return new Promise((go) => (letGo = go));
    });
    await resizeWindow(one, ...STRIP);
    await one.locator('mc-tile', { hasText: title }).first().waitFor();
    const opening = setInterval(() => letGo(), 50);
    await open(one, title);
    clearInterval(opening);
    const toEnd = async () => {
      await scrollerOf(one).focus();
      await one.keyboard.press('End');
      await one.waitForFunction(isAtEnd);
      await one.waitForTimeout(400);
    };
    const held = async () => {
      isHeld = false;
      letGo();
      while (!isHeld) await one.waitForTimeout(20);
    };
    for (const ms of [0, 15, 30, 60, 100, 150]) {
      await toEnd();
      await held();
      const from = await place(one);
      const what = `after ${ms} ms something new came`;
      if (one === tab) {
        await one.keyboard.press('Home');
        await one.waitForTimeout(ms);
        comes();
        await one
          .waitForFunction(
            () => document.querySelector('.session-scroll').scrollTop === 0,
            null,
            { timeout: 5000 }
          )
          .catch(() => {});
        assert.equal((await place(one)).at, 0, `Home, and ${what}`);
      } else {
        const finger = await fingerOf(one);
        await finger('touchStart', 200);
        for (const y of [230, 330, 430, 530, 630]) {
          await finger('touchMove', y);
          if (y === 230) {
            await one.waitForTimeout(ms);
            comes();
          }
          await one.waitForTimeout(20);
        }
        await finger('touchEnd');
        await one.waitForTimeout(600);
        const by = from.at - (await place(one)).at;
        assert.ok(by > 350, `a finger moved the text by ${by}, and ${what}`);
      }
      await one.getByText('New below').waitFor();
    }
    // Who is at the end and does not move goes with what comes.
    await toEnd();
    await held();
    comes();
    await one.waitForFunction(
      (n) =>
        document.querySelectorAll('.session-row.is-said').length === n &&
        document.querySelector('.session-new') === null,
      log.length - 1
    );
    await one.waitForFunction(isAtEnd);
    letGo();
    await one.unroute(/\/api\/session-conversation/);
    await one.getByRole('button', { name: 'Close' }).click();
  }
}

/** Another width gives every line another length, and the reader is at the same paragraph. */
async function checkOtherWidth(tab) {
  await resizeWindow(tab, ...STRIP);
  await open(tab, 'Tables overflow the page');
  await tab.mouse.move(1200, 450);
  await tab.mouse.wheel(0, 4000);
  await tab.waitForFunction(
    () => document.querySelector('.session-scroll').scrollTop > 3900
  );
  await settle(tab);
  const top = () =>
    tab.evaluate(() => {
      const view = document
        .querySelector('.session-scroll')
        .getBoundingClientRect();
      // The first one that begins on the screen.
      return [...document.querySelectorAll('.message > *')].findIndex(
        (one) => one.getBoundingClientRect().top >= view.top
      );
    });
  const before = await top();
  assert.ok(before > 5, 'somewhere in the middle');
  // In the narrow ones the same text has twice as many lines.
  for (const [width, height] of [[640, 700], [960, 480], STRIP]) {
    await resizeWindow(tab, width, height);
    await settle(tab);
    const now = await top();
    assert.ok(
      Math.abs(now - before) <= 2,
      `in ${width} × ${height} the part ${now} is at the top, and it was ${before}`
    );
  }
  await close(tab);
  // Somebody who has not moved yet sees all that waits there too.
  await open(tab, 'Empty states for search');
  await tab.getByRole('button', { name: 'Whole window' }).click();
  await settle(tab);
  for (const part of ['.session-wait', '.session-tail'])
    assert.ok(await isOnScreen(tab, part), `${part} in the whole window`);
  await close(tab);
}

/** Runs in the page: the line under this point, and where it is. */
function lineAt([x, y]) {
  const row = document.elementFromPoint(x, y).closest('[data-entry]');
  window.heldRow = row;
  return row.getBoundingClientRect().top;
}
const heldNow = () =>
  window.heldRow.isConnected
    ? window.heldRow.getBoundingClientRect().top
    : 'it is gone';

async function checkPlaces(tab) {
  await resizeWindow(tab, ...STRIP);
  await open(tab, 'Metrics for the queue');
  await tab.getByRole('radio', { name: 'Conversation' }).click();
  await settle(tab);
  const rows = () => tab.locator('.session-row').count();
  const before = await rows();
  for (const share of [0.5, 0]) {
    if (!(await tab.getByRole('button', { name: 'Show earlier' }).count()))
      break;
    await scrollerOf(tab).evaluate((one, at) => {
      one.scrollTop = one.scrollHeight * at;
    }, share);
    await settle(tab);
    const point = [1200, 450];
    const top = await tab.evaluate(lineAt, point);
    const count = await rows();
    // As a key of an assistant does it: the button is not on the screen in the middle of the text.
    await tab
      .getByRole('button', { name: 'Show earlier' })
      .evaluate((one) => one.click());
    await tab.waitForFunction(
      (n) => document.querySelectorAll('.session-row').length > n,
      count
    );
    await settle(tab);
    const now = await tab.evaluate(heldNow);
    assert.ok(
      Math.abs(now - top) <= 1,
      `the line under the finger was at ${top}, and is at ${now}`
    );
  }
  assert.ok((await rows()) > before, 'there are older ones');
  await close(tab);

  const log = [
    said('a', 'Go on.', 'user'),
    said('b', 'A line of the text.\n\n'.repeat(100)),
  ];
  await answerWith(tab, log);
  await open(tab, 'Metrics for the queue');
  // As a reader does it: from then on the view stays where he is.
  await tab.mouse.move(1200, 450);
  await tab.mouse.wheel(0, 900);
  await tab.waitForFunction(
    () => document.querySelector('.session-scroll').scrollTop >= 900
  );
  await settle(tab);
  const { at } = await place(tab);
  log.push(said('c', 'This is new.'));
  await tab.getByText('New below').waitFor();
  assert.equal((await place(tab)).at, at, 'nothing moved for the reader');
  await tab.getByRole('button', { name: 'To the end' }).click();
  await settle(tab);
  assert.ok((await place(tab)).isAtEnd);
  assert.equal(await tab.getByText('New below').count(), 0);
  log.push(said('d', 'This is newer.'));
  await tab.getByText('This is newer.').waitFor();
  await settle(tab);
  assert.ok((await place(tab)).isAtEnd, 'the view follows the end');
  await close(tab);
  await answerAsBefore(tab);
}

async function checkHostile(tab) {
  const asked = [];
  const note = (request) => asked.push(request.url());
  tab.on('request', note);
  await resizeWindow(tab, ...STRIP);
  await open(tab, 'Themes that people have sent');
  await tab.getByRole('radio', { name: 'Conversation' }).click();
  await tab.getByText('The last one is nothing but').waitFor();
  const found = await tab.evaluate(() => {
    const view = document.querySelector('.session-main');
    return {
      named: document.querySelectorAll('#named-by-a-text').length,
      foreign: view.querySelectorAll(
        'script, img, iframe, style, a, object, embed, form, input, link, b'
      ).length,
      controls: view.querySelectorAll('.message :is(button, [tabindex])')
        .length,
      most: Math.max(
        ...[...view.querySelectorAll('.message')].map(
          (one) => one.querySelectorAll('*').length
        )
      ),
      title: document.title,
    };
  });
  assert.deepEqual(
    { ...found, most: found.most > 1500 && found.most <= 2000 },
    {
      named: 0,
      foreign: 0,
      controls: 0,
      most: true,
      title: 'm-control demo',
    },
    `the hostile conversation: ${JSON.stringify(found)}`
  );
  const address = await tab.evaluate('location.href');
  for (const text of ['Press here', 'the documentation', '[ Allow ]'])
    await tab.getByText(text).first().click();
  assert.equal(await tab.evaluate('location.href'), address);
  assert.equal(await tab.locator('mc-session').count(), 1);
  await close(tab);
  tab.off('request', note);
  const { host } = new URL(address);
  assert.deepEqual(
    asked.filter((url) => new URL(url).host !== host),
    [],
    'requests to another host'
  );
}

async function checkHubGone(tab, { hub, start }) {
  await resizeWindow(tab, ...STRIP);
  await open(tab, 'Crash on cold start');
  const text = await tab.locator('.session-main').innerText();
  hub('stop', '--demo');
  const says = tab.getByText(/^The hub has not answered since \d\d:\d\d\.$/);
  await says.waitFor();
  assert.equal(await tab.locator('.session-main').innerText(), text);
  assert.equal(await tab.locator('mc-session [data-surface]').count(), 0);
  await start();
  await says.waitFor({ state: 'detached' });
  assert.equal(await tab.locator('.session-main').innerText(), text);
  await close(tab);
}

/** Every session on this page gets these names, on the way from the hub. */
const renameAll = (tab) =>
  tab.routeWebSocket(/\/api\/stream/, (page) => {
    const server = page.connectToServer();
    page.onMessage((message) => server.send(message));
    server.onMessage((text) => {
      const message = JSON.parse(text);
      message.sessions = message.sessions?.map((one) => ({ ...one, ...NAMES }));
      if (message.topic === 'sessions' && message.entity)
        Object.assign(message.entity, NAMES);
      page.send(JSON.stringify(message));
    });
  });

export async function checkSession({
  hub,
  stateDir,
  newContext,
  openTab,
  openFile,
}) {
  /** One frame that stays: the scene begins again after its last one, and then each log is another one. */
  const start = async () => {
    hub('start', '--demo=open-session');
    const { outcome } = await showDemo(join(stateDir, 'demo'), {
      scene: 'open-session',
      frame: 0,
    });
    assert.equal(outcome, 'shown');
  };
  hub('stop', '--demo');
  await start();
  const visit = async (options, prepare) => {
    const opened = await openTab(await newContext(options));
    await prepare?.(opened.tab);
    await opened.tab.goto(openFile('--demo'));
    await opened.tab.locator('mc-tile').nth(11).waitFor();
    await opened.tab.evaluate(() => document.fonts.ready);
    return opened;
  };
  const mouse = await visit({ colorScheme: 'dark' });
  const touch = await visit({ colorScheme: 'light', hasTouch: true });
  await checkWindows(mouse.tab);
  await checkInSight(mouse.tab);
  await checkLongAnswer(mouse.tab, touch.tab);
  await checkMoving(mouse.tab, touch.tab);
  await checkRoomToRead(mouse.tab);
  await checkPlaces(mouse.tab);
  await checkOtherWidth(mouse.tab);
  await checkHostile(mouse.tab);
  for (const { tab, reports } of [mouse, touch]) {
    assert.deepEqual(reports, [], 'an open session: the browser reports');
    if (tab !== mouse.tab) await tab.context().close();
  }
  const long = await visit({}, renameAll);
  await checkNames(long.tab);
  assert.deepEqual(long.reports, [], 'long names: the browser reports');
  await long.tab.context().close();
  // A hub that is gone is in what the browser reports.
  await checkHubGone(mouse.tab, { hub, start });
  await mouse.tab.context().close();
  // As it was, for who comes next.
  hub('stop', '--demo');
  hub('start', '--demo=twenty');
}
