// The settings of the page, for smoke-page.mjs: what only a real browser with the built page can show.
//
//   1. Each section in every window of WINDOWS: nothing cut, too small or outside of its part. In all
//      fonts in the narrowest windows and in Atkinson elsewhere, and Appearance in Barlow with High contrast.
//      Only the page of a section scrolls, and in the two lowest windows the list of the sections.
//   2. In a low window the page of a section scrolls by keyboard, wheel and finger, down to its last line.
//   3. A theme, a font and motion by touch, mouse and keyboard: at once, in the other window of that browser,
//      in no other browser, and from the first frame of a page that is loaded. That nothing moves is in
//      smoke-page-tiles.mjs, where something does.
//   4. A font whose files do not come is not shown, and no text goes meanwhile: looked at in every frame,
//      while the files hang, while only some of them come, and while the hub is stopped. A page that was
//      loaded without the files of its font gets them later by itself.
//   5. Every key of the list does what its line says, and where the focus goes.
//
// What the page has to do in a certain time is measured in the page (isInAll). Every other step may take as long
// as a slow machine needs, up to LIMIT: that it takes long there says nothing about the page.
//
// The files of a font hang in the browser and not in a frozen hub, because Windows cannot freeze one.

import assert from 'node:assert/strict';
import { LIMIT } from './chrome.mjs';
import {
  WINDOWS,
  checkWindow,
  groundOf,
  recordFrames,
  resizeWindow,
} from './smoke-page-shell.mjs';

const FONTS = ['barlow', 'sofia', 'inter', 'atkinson', 'iosevka', 'system'];
/** As `pnpm look`: the font of the system has its width for Segoe UI, and is any font on another system. */
const JUDGED = FONTS.filter(
  (font) => font !== 'system' || process.platform === 'win32'
);
const THEMES = ['panel', 'signal', 'pine', 'plum', 'harbour', 'contrast'];
const SECTIONS = ['alerts', 'appearance', 'keyboard', 'about'];
/** The family of the font that is chosen by hand. */
const ATKINSON = 'Atkinson Hyperlegible Next';
const NARROW = 640;
/** How wide the three screens of the design are. */
const THE_SCREENS = [2560, 1920, 3440];
/** What the browser says by itself while a file does not come, or nobody is at the port of the hub. */
const NOT_THERE = /ERR_|Failed to load resource|WebSocket connection to/;
/** "At once", in every window of a browser. */
const AT_ONCE_MS = 1000;
/** The font of a screen is there so long after the hub answers (openspec/specs/dashboard). */
const FONT_MS = 10_000;
/** Longer than Chrome shows no text for a font that it waits for. */
const HANG_MS = 3500;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const goTo = (tab, place) =>
  tab.evaluate((to) => (location.hash = `#/${to}`), place);
const section = async (tab, name) => {
  await goTo(tab, `settings/${name}`);
  await tab.locator(`mc-${name}-page`).waitFor();
};
/** It goes there a moment after the place is shown. */
const hasFocus = (tab, name) =>
  tab.waitForFunction(
    (is) => document.activeElement.textContent.trim() === is,
    name
  );
const radio = (tab, group, name) =>
  tab.getByRole('radiogroup', { name: group }).getByRole('radio', { name });

/** As another window of this browser does it. Without a font: the one of a page without a choice. */
export async function setLook(tab, look) {
  await tab.evaluate((entry) => {
    localStorage['m-control.appearance'] = JSON.stringify(entry);
    dispatchEvent(new StorageEvent('storage', { key: 'm-control.appearance' }));
  }, look);
  const { font = 'barlow' } = look;
  await tab.waitForFunction(
    (is) => (document.documentElement.dataset.font ?? 'barlow') === is,
    font
  );
}

/** Also in a tab that is behind another one: Chrome gives that one hardly a frame. */
const until = (tab, isIt) =>
  tab.waitForFunction(isIt, null, { polling: 20, timeout: LIMIT });

