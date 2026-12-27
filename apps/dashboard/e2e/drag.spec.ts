import { expect, test } from '@playwright/test';
import {
  HOLD,
  hidden,
  LIFTED,
  TILE,
  Touch,
  inserted,
  middle,
  openBoard,
  opened,
  order,
  settled,
  swapped,
} from './board';

const MODES = [
  { mode: 'swap', after: swapped },
  { mode: 'insert', after: inserted },
] as const;
/** From, to: in a row, back in a row, to the other row, and back. */
const WAYS = [
  [0, 2],
  [3, 1],
  [1, 6],
  [7, 0],
] as const;

declare const demoHub: {
  change(id: string, patch: object): void;
  start(title: string): void;
  end(id: string): void;
};

for (const { mode, after } of MODES) {
  test.describe(mode, () => {
    test.beforeEach(({ page }) => openBoard(page, `mode=${mode}`));

    for (const [from, to] of WAYS) {
      test(`P2 touch ${from} to ${to}`, async ({ page }) => {
        const before = await order(page);
        const touch = await Touch.on(page);
        await touch.dragTo(await middle(page, from), await middle(page, to));
        await expect(page.locator('.cell.to')).toHaveAttribute(
          'data-spot',
          String(to)
        );
        await touch.end();
        await settled(page);
        expect(await order(page)).toEqual(after(before, from, to));
        expect(await opened(page)).toBe('');
      });

      test(`P9 mouse ${from} to ${to}`, async ({ page }) => {
        const before = await order(page);
        const [a, b] = [await middle(page, from), await middle(page, to)];
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 8 });
        await expect(page.locator('.cell.to')).toHaveAttribute(
          'data-spot',
          String(to)
        );
        await page.mouse.up();
        await settled(page);
        expect(await order(page)).toEqual(after(before, from, to));
        expect(await opened(page)).toBe('');
      });
    }

    test('P10 keyboard: lift, move, drop', async ({ page }) => {
      const before = await order(page);
      const live = page.locator('[aria-live]').first();
      await page.locator(TILE).first().focus();
      await page.keyboard.press('Space');
      await expect(page.locator(LIFTED)).toHaveCount(1);
      await expect(live).toContainText('lifted from spot 1');
      await page.keyboard.press('ArrowRight');
      await expect(live).toContainText('over spot 2');
      await page.keyboard.press('ArrowDown');
      await expect(live).toContainText('over spot 6');
      await expect(page.locator('.cell.to')).toHaveAttribute('data-spot', '5');
      await page.keyboard.press('Space');
      await expect(live).toContainText('dropped on spot 6');
      await settled(page);
      expect(await order(page)).toEqual(after(before, 0, 5));
      await expect(page.locator(`[data-id="${before[0]}"]`)).toBeFocused();
      expect(await opened(page)).toBe('');
    });
  });
}

test('P2 the tile is lifted before the finger moves', async ({ page }) => {
  await openBoard(page);
  const touch = await Touch.on(page);
  await touch.start(await middle(page, 1));
  await page.waitForTimeout(200);
  await expect(page.locator(LIFTED)).toHaveCount(0);
  await page.waitForTimeout(HOLD - 200);
  await expect(page.locator(LIFTED)).toHaveCount(1);
  await touch.end();
  await settled(page);
});

test('P2 the lifted tile follows the finger', async ({ page }) => {
  await openBoard(page);
  const touch = await Touch.on(page);
  const [a, b] = [await middle(page, 0), await middle(page, 6)];
  await touch.dragTo(a, b);
  const box = (await page.locator(LIFTED).boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - b.x)).toBeLessThan(12);
  expect(Math.abs(box.y + box.height / 2 - b.y)).toBeLessThan(12);
  await touch.end();
});

