import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  LIFTED,
  TILE,
  Touch,
  hidden,
  inserted,
  order,
  settled,
  swapped,
} from './board';

// PHONE_PAGES=<folder> with the page for the owner, built from Angular.
const FOLDER = process.env.PHONE_PAGES;
const SHAPES = [
  { name: 'sideways', width: 844, height: 390, columns: 4 },
  { name: 'upright', width: 390, height: 844, columns: 2 },
];

for (const { name, width, height, columns } of SHAPES) {
  test.describe(name, () => {
    test.skip(!FOLDER, 'PHONE_PAGES is not set');
    test.skip(
      () => test.info().project.name !== 'angular',
      'There is one page'
    );
    test.use({
      viewport: { width, height },
      isMobile: true,
      deviceScaleFactor: 3,
    });

    test(`the page for a phone, ${name}`, async ({ page }, info) => {
      const requests: string[] = [];
      page.on('request', (r) => requests.push(r.url()));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      const file = path.resolve(FOLDER!, 'b103-przeciaganie.html');
      await page.goto(pathToFileURL(file).href);
      await page.waitForSelector('.tile');
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => {
        const seen: boolean[] = [];
        Object.assign(globalThis, { menus: seen });
        addEventListener('contextmenu', (e) => seen.push(e.defaultPrevented));
      });
      await page.screenshot({
        path: `/tmp/work/shots/phone-${info.project.name}-${name}.png`,
      });

      // It is for choosing how tiles move, not a stack.
      expect(await page.title()).toBe('m-control: przeciąganie');
      expect(await page.locator('body').innerText()).not.toMatch(
        /angular|react/i
      );

      const box = (await page.locator('.board').boundingBox())!;
      expect(box.width).toBeGreaterThan(width * 0.96);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBe(width);
      const spot = (i: number) => ({
        x: box.x + (((i % columns) + 0.5) * box.width) / columns,
        y:
          box.y +
          ((Math.floor(i / columns) + 0.5) * box.height) / (8 / columns),
      });

      const first = await order(page);
      const touch = await Touch.on(page);
      await touch.dragTo(spot(0), spot(columns + 1));
      await expect(page.locator(LIFTED)).toHaveCount(1);
      await page.screenshot({
        path: `/tmp/work/shots/phone-${info.project.name}-${name}-swap.png`,
      });
      await touch.end();
      await settled(page);
      expect(await order(page)).toEqual(swapped(first, 0, columns + 1));

      await touch.tap(
        await centre(page.getByRole('button', { name: 'Od nowa' }))
      );
      await expect.poll(() => order(page)).toEqual(first);
      const insert = page.getByRole('button', { name: 'Rozsuwanie' });
      await touch.tap(await centre(insert));
      await expect(insert).toHaveAttribute('aria-pressed', 'true');
      await touch.dragTo(spot(7), spot(1));
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `/tmp/work/shots/phone-${info.project.name}-${name}-insert.png`,
      });
      expect(await hidden(page)).toEqual([]);
      await touch.end();
      await settled(page);
      expect(await order(page)).toEqual(inserted(first, 7, 1));

      await touch.tap(spot(1));
      await expect(page.locator('.say')).toContainText('Otwarto: ');
      // A long press that goes nowhere.
      await touch.start(spot(2));
      await page.waitForTimeout(1200);
      await touch.end();
      await settled(page);
      expect(await page.evaluate(() => String(getSelection()))).toBe('');
      expect(
        await page.evaluate(
          () => (globalThis as unknown as { menus: boolean[] }).menus
        )
      ).not.toContain(false);
      await expect(page.locator(TILE)).toHaveCount(8);
      expect(errors).toEqual([]);
      expect(requests.filter((url) => !/^(file|data|blob):/.test(url))).toEqual(
        []
      );
    });
  });
}

async function centre(locator: import('@playwright/test').Locator) {
  const b = (await locator.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