/** Runs in the page: what the general check of a window does not see. */
function lookAtSection() {
  const faults = [];
  const boxOf = (one) => one.getBoundingClientRect();
  const isIn = (one, part) =>
    boxOf(one).top >= boxOf(part).top - 0.5 &&
    boxOf(one).bottom <= boxOf(part).bottom + 0.5;
  const list = document.querySelector('.sections-list');
  const open = list.querySelectorAll('[aria-current=page]');
  if (open.length !== 1 || !isIn(open[0], list))
    faults.push('the open section is not in view');
  const close = boxOf(document.querySelector('.sections > .btn'));
  if (close.bottom > innerHeight || close.top < boxOf(list).bottom - 0.5)
    faults.push('"Close" is not in view');
  const page = document.querySelector('.page');
  const ground = getComputedStyle(page).backgroundColor;
  for (const one of page.querySelectorAll('.step *, .limits-scale *')) {
    if (boxOf(one).right > boxOf(one.closest('.limits')).right + 0.5)
      faults.push(`${one.textContent.trim()}: outside of its row`);
  }
  const [zero, alert, takeover] = page.querySelectorAll('.limits-scale *');
  if (
    zero &&
    (boxOf(zero).right > boxOf(alert).left ||
      boxOf(alert).right > boxOf(takeover).left)
  )
    faults.push('the words below the bar touch');
  for (const one of page.querySelectorAll('.pick')) {
    const name = one.textContent.trim();
    const line = /rgba?\([^)]*\)/.exec(getComputedStyle(one).boxShadow)?.[0];
    if (!line || line === ground || /^rgba.*, 0\)$/.test(line))
      faults.push(`${name}: no line around it`);
    if (boxOf(one).right > boxOf(page).right)
      faults.push(`${name}: outside of its page`);
  }
  const check = page.querySelector('.theme-check');
  if (check) {
    const range = document.createRange();
    range.selectNodeContents(check.parentElement.querySelector('.theme-name'));
    if (boxOf(check).bottom > boxOf(range).top)
      faults.push('the check of the theme touches its name');
    const [inside, tile] = [boxOf(check), boxOf(check.parentElement)];
    if (inside.right > tile.right || inside.top < tile.top)
      faults.push('the check of the theme is outside of its tile');
  }
  return faults;
}

