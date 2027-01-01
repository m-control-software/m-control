// The page of a demo hub, for smoke-page.mjs: nobody may take a made-up session for a real one. So the
// label and the frame are looked for in the picture that Chrome draws, and not only in the page.
//
//   1. In every window of WINDOWS, dark and light, before and after the sign-in, over the settings and
//      an opened notice, and while the hub does not answer: the label is there, and so is the frame.
//      Nothing else on the page has another place than on the page of the real hub.
//   2. The page of the real hub has neither, while the demo runs next to it.
//   3. A page that nobody has told that it is one, as behind a dev server, shows them with the first
//      message of the stream.
//   4. Its commands are those of the demo, and its sessions are there.
//   5. Chrome would install it under another name than the page of the real hub. Its tab has that name too,
//      from the first moment and after the page has gone through its places.
//   6. No key leads out of an opened notice, but the one that closes it.

import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  WINDOWS,
  checkWindow,
  keepOldCredential,
  resizeWindow,
} from './smoke-page-shell.mjs';

/** For what is over the page of every window anyway: each layout, a low one, and one higher than wide. */
const FEW = WINDOWS.filter(([width]) =>
  [2560, 844, 640, 1920, 3440].includes(width)
);
const FIRST = 'not signed in';
/** Of its app and of its tab. */
const DEMO_NAME = 'm-control demo';

/** The page is signed in, and shows what the demo has. */
const waitForTiles = (tab, count) =>
  tab.waitForFunction(
    (n) => document.querySelectorAll('mc-board mc-tile').length === n,
    count
  );

/** Runs in an empty page: what colour a picture has in the middle of each of its edges. */
async function edgesOf(png) {
  const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes]));
  const { width, height } = image;
  const canvas = new OffscreenCanvas(width, height).getContext('2d');
  canvas.drawImage(image, 0, 0);
  const at = (x, y) =>
    `rgb(${[...canvas.getImageData(x, y, 1, 1).data].slice(0, 3).join(', ')})`;
  const [middle, centre] = [width >> 1, height >> 1];
  return [
    at(middle, 1),
    at(width - 2, centre),
    at(middle, height - 2),
    at(1, centre),
    at(1, 1),
    at(width - 2, height - 2),
  ];
}

/** Runs in the page: the label, the colour of the frame, and where everything else is. */
function lookAt() {
  const shell = document.querySelector('mc-shell');
  const label = shell.querySelector('.demo-label');
  const box = label?.getBoundingClientRect();
  const isSeen =
    box !== undefined &&
    [box.left + 2, box.right - 2].every(
      (x) => document.elementFromPoint(x, box.top + box.height / 2) === label
    ) &&
    box.left >= 0 &&
    box.right <= innerWidth &&
    box.top >= 0 &&
    box.bottom <= innerHeight;
  const probe = document.createElement('i');
  probe.style.color = 'var(--c-plate)';
  shell.append(probe);
  const frame = getComputedStyle(probe).color;
  probe.remove();
  const places = {};
  for (const name of [
    '.bar',
    '.logo',
    '.version',
    '.tabs',
    '.clock',
    'a.btn',
    '.lane',
    '.lane-body',
    '.lane-foot',
    '.place',
  ]) {
    const { x, y, width, height } =
      shell.querySelector(name)?.getBoundingClientRect() ?? {};
    places[name] = [x, y, width, height];
  }
  return { label: label?.innerText, isSeen, frame, places };
}