test('P2 insert shows the room before the drop, swap moves nothing', async ({
  page,
}) => {
  for (const [mode, column] of [
    ['insert', 0],
    ['swap', 1],
  ] as const) {
    await openBoard(page, `mode=${mode}`);
    const second = page.locator(`[data-id="${(await order(page))[1]}"]`);
    const touch = await Touch.on(page);
    await touch.dragTo(await middle(page, 0), await middle(page, 2));
    await page.waitForTimeout(300);
    const box = (await second.boundingBox())!;
    const spot = await middle(page, column);
    expect(Math.abs(box.x + box.width / 2 - spot.x)).toBeLessThan(12);
    await touch.end();
  }
});

test('P3 a tap opens and moves nothing', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  await touch.tap(await middle(page, 4));
  await expect(page.locator('.opened')).toHaveText(
    'Move the build to workspaces'
  );
  expect(await order(page)).toEqual(before);
});

test('P3 a click and Enter open', async ({ page }) => {
  await openBoard(page);
  const { x, y } = await middle(page, 3);
  await page.mouse.click(x, y);
  await expect(page.locator('.opened')).toHaveText('Empty states for search');
  await page.locator(TILE).nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.opened')).toHaveText('Offline queue for uploads');
});

test('P3 a drag that ends where it began opens nothing', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  const [a, b] = [await middle(page, 1), await middle(page, 2)];
  // Lifted and let go.
  await touch.start(a);
  await page.waitForTimeout(HOLD);
  await touch.end();
  await settled(page);
  expect(await opened(page)).toBe('');
  // Away and back, by touch and with the mouse.
  await touch.dragTo(a, b);
  await touch.move(a);
  await touch.end();
  await settled(page);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.move(a.x, a.y, { steps: 5 });
  await page.mouse.up();
  await settled(page);
  expect(await opened(page)).toBe('');
  expect(await order(page)).toEqual(before);
  // And the next tap works.
  await touch.tap(a);
  await expect(page.locator('.opened')).not.toHaveText('');
});

test('P4 a move before the hold is over does nothing', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  const a = await middle(page, 1);
  await touch.start(a);
  await page.waitForTimeout(80);
  await touch.move({ x: a.x + 60, y: a.y }, 1, 4);
  await page.waitForTimeout(HOLD);
  await expect(page.locator(LIFTED)).toHaveCount(0);
  await touch.move(await middle(page, 2));
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(before);
  expect(await opened(page)).toBe('');
});

test('P5 a second finger changes nothing', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  await touch.dragTo(await middle(page, 0), await middle(page, 1));
  await touch.start(await middle(page, 7), 2);
  await page.waitForTimeout(HOLD);
  await touch.move(await middle(page, 4), 2);
  await expect(page.locator(LIFTED)).toHaveCount(1);
  await expect(page.locator('.cell.to')).toHaveAttribute('data-spot', '1');
  await touch.end(2);
  await page.waitForTimeout(100);
  await expect(page.locator(LIFTED)).toHaveCount(1);
  expect(await order(page)).toEqual(before);
  await touch.move(await middle(page, 6));
  await expect(page.locator('.cell.to')).toHaveAttribute('data-spot', '6');
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(swapped(before, 0, 6));
  expect(await opened(page)).toBe('');
});

test('P5 the first finger is let go before the second', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  await touch.dragTo(await middle(page, 0), await middle(page, 2));
  await touch.start(await middle(page, 7), 2);
  await touch.end(1);
  await page.waitForTimeout(100);
  await touch.end(2);
  await settled(page);
  expect(await order(page)).toEqual(swapped(before, 0, 2));
  expect(await opened(page)).toBe('');
});

test('P6 touchcancel puts the tile back', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  await touch.dragTo(await middle(page, 0), await middle(page, 2));
  await touch.cancel();
  await settled(page);
  expect(await order(page)).toEqual(before);
  expect(await opened(page)).toBe('');
  await touch.dragTo(await middle(page, 0), await middle(page, 2));
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(swapped(before, 0, 2));
});