async function checkSections({ openTab, newContext, openFile, shots }) {
  for (const colorScheme of ['dark', 'light']) {
    const isFirst = colorScheme === 'dark';
    const context = await newContext({
      colorScheme,
      hasTouch: !isFirst,
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    const { tab, reports } = await openTab(context);
    await tab.goto(openFile());
    await tab.getByText('This browser is signed in.').waitFor();
    // The longest value that can be chosen.
    await section(tab, 'alerts');
    const more = tab.locator('mc-stepper').last().getByRole('button').last();
    await more.evaluate((one) => {
      for (let minutes = 30; minutes < 120; minutes += 5) one.click();
    });
    await tab.getByText('120 min').waitFor();
    // Each font is there once, so that no picture is of another one.
    for (const font of FONTS) await setLook(tab, { font });
    const look = async (window, name, looks, rings = false) => {
      const [width, height] = window;
      const what = [`${width}x${height}`, colorScheme, name, looks]
        .flatMap((one) => (typeof one === 'string' ? one : Object.values(one)))
        .join('-');
      await setLook(tab, looks);
      await section(tab, name);
      await checkWindow(tab, window, what, {
        shots,
        name: what,
        mayScroll: ['page', ...(height <= 300 ? ['sections-list'] : [])],
        rings,
      });
      assert.deepEqual(await tab.evaluate(lookAtSection), [], what);
    };
    for (const window of WINDOWS) {
      const fonts = window[0] === NARROW ? JUDGED : isFirst ? ['atkinson'] : [];
      // Touch makes the controls larger, and that matters where there is the least room.
      const isAll = isFirst || window[1] === 240;
      if (isAll)
        for (const font of fonts)
          for (const name of SECTIONS)
            await look(window, name, { font }, font === fonts[0]);
      if (isFirst || window[0] === NARROW || THE_SCREENS.includes(window[0]))
        await look(window, 'appearance', { theme: 'contrast' });
    }
    // Each theme has other lines, and none has another size.
    for (const theme of THEMES) {
      await setLook(tab, { theme });
      assert.deepEqual(await tab.evaluate(lookAtSection), [], theme);
    }
    assert.deepEqual(reports, [], 'the sections: the browser reports');
    await context.close();
  }
}

/** Runs in the page: where it is after the last key. The browser scrolls it with the next frame. */
const placeOfPage = async () => {
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  const page = document.querySelector('.page');
  const { activeElement } = document;
  const isIn = (one) =>
    one.getBoundingClientRect().top >= page.getBoundingClientRect().top &&
    one.getBoundingClientRect().bottom <= page.getBoundingClientRect().bottom;
  const last = page.querySelector('.cols') ?? page.lastElementChild;
  return {
    at: page.scrollTop,
    isScrolling: page.scrollHeight > page.clientHeight,
    isAtEnd:
      last.getBoundingClientRect().bottom <=
      page.getBoundingClientRect().bottom,
    hasFocus: activeElement === page,
    focus:
      (activeElement.closest('[role=group]')?.ariaLabel ?? '') +
      (activeElement.ariaLabel ?? activeElement.textContent),
    isWhole: page.contains(activeElement) && isIn(activeElement),
  };
};

async function checkScrolling({ newContext, openTab, openFile }) {
  const context = await newContext({ hasTouch: true });
  const { tab, reports } = await openTab(context);
  // It also puts a line below the last control.
  await tab.emulateMedia({ reducedMotion: 'reduce' });
  await tab.goto(openFile());
  await tab.getByText('This browser is signed in.').waitFor();
  await setLook(tab, { font: 'atkinson' });
  const cdp = await context.newCDPSession(tab);
  const reach = async (isIt, act, what, isByKey = false) => {
    let place = await tab.evaluate(placeOfPage);
    for (let i = 0; i < 80; i++) {
      if (isIt(place)) return;
      await act();
      const next = await tab.evaluate(placeOfPage);
      // It scrolls beyond the first and the last control, and they may leave the view then.
      if (isByKey && next.focus !== place.focus)
        assert.ok(next.isWhole, `${what}: ${next.focus} is not whole`);
      place = next;
    }
    assert.fail(`${what}: ${JSON.stringify(place)}`);
  };
  const isAtEnd = (place) => place.isAtEnd;
  const isAtStart = (place) => place.at === 0;
  let withText = 0;
  for (const [width, height] of [
    [844, 300],
    [640, 240],
  ])
    for (const name of SECTIONS) {
      const what = `${name} in ${width} × ${height}`;
      await goTo(tab, '');
      await tab.locator('mc-board').waitFor();
      await resizeWindow(tab, width, height);
      // By the keyboard alone, from the board on.
      await tab.getByRole('link', { name: 'Settings' }).focus();
      await tab.keyboard.press('Enter');
      await hasFocus(tab, 'Alerts');
      for (let i = SECTIONS.indexOf(name); i > 0; i--)
        await tab.keyboard.press('ArrowDown');
      await tab.keyboard.press('Enter');
      await tab.locator(`mc-${name}-page`).waitFor();
      await tab.locator('.sections a[aria-current=page]:focus').waitFor();
      const { isScrolling } = await tab.evaluate(placeOfPage);
      if (name !== 'keyboard' || height === 240) assert.ok(isScrolling, what);
      if (!isScrolling) continue;
      assert.equal((await tab.evaluate(placeOfPage)).isAtEnd, false, what);
      await tab.keyboard.press('ArrowRight');
      const press = (key) => () => tab.keyboard.press(key);
      if (name === 'keyboard' || name === 'about') {
        withText++;
        assert.ok((await tab.evaluate(placeOfPage)).hasFocus, what);
      }
      await reach(isAtEnd, press('ArrowDown'), `${what}, down`, true);
      await reach(isAtStart, press('ArrowUp'), `${what}, up`, true);

      const { x, y, width: w } = await tab.locator('.page').boundingBox();
      await tab.mouse.move(x + w / 2, y + 100);
      await reach(isAtEnd, () => tab.mouse.wheel(0, 200), `${what}, wheel`);
      await tab.locator('.page').evaluate((page) => (page.scrollTop = 0));
      const touch = (type, dy) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints:
            dy === undefined ? [] : [{ x: x + w / 2, y: y + 200 - dy }],
        });
      const swipe = async () => {
        await touch('touchStart', 0);
        for (const dy of [40, 80, 120, 160]) await touch('touchMove', dy);
        await touch('touchEnd');
      };
      await reach(isAtEnd, swipe, `${what}, a finger`);
      assert.equal(
        await tab.evaluate(() => document.documentElement.scrollTop),
        0
      );
    }
  assert.equal(withText, 3);
  assert.deepEqual(reports, [], 'the scrolling: the browser reports');
  await context.close();
}