export async function checkDemo({
  address,
  hub,
  newContext,
  openTab,
  openFile,
  stateDir,
  shots,
}) {
  if (shots) mkdirSync(shots, { recursive: true });
  // Not the scene that plays: this one has as many sessions all the time.
  const start = () =>
    /http:\/\/127\.0\.0\.1:\d+/.exec(hub('start', '--demo=twenty'))[0];
  const demo = start();
  assert.notEqual(demo, address);
  const eye = (await openTab(await newContext())).tab;

  /** What there is of a demo on this page, by what Chrome has drawn. */
  const look = async (tab) => {
    const png = await tab.screenshot({ animations: 'disabled' });
    const edges = await eye.evaluate(edgesOf, png.toString('base64'));
    const seen = await tab.evaluate(lookAt);
    return {
      ...seen,
      isFramed: edges.every((edge) => edge === seen.frame),
      edges,
    };
  };
  const isDemo = async (tab, what) => {
    const seen = await look(tab);
    assert.equal(seen.label, 'DEMO', what);
    assert.ok(seen.isSeen, `${what}: the label is covered, or outside`);
    assert.ok(seen.isFramed, `${what}: the frame is ${seen.edges.join(' ')}`);
    return seen;
  };
  const isReal = async (tab, what) => {
    const seen = await look(tab);
    assert.equal(seen.label, undefined, what);
    assert.ok(!seen.edges.includes(seen.frame), `${what}: it has a frame`);
    return seen;
  };

  for (const colorScheme of ['dark', 'light']) {
    const context = await newContext({
      colorScheme,
      hasTouch: colorScheme === 'light',
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    // What it says to somebody who was signed in is the longest.
    await context.addInitScript(keepOldCredential);
    const { tab, reports } = await openTab(context);
    const real = await openTab(context);
    for (const one of [tab, real.tab])
      await one.clock.setFixedTime(new Date('2026-12-30T12:48:00Z'));
    await real.tab.goto(address);
    await tab.goto(demo);
    const status = tab.getByRole('status');
    await status.getByText('mctl hub open --demo').waitFor();
    await status.getByText('mctl hub status --demo').waitFor();
    await real.tab.getByText('mctl hub open', { exact: true }).waitFor();
    assert.equal(await tab.title(), DEMO_NAME);
    assert.equal(await real.tab.title(), 'm-control');
    for (const one of [tab, real.tab])
      await one.evaluate(() => document.fonts.ready);

    const inEveryWindow = async (state, { isOver = false } = {}) => {
      for (const window of state === FIRST ? WINDOWS : FEW) {
        const [width, height] = window;
        const what = `demo ${width}x${height} ${colorScheme} ${state}`;
        await checkWindow(tab, window.slice(0, 3), what, {
          shots,
          name: what,
          isOver,
          // The rest is on the page of the real hub too.
          rings: colorScheme === 'dark' && /^(signed in|notice)$/.test(state),
        });
        const { places } = await isDemo(tab, what);
        if (state !== FIRST) continue;
        await resizeWindow(real.tab, width, height);
        await real.tab.locator(`html[data-layout=${window[2]}]`).waitFor();
        const seen = await isReal(real.tab, what);
        assert.deepEqual(places, seen.places, `${what}: something has moved`);
      }
    };
    await inEveryWindow(FIRST);
    await tab.goto(openFile('--demo'));
    await waitForTiles(tab, 20);
    await inEveryWindow('signed in');
    // The rest is the same frame and the same label in other colours.
    if (colorScheme === 'light') {
      assert.deepEqual([...reports, ...real.reports], []);
      await context.close();
      continue;
    }
    await tab.evaluate(() => (location.hash = '#/settings/appearance'));
    await tab.locator('mc-settings').waitFor();
    await inEveryWindow('settings');
    assert.equal(await tab.title(), DEMO_NAME, 'signed in, in the settings');
    assert.deepEqual(reports, [], 'the demo: the browser reports');
    assert.deepEqual(real.reports, []);

    await tab.evaluate(() => (location.hash = '#/'));
    hub('stop', '--demo');
    await tab.getByText('The hub does not answer.').waitFor();
    await tab.locator('mc-hub-gone code', { hasText: '--demo' }).waitFor();
    await inEveryWindow('gone');
    writeFileSync(join(stateDir, 'demo', 'hub.db'), 'damaged'.repeat(1000));
    assert.equal(start(), demo);
    await tab.getByRole('button', { name: 'began an empty store' }).click();
    const dialog = tab.getByRole('dialog');
    await dialog.getByText('mctl hub status --demo').waitFor();
    await inEveryWindow('notice', { isOver: true });
    // "Settings" is above it on a desktop, and beside it on a strip.
    for (const [width, height] of [
      [1920, 1080],
      [2560, 720],
    ]) {
      await resizeWindow(tab, width, height);
      for (const key of ['Up', 'Right', 'Down', 'Left', 'Up'])
        await tab.keyboard.press(`Arrow${key}`);
      await tab.keyboard.press('?');
      assert.ok(await dialog.locator(':focus').count(), 'keys under a notice');
      assert.equal(await tab.evaluate(() => location.hash), '#/');
    }
    await context.close();
  }

  // ----- 3. A page that nobody has told -----
  const { tab, reports } = await openTab(await newContext());
  // Before the page reads it. A page that Playwright answers itself may not talk to this machine.
  await tab.addInitScript(() =>
    new MutationObserver(() =>
      document
        .querySelector('meta[name=m-control-demo][content=yes]')
        ?.setAttribute('content', '%M_CONTROL_DEMO%')
    ).observe(document, { childList: true, subtree: true })
  );
  await tab.goto(demo);
  await tab.getByText('Not signed in.').waitFor();
  await isReal(tab, 'before the stream');
  await tab.goto(openFile('--demo'));
  await waitForTiles(tab, 20);
  await isDemo(tab, 'after the stream');
  assert.deepEqual(reports, [], 'a page that nobody told: the browser reports');

  // ----- 5. The app -----
  const cdp = await tab.context().newCDPSession(tab);
  const appOf = async (at) => {
    await tab.goto(at);
    const { errors, data } = await cdp.send('Page.getAppManifest');
    assert.deepEqual(errors, [], `the manifest of ${at}`);
    const { name, short_name } = JSON.parse(data);
    return [name, short_name];
  };
  assert.deepEqual(await appOf(demo), [DEMO_NAME, DEMO_NAME]);
  assert.deepEqual(await appOf(address), ['m-control', 'm-control']);
  await tab.context().close();
}
