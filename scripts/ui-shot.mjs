// `pnpm ui:shot`: pictures of the page with the sessions of the demo, for whoever changes how it
// looks. One scene in the three windows of the design, dark and light: six pictures in some five seconds.
// It judges nothing. `node scripts/smoke-page.mjs --shots=<folder>` does, and its pictures are those of
// every window and every state of the hub, of one scene, in two minutes.
//
//   pnpm ui:shot                             builds first, then the scene `day`
//   pnpm ui:shot --scene=twenty,long-names   a wrong name is answered with all of them
//   pnpm ui:shot --frame=2                   a later frame of the scene. The first one is 0
//   pnpm ui:shot --place=settings/appearance  what is after `#/` in the address. A wrong one is
//                                            answered with all of them
//   pnpm ui:shot --out=<folder>              default: reports/ui-shot, which git ignores
//   node scripts/ui-shot.mjs                 the same without a build
//
// The clock of the page stands still, so the times in two pictures of one frame are the same.
//
// Exit codes: 0 fine, 1 no such scene or place, or the page or the browser had a problem, 2 wrong arguments,
// 130 after Ctrl+C, of which `pnpm ui:shot` makes 0. Its hub, its browser and their folders are gone then too.

import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEMO_TIME, SCREENS, startDemoHub } from '../test-support/demo-hub.mts';
import { LIMIT, launchChrome } from './chrome.mjs';
import { Started } from './started.mjs';

const reportsFolder = fileURLToPath(
  new URL('../reports/ui-shot', import.meta.url)
);
const routesFile = fileURLToPath(
  new URL('../apps/dashboard/src/shell/routes.ts', import.meta.url)
);

function readArguments() {
  const text = (value) => ({ type: 'string', default: value });
  try {
    const { values } = parseArgs({
      options: {
        scene: text('day'),
        frame: text('0'),
        place: text(''),
        out: text(reportsFolder),
      },
    });
    if (!/^\d+$/.test(values.frame))
      throw new Error(`--frame is a number from 0 on, not '${values.frame}'.`);
    return {
      scenes: values.scene.split(','),
      frame: Number(values.frame),
      place: values.place,
      out: resolve(values.out),
    };
  } catch (err) {
    console.error(`ui-shot: ${err.message}`);
    console.error(
      'Use --scene=<name>[,<name>], --frame=<number>, --place=<what is after #/> or --out=<folder>.'
    );
    process.exit(2);
  }
}

/** What `--place` can be: the paths of the routes, and of those inside of another one. */
function placesOf(routes) {
  const places = [];
  let above = '';
  for (const [, path, opens] of routes.matchAll(
    /path: '(.*?)'|(children: \[)|\]/g
  ))
    if (opens) above = `${places.at(-1)}/`;
    else if (path === undefined) above = '';
    else if (path !== '' && path !== '**') places.push(above + path);
  return places;
}

/** Until the page has drawn what it knows. The board measures itself in the first of the two frames. */
const drawn = (tab) =>
  tab.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))
    );
  });

const { scenes, frame, place, out } = readArguments();
const fileFor = (scene, screen, colorScheme) =>
  join(
    out,
    `${[scene, frame, place, screen, colorScheme].filter((part) => part !== '').join('-')}.png`.replace(
      /[^\w.-]+/g,
      '-'
    )
  );
/** What is done for each picture, in turn. */
async function forEachLook(act) {
  for (const [screen, size] of Object.entries(SCREENS))
    for (const colorScheme of ['dark', 'light'])
      await act(screen, colorScheme, size);
}

const reports = [];
const started = new Started();
/** Everything between the start and the end of its hub and its browser. */
async function shoot() {
  const demo = await started.add(startDemoHub, (hub) => hub.stop());
  const browser = await started.add(
    () => launchChrome({ leavesSignals: true }),
    (one) => one.close()
  );
  const context = await browser.newContext({
    hasTouch: true,
    locale: 'en-US',
    timezoneId: 'UTC',
  });
  const tab = await context.newPage();
  tab.setDefaultTimeout(LIMIT);
  tab.on('console', (message) =>
    reports.push(`${message.type()}: ${message.text()}`)
  );
  tab.on('pageerror', (error) => reports.push(`thrown: ${error.message}`));
  await tab.clock.setFixedTime(DEMO_TIME);
  // With words on it, the board knows what the hub has.
  const board = tab.locator('mc-board', { hasText: /\S/ });
  await tab.goto(await demo.signInFile());
  await tab.getByText('The hub sees no agent session now').waitFor();

  mkdirSync(out, { recursive: true });
  // First of all, so that no old picture passes for a new one when something fails.
  for (const scene of scenes)
    await forEachLook((...look) =>
      rmSync(fileFor(scene, ...look), { force: true })
    );
  for (const scene of scenes) {
    await demo.show({ scene, frame });
    // Loaded again, so that it has all of the scene at once, and nothing of the one before.
    await tab.goto(`${demo.address}/#/`);
    await tab.reload();
    await board.waitFor();
    if (place) {
      await tab.evaluate((to) => (location.hash = `#/${to}`), place);
      await board.waitFor({ state: 'detached' });
      if (await tab.locator('mc-no-such-place').count())
        throw new Error(
          `the page has no place '${place}'. It has ${placesOf(readFileSync(routesFile, 'utf8')).join(', ')}.`
        );
    }
    await forEachLook(async (screen, colorScheme, size) => {
      await tab.setViewportSize(size);
      await tab.emulateMedia({ colorScheme });
      await tab.locator(`html[data-layout=${screen}]`).waitFor();
      await drawn(tab);
      const path = fileFor(scene, screen, colorScheme);
      await tab.screenshot({ path, animations: 'disabled' });
      console.log(path);
    });
  }
  if (reports.length > 0) throw new Error('the browser reports something.');
}
try {
  await started.during(shoot);
} catch (err) {
  console.error(`ui-shot: ${err.message}`);
  for (const report of reports) console.error(`  ${report}`);
  process.exitCode = 1;
}