/**
 * Runs in the page, before anything else: when somebody chose something last, when each part of the look changed, and
 * when the last file of each font came.
 */
function recordChoices() {
  window.changedAt_ = {};
  window.filesAt_ = {};
  const { load } = FontFace.prototype;
  FontFace.prototype.load = function () {
    const loading = load.call(this);
    // Before the page hears of it. A file that fails is a matter of the page.
    loading.then(
      () => (window.filesAt_[this.family.replaceAll('"', '')] = Date.now()),
      () => undefined
    );
    return loading;
  };
  for (const type of ['click', 'keydown'])
    addEventListener(type, () => (window.chosenAt_ = Date.now()), true);
  new MutationObserver((changes) => {
    for (const { attributeName } of changes)
      window.changedAt_[attributeName] = Date.now();
  }).observe(document, {
    subtree: true,
    attributeFilter: ['data-theme', 'data-motion', 'data-font'],
  });
}

/**
 * What was chosen last in the first of these tabs is in all of them, and was there at once. A font needs its files: with
 * `family`, the time counts in each window from the moment when that one has all of them. That the font is not shown
 * earlier is in checkFontOnItsWay.
 */
async function isInAll(tabs, attribute, value, family) {
  for (const tab of tabs)
    await tab.locator(`html[${attribute}=${value}]`).waitFor();
  const chosenAt = await tabs[0].evaluate(() => window.chosenAt_);
  for (const tab of tabs) {
    const changedAt = await tab.evaluate(
      (one) => window.changedAt_[one],
      attribute
    );
    let from = chosenAt;
    if (family) {
      const filesAt = await tab.evaluate((one) => window.filesAt_[one], family);
      assert.ok(filesAt, `no file of ${family} has come`);
      from = Math.max(chosenAt, filesAt);
    }
    const took = changedAt - from;
    assert.ok(
      took >= 0 && took <= AT_ONCE_MS,
      `${attribute}=${value} came ${took} ms after ${family ? 'its last file' : 'the choice'}`
    );
  }
}

