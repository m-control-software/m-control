// A browser that is signed out with `mctl hub devices remove`, for smoke-page.mjs: what two real browsers
// show then. The words in every window are in smoke-page-shell.mjs and smoke-page-demo.mjs.
//
//   1. The section About says which device it is, and that is one line of the list.
//   2. It is out within a second, in each of its tabs, and says so. It stays out after a reload.
//   3. Another browser counts one device less, without a reload.
//   4. `mctl hub open` in it signs it in as a new device.
//   5. The page of a demo names the command of the demo.

import assert from 'node:assert/strict';

const AS = /Signed in since [^,]+, as ([0-9a-f]{8})\./;
const goTo = (tab, place) =>
  tab.evaluate((to) => (location.hash = `#/${to}`), place);
const OUT = 'It was removed with mctl hub devices';

export async function checkDevices({ hub, newContext, openTab, openFile }) {
  /** The page of a browser of its own. */
  const visit = async (context) => {
    const { tab, reports } = await openTab(context);
    await tab.goto(openFile());
    await tab.getByText('This browser is signed in.').waitFor();
    await goTo(tab, 'settings/about');
    await tab.getByText(AS).waitFor();
    const [, id] = AS.exec(await tab.locator('mc-shell').innerText());
    await goTo(tab, '');
    await tab.locator('mc-board').waitFor();
    // An old page would not have it.
    await tab.evaluate(() => (window.isSame = true));
    return { tab, reports, id };
  };
  const wordsOf = async (tab) =>
    (await tab.locator('.says').innerText()).replace(/\s+/g, ' ');
  const [mine, others] = [await newContext(), await newContext()];
  const gone = await visit(mine);
  const second = await visit(mine);
  const stays = await visit(others);
  assert.equal(second.id, gone.id, 'two tabs of one browser are one device');
  assert.notEqual(stays.id, gone.id);

  const linesOf = (id) =>
    hub('devices')
      .split('\n')
      .filter((line) => line.startsWith(`  ${id}`));
  assert.equal(linesOf(gone.id).length, 1);
  assert.match(linesOf(gone.id)[0], /today +2 pages open$/);

  const countOf = async () =>
    Number(/and (\d+) devices?\./.exec(await stays.tab.innerText('body'))[1]);
  const before = await countOf();
  assert.match(hub('devices', 'remove', gone.id), /It had 2 pages open/);
  // The hub says it on the stream, or nobody does: a question of the page asks for nothing of this.
  for (const { tab } of [gone, second]) await tab.getByText(OUT).waitFor();
  await stays.tab.getByText(`and ${before - 1} device`).waitFor();
  for (const { tab } of [gone, second, stays])
    assert.equal(await tab.evaluate(() => window.isSame), true, 'a reload');
  assert.deepEqual(linesOf(gone.id), []);

  const words = await wordsOf(gone.tab);
  assert.match(words, /^Not signed in\. This browser was signed in before/);
  assert.match(words, /To sign in, run mctl hub open in a terminal\.$/);
  await gone.tab.reload();
  await gone.tab.getByText(OUT).waitFor();

  const again = await visit(mine);
  assert.notEqual(again.id, gone.id);
  // The other tab hears of it by itself.
  await goTo(second.tab, 'settings/about');
  await second.tab.getByText(`as ${again.id}.`).waitFor();
  for (const { reports } of [gone, second, stays, again])
    assert.deepEqual(reports, [], 'the devices: the browser reports');
  await mine.close();
  await others.close();

  const demo = await openTab(await newContext());
  await demo.tab.goto(openFile('--demo'));
  await demo.tab.locator('mc-tile').first().waitFor();
  // With sessions too.
  await goTo(demo.tab, 'settings/about');
  await demo.tab.getByText(AS).waitFor();
  const [, id] = AS.exec(await demo.tab.locator('mc-shell').innerText());
  await goTo(demo.tab, '');
  hub('devices', 'remove', '--demo', id);
  await demo.tab.getByText(`${OUT} --demo`).waitFor();
  assert.deepEqual(demo.reports, []);
  await demo.tab.context().close();
}