test('P7 P9 a drop outside the board puts the tile back', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const lane = { x: 200, y: 300 };
  const a = await middle(page, 0);
  const touch = await Touch.on(page);
  await touch.dragTo(a, lane);
  await expect(page.locator('.cell.to')).toHaveCount(0);
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(before);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(lane.x, lane.y, { steps: 5 });
  await page.mouse.up();
  await settled(page);
  expect(await order(page)).toEqual(before);
  expect(await opened(page)).toBe('');
});

for (const { mode, after } of MODES) {
  test(`P8 ${mode}: a session changes, ends and appears during the drag`, async ({
    page,
  }) => {
    await openBoard(page, `mode=${mode}`);
    const before = await order(page);
    const touch = await Touch.on(page);
    await touch.dragTo(await middle(page, 0), await middle(page, 1));
    await page.evaluate(
      ([dragged, other, gone]) => {
        demoHub.change(dragged, { status: 'failed', minutes: 1 });
        demoHub.change(other, { status: 'input', minutes: 5 });
        demoHub.end(gone);
      },
      [before[0], before[2], before[5]]
    );
    await page.waitForTimeout(100);
    await expect(page.locator(LIFTED)).toHaveClass(/t-failed/);
    await expect(page.locator(TILE)).toHaveCount(7);
    await page.evaluate(() => demoHub.start('A new session'));
    await expect(page.locator(TILE)).toHaveCount(8);
    await touch.move(await middle(page, 3));
    await expect(page.locator('.cell.to')).toHaveAttribute('data-spot', '3');
    await touch.end();
    await settled(page);
    const now = before.with(5, 'a-new-session');
    expect(await order(page)).toEqual(after(now, 0, 3));
    expect(await opened(page)).toBe('');
  });
}

test('P8 the dragged session itself ends', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  await touch.dragTo(await middle(page, 0), await middle(page, 1));
  await page.evaluate((id) => demoHub.end(id), before[0]);
  await page.waitForTimeout(100);
  await expect(page.locator(LIFTED)).toHaveCount(0);
  await expect(page.locator('.cell.to')).toHaveCount(0);
  await touch.move(await middle(page, 2));
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(before.with(0, '-'));
  expect(await opened(page)).toBe('');
  await touch.dragTo(await middle(page, 1), await middle(page, 0));
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(swapped(before.with(0, '-'), 0, 1));
});

test('P10 keyboard: Escape puts it back, the edge holds', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const live = page.locator('[aria-live]').first();
  const tile = page.locator(`[data-id="${before[3]}"]`);
  await tile.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(live).toContainText('over spot 3');
  await page.keyboard.press('Escape');
  await expect(live).toContainText('back on spot 4');
  await settled(page);
  expect(await order(page)).toEqual(before);
  await expect(tile).toBeFocused();
});

test('P12 a long press opens no menu and selects nothing', async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => {
    const seen: boolean[] = [];
    Object.assign(globalThis, { menus: seen });
    addEventListener('contextmenu', (e) => seen.push(e.defaultPrevented));
  });
  const touch = await Touch.on(page);
  await touch.start(await middle(page, 1));
  await page.waitForTimeout(1200);
  await touch.end();
  await settled(page);
  const { menus, selection } = await page.evaluate(() => ({
    menus: (globalThis as unknown as { menus: boolean[] }).menus,
    selection: String(getSelection()),
  }));
  expect(menus).not.toContain(false);
  expect(selection).toBe('');
});

for (const [from, to] of [
  [0, 2],
  [7, 1],
] as const) {
  test(`P2 insert ${from} to ${to}: every other session stays visible`, async ({
    page,
  }) => {
    await openBoard(page, 'mode=insert');
    const touch = await Touch.on(page);
    await touch.dragTo(await middle(page, from), await middle(page, to));
    await page.waitForTimeout(300);
    expect(await hidden(page)).toEqual([]);
    await touch.end();
  });
}