async function checkChoices({ address, newContext, openTab }) {
  const context = await newContext({ hasTouch: true, colorScheme: 'dark' });
  await context.addInitScript(recordFrames);
  await context.addInitScript(recordChoices);
  const { tab, reports } = await openTab(context);
  const other = await openTab(context);
  const stranger = await openTab(await newContext({ colorScheme: 'dark' }));
  await tab.goto(address);
  await other.tab.goto(address);
  await stranger.tab.goto(address);
  const before = await groundOf(tab);

  // Chrome gives a tab behind another one hardly a frame, and a tap waits for some.
  await tab.bringToFront();
  await tab.getByRole('link', { name: 'Settings' }).tap();
  await tab.getByRole('link', { name: 'Appearance' }).tap();
  await radio(tab, 'Theme', 'Pine').tap();
  await isInAll([tab, other.tab], 'data-theme', 'pine');
  const pine = await groundOf(tab);
  assert.notEqual(pine, before);
  assert.equal(await groundOf(other.tab), pine);
  assert.equal(
    await tab.evaluate(
      () => document.querySelector('meta[name=theme-color]').content
    ),
    pine
  );
  await radio(tab, 'Font', 'Atkinson').click();
  await isInAll([tab, other.tab], 'data-font', 'atkinson', ATKINSON);
  await radio(tab, 'Motion', 'Full').focus();
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await radio(tab, 'Motion', 'Reduced')
    .and(tab.locator('[aria-checked=true]'))
    .waitFor();
  await isInAll([tab, other.tab], 'data-motion', 'reduced');

  await tab.reload();
  await radio(tab, 'Font', 'Atkinson').waitFor();
  const frames = await tab.evaluate(() => window.frames_);
  assert.deepEqual([...new Set(frames)], [pine], 'every frame after a reload');
  assert.deepEqual(
    await tab.evaluate(() => ({ ...document.documentElement.dataset })),
    { layout: 'desktop', theme: 'pine', font: 'atkinson', motion: 'reduced' }
  );
  assert.equal(await groundOf(stranger.tab), before, 'another browser');
  assert.equal(await stranger.tab.locator('html[data-font]').count(), 0);

  // The system asks for less motion, and "Full" says that it is so.
  await radio(tab, 'Motion', 'Full').click();
  await tab.emulateMedia({ reducedMotion: 'reduce' });
  await tab.getByText('The system asks for less motion').waitFor();
  for (const one of [reports, other.reports, stranger.reports])
    assert.deepEqual(one, [], 'the choices: the browser reports');
  await context.close();
  await stranger.tab.context().close();
}

/**
 * Runs in the page, and looks at it in every frame from then on, and between them: how wide its texts are. A text that waits
 * for its font is not drawn and has the width of another font, so each width that is not the one of before
 * or after is a text that was gone, or in a third font.
 */
function watchTexts() {
  // As the name of a session can be. Latin alone does not have these letters.
  const name = document.createElement('p');
  name.textContent = 'Zażółć gęślą jaźń';
  name.className = 'is-watched';
  document.querySelector('.lane-body').append(name);
  const strong = name.cloneNode(true);
  strong.style.fontWeight = '700';
  name.after(strong);
  window.looks_ = [];
  const range = document.createRange();
  const look = () => {
    const texts = document.querySelectorAll(
      '.is-watched, .version, .tab span, .sections h2, .sections a, .page h3, .page h2'
    );
    const widths = [...texts].map((one) => {
      range.selectNodeContents(one);
      return range.getBoundingClientRect().width.toFixed(1);
    });
    const now = widths.join(' ');
    if (window.looks_.at(-1) !== now) window.looks_.push(now);
    window.lookCount_ = (window.lookCount_ ?? 0) + 1;
  };
  window.look_ = look;
  const inEveryFrame = () => {
    look();
    requestAnimationFrame(inEveryFrame);
  };
  inEveryFrame();
  // A tab that is behind another one has hardly a frame.
  setInterval(look, 10);
}

async function checkFontOnItsWay({ address, hub, newContext, openTab }) {
  const context = await newContext({ colorScheme: 'dark' });
  /** What happens to a file: it comes, it hangs until it may come, or it fails. */
  let fateOf = () => 'comes';
  const hanging = [];
  await context.route('**/media/*.woff2', async (route) => {
    const fate = fateOf(route.request().url());
    if (fate === 'fails') return route.abort();
    if (fate === 'hangs')
      await new Promise((resolve) => hanging.push({ route, resolve }));
    return fateOf(route.request().url()) === 'fails'
      ? route.abort()
      : route.continue();
  });
  const setFate = (next) => {
    fateOf = next;
    for (const one of hanging.splice(0)) {
      if (fateOf(one.route.request().url()) === 'hangs') hanging.push(one);
      else one.resolve();
    }
  };
  const tabs = [await openTab(context), await openTab(context)];
  const [{ tab }, { tab: other }] = tabs;
  for (const one of [tab, other]) {
    await one.goto(address);
    await one.getByRole('status').getByText('Not signed in.').waitFor();
    await one.evaluate(() => document.fonts.ready);
  }
  await tab.bringToFront();
  await section(tab, 'keyboard');
  for (const one of [tab, other]) {
    await one.evaluate(watchTexts);
    // Barlow has those letters in files of their own.
    await one.evaluate(() => document.fonts.ready);
    // The two that the styles asked for, and all four once more by the page.
    await until(
      one,
      () =>
        [...document.fonts].filter(
          ({ family, status }) =>
            family.includes('Barlow') && status === 'loaded'
        ).length >= 6
    );
    await one.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
    );
  }
  const forget = () =>
    Promise.all(
      [tab, other].map((one) =>
        one.evaluate(() => {
          // First as it is now: the last look can be of before the last change.
          window.look_();
          window.looks_ = window.looks_.slice(-1);
        })
      )
    );
  /** Or the page does it by itself, in up to five seconds. */
  const askTheHub = async () => {
    for (const one of [tab, other])
      await one.evaluate(() => void dispatchEvent(new Event('online')));
  };
  const looksOf = (one) => one.evaluate(() => window.looks_);
  const isAsBefore = async (what) => {
    for (const one of [tab, other]) {
      assert.equal((await looksOf(one)).length, 1, `${what}: a text changed`);
      assert.equal(
        await one.evaluate(() => document.documentElement.dataset.font),
        undefined,
        what
      );
    }
  };
  const hasChangedOnce = async (font, what) => {
    for (const one of [tab, other])
      await one
        .locator(`html[data-font=${font}]`)
        .waitFor({ timeout: FONT_MS });
    // The texts change with the next look, and then nothing does.
    for (const one of [tab, other])
      await until(one, () => window.looks_.length > 1);
    await pause(200);
    for (const one of [tab, other]) {
      const looks = await looksOf(one);
      assert.equal(looks.length, 2, `${what}: ${looks.join('\n')}`);
    }
  };
  // ----- They hang, all of them. Also the names in the list are there. -----
  setFate(() => 'hangs');
  await section(tab, 'appearance');
  await tab.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
  );
  await forget();
  const names = () =>
    tab.locator('[aria-labelledby=font]').evaluate((list) =>
      [...list.querySelectorAll('button')].map((one) => {
        const range = document.createRange();
        range.selectNodeContents(one.firstChild);
        return [
          one.dataset.font ?? '',
          range.getBoundingClientRect().width.toFixed(1),
        ].join(' ');
      })
    );
  const namesBefore = await names();
  assert.deepEqual(
    namesBefore.map((one) => one.split(' ')[0]),
    ['barlow', '', '', '', '', 'system']
  );
  // Playwright waits for every font before it takes a picture.
  const cdp = await context.newCDPSession(other);
  const { x, y, width, height } = await other.locator('.lane').boundingBox();
  const picture = async () =>
    (
      await cdp.send('Page.captureScreenshot', {
        clip: { x, y, width, height, scale: 1 },
      })
    ).data;
  const pictureBefore = await picture();
  await radio(tab, 'Font', 'Inter Tight').click();
  const end = Date.now() + HANG_MS;
  while (Date.now() < end) {
    assert.ok(pictureBefore === (await picture()), 'the lane has changed');
    await pause(50);
  }
  assert.ok(hanging.length >= 4, `${hanging.length} files hang`);
  await isAsBefore('all files hang');
  assert.deepEqual(await names(), namesBefore);

  // ----- Latin comes, and the rest does not. Then the hub goes away between the two weights. -----
  setFate((url) => (url.includes('latin-ext') ? 'hangs' : 'comes'));
  await pause(250);
  await isAsBefore('the letters of Polish hang');
  setFate((url) => (/inter-tight-700-latin-ext/.test(url) ? 'fails' : 'comes'));
  await pause(250);
  await isAsBefore('one weight has failed');

  // ----- The hub is heard again. -----
  setFate(() => 'comes');
  await askTheHub();
  await hasChangedOnce('inter', 'after the files hung');
  for (const one of [tab, other]) {
    const count = await one.evaluate(() => window.lookCount_);
    assert.ok(count > 200, `it was looked at only ${count} times`);
  }

  // ----- Back to the font that the page was loaded with: it has all of it. -----
  setFate(() => 'hangs');
  await setLook(tab, {});
  await setLook(other, {});
  assert.equal(hanging.length, 0, 'a file is asked for again');
  setFate(() => 'comes');

  // ----- The hub is stopped: the files fail at once. -----
  await forget();
  hub('stop');
  try {
    await askTheHub();
    for (const one of [tab, other])
      await one.getByText('The hub does not answer.').waitFor();
    await radio(tab, 'Font', 'Iosevka').click();
    await pause(500);
    await isAsBefore('the hub is stopped');
  } finally {
    hub('start');
  }
  await askTheHub();
  await hasChangedOnce('iosevka', 'after the hub was stopped');
  for (const { reports } of tabs)
    for (const report of reports) assert.match(report, NOT_THERE);
  await context.close();
}