test('P8 a session ends during the hold', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openBoard(page);
  const before = await order(page);
  const touch = await Touch.on(page);
  await touch.start(await middle(page, 0));
  await page.waitForTimeout(150);
  await page.evaluate((id) => demoHub.end(id), before[0]);
  await page.waitForTimeout(HOLD);
  await expect(page.locator(LIFTED)).toHaveCount(0);
  await touch.move(await middle(page, 1));
  await touch.end();
  await settled(page);
  // dnd-kit throws this from its timer, where no code of ours can catch it.
  expect(errors).toEqual(
    info.project.name === 'react'
      ? ['Error: Cannot start a drag operation without a drag source']
      : []
  );
  expect(await order(page)).toEqual(before.with(0, '-'));
  await touch.dragTo(await middle(page, 2), await middle(page, 3));
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(swapped(before.with(0, '-'), 2, 3));
});

test('P9 only the main button drags', async ({ page }) => {
  await openBoard(page);
  const [a, b] = [await middle(page, 0), await middle(page, 1)];
  for (const button of ['right', 'middle'] as const) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down({ button });
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await expect(page.locator(LIFTED)).toHaveCount(0);
    await page.mouse.up({ button });
  }
});

test('P9 a mouse that leaves the board still drags', async ({ page }) => {
  await openBoard(page);
  const before = await order(page);
  const [a, b] = [await middle(page, 0), await middle(page, 1)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(100, 300, { steps: 5 });
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await settled(page);
  expect(await order(page)).toEqual(swapped(before, 0, 1));
});

test('P9 Escape during a mouse drag, the button let go later', async ({
  page,
}) => {
  await openBoard(page);
  const before = await order(page);
  const a = await middle(page, 0);
  await page.locator(TILE).first().focus();
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 20, a.y, { steps: 4 });
  await expect(page.locator(LIFTED)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await expect(page.locator(LIFTED)).toHaveCount(0);
  await page.mouse.up();
  await page.waitForTimeout(100);
  expect(await opened(page)).toBe('');
  expect(await order(page)).toEqual(before);
  // The next click is an ordinary one.
  await page.mouse.click(a.x, a.y);
  await expect(page.locator('.opened')).not.toHaveText('');
});

test('P10 the focus leaves while a tile is lifted', async ({ page }, info) => {
  await openBoard(page);
  const before = await order(page);
  await page.locator(TILE).first().focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.click();
  await settled(page);
  // dnd-kit takes the focus back to the tile.
  if (info.project.name !== 'react') await expect(settings).toBeFocused();
  expect(await order(page)).toEqual(before);
  const touch = await Touch.on(page);
  await touch.tap(await middle(page, 5));
  await expect(page.locator('.opened')).toHaveText('Smaller runner image');
  await touch.dragTo(await middle(page, 2), await middle(page, 3));
  await touch.end();
  await settled(page);
  expect(await order(page)).toEqual(swapped(before, 2, 3));
});

// The emulated long press of P12 sends no `contextmenu`, so this is the only proof.
test('P12 a right click opens no menu', async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => {
    const seen: boolean[] = [];
    Object.assign(globalThis, { menus: seen });
    addEventListener('contextmenu', (e) => seen.push(e.defaultPrevented));
  });
  const { x, y } = await middle(page, 1);
  await page.mouse.click(x, y, { button: 'right' });
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { menus: boolean[] }).menus
    )
  ).toEqual([true]);
});

// Without preventDefault on touchmove, the browser takes the end of the drag for a
// fling, and the next tap only stops that: no click.
for (const wait of [100, 300, 500]) {
  test(`P3 a tap ${wait} ms after a drop on the move opens`, async ({
    page,
  }) => {
    for (let i = 0; i < 3; i++) {
      await openBoard(page);
      const touch = await Touch.on(page);
      await touch.dragTo(await middle(page, 0), await middle(page, 1));
      await touch.end();
      await page.waitForTimeout(wait);
      await touch.tap(await middle(page, 5));
      await expect(page.locator('.opened')).toHaveText('Smaller runner image', {
        timeout: 1000,
      });
    }
  });
}