/** A page that is loaded has no older font to keep. What did not come then comes later, without a reload. */
async function checkFontAtLoad({ address, newContext, openTab }) {
  const context = await newContext();
  let isLost = () => false;
  await context.route('**/media/*.woff2', (route) =>
    isLost(route.request().url()) ? route.abort() : route.continue()
  );
  const { tab, reports } = await openTab(context);
  await tab.goto(address);
  const cdp = await context.newCDPSession(tab);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  /** The fonts that draw the letters of the page, and "another": one that is not of the page. */
  const fontsOf = async () => {
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const all = new Set();
    for (const selector of ['.is-watched', '.is-watched + .is-watched']) {
      const { nodeId } = await cdp.send('DOM.querySelector', {
        nodeId: root.nodeId,
        selector,
      });
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', {
        nodeId,
      });
      for (const { isCustomFont, familyName } of fonts)
        all.add(isCustomFont ? familyName.split(' ')[0] : 'another');
    }
    return [...all].sort().join();
  };
  for (const [font, name, lost] of [
    ['inter', 'Inter', /inter.*latin-ext/],
    ['barlow', 'Barlow', /barlow/],
  ]) {
    await tab.evaluate(
      (entry) => (localStorage['m-control.appearance'] = entry),
      JSON.stringify({ font })
    );
    isLost = (url) => lost.test(url);
    await tab.reload();
    await tab.getByRole('status').getByText('Not signed in.').waitFor();
    await tab.evaluate(watchTexts);
    await pause(100);
    assert.match(await fontsOf(), /another/, `${font}: every file has come`);
    isLost = () => false;
    await tab.evaluate(() => void dispatchEvent(new Event('online')));
    const end = Date.now() + FONT_MS;
    while ((await fontsOf()) !== name) {
      assert.ok(Date.now() < end, `${font}: still ${await fontsOf()}`);
      await pause(20);
    }
  }
  for (const report of reports) assert.match(report, NOT_THERE);
  await context.close();
}

async function checkKeys({ address, newContext, openTab }) {
  const { tab, reports } = await openTab(await newContext());
  await tab.goto(address);
  await tab.getByRole('status').getByText('Not signed in.').waitFor();
  /** The focus is set in the frame after the place is there, and a key that is faster would lose it again. */
  const isOpen = async (component) => {
    await tab.locator(component).waitFor();
    await tab.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => setTimeout(done))
          )
        )
    );
  };
  await tab.keyboard.press('?');
  await isOpen('mc-keyboard-page');
  await hasFocus(tab, 'Keyboard');
  const DOES = {
    Arrows: async () => {
      for (const [key, name] of [
        ['ArrowDown', 'About'],
        ['ArrowUp', 'Keyboard'],
        ['ArrowUp', 'Appearance'],
        ['ArrowRight', 'Panel'],
      ]) {
        // So that there is something on the right.
        if (key === 'ArrowRight') await tab.keyboard.press('Enter');
        if (key === 'ArrowRight') await isOpen('mc-appearance-page');
        await tab.keyboard.press(key);
        await hasFocus(tab, name);
      }
      await tab.keyboard.press('ArrowLeft');
      assert.ok(await tab.locator('.sections a:focus').count(), 'ArrowLeft');
    },
    Enter: async () => {
      await radio(tab, 'Theme', 'Panel').focus();
      await tab.keyboard.press('ArrowRight');
      await tab.keyboard.press('Enter');
      await tab.locator('html[data-theme=signal]').waitFor();
    },
    Esc: async () => {
      await tab.keyboard.press('Escape');
      await isOpen('mc-board');
      await hasFocus(tab, 'Settings');
      await tab.keyboard.press('Enter');
      await isOpen('mc-settings');
      await hasFocus(tab, 'Alerts');
    },
    '?': async () => {
      await section(tab, 'appearance');
      await hasFocus(tab, 'Appearance');
      await radio(tab, 'Theme', 'Pine').focus();
      await tab.keyboard.press('?');
      await isOpen('mc-keyboard-page');
      await hasFocus(tab, 'Keyboard');
    },
  };
  assert.deepEqual(
    await tab.locator('.keys dt').allInnerTexts(),
    Object.keys(DOES)
  );
  for (const does of Object.values(DOES)) await does();

  // In a small window the page of the section is below, and a control of the bar is nearer.
  await resizeWindow(tab, 640, 480);
  await section(tab, 'appearance');
  await hasFocus(tab, 'Appearance');
  await tab.keyboard.press('ArrowRight');
  assert.ok(await tab.locator('.page :focus').count(), 'into the page');
  // The bar goes, and comes back.
  const toSettings = tab.getByRole('link', { name: 'Settings' });
  await toSettings.focus();
  for (const [width, height] of [
    [2560, 720],
    [1920, 1080],
  ]) {
    await resizeWindow(tab, width, height);
    await tab.waitForFunction(() =>
      document.activeElement.matches(':is(.bar, .lane-foot) .btn')
    );
  }

  // Three sections later, one step back leads to the board.
  await section(tab, 'keyboard');
  await tab.getByRole('link', { name: 'Close' }).click();
  await isOpen('mc-board');
  await hasFocus(tab, 'Settings');
  await tab.getByRole('link', { name: 'Settings' }).click();
  for (const name of ['Keyboard', 'About', 'Appearance'])
    await tab
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('link', { name })
      .click();
  await tab.goBack();
  await isOpen('mc-board');
  await hasFocus(tab, 'Settings');
  await tab.keyboard.press('Enter');
  await isOpen('mc-settings');
  await tab.getByRole('link', { name: 'Agents' }).focus();
  await tab.keyboard.press('Enter');
  await isOpen('mc-board');
  await hasFocus(tab, 'Agents');
  assert.deepEqual(reports, [], 'the keys: the browser reports');
  await tab.context().close();
}

export async function checkSettings(use) {
  await checkKeys(use);
  await checkChoices(use);
  await checkScrolling(use);
  await checkFontOnItsWay(use);
  await checkFontAtLoad(use);
  await checkSections(use);
}
