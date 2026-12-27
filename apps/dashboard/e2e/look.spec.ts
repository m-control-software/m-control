import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { openBoard } from './board';

const MOCKUP = pathToFileURL(
  path.resolve(import.meta.dirname, '../../../docs/design/mockup.html')
).href;
const SCALES = [
  { percent: 100, width: 2560, height: 720 },
  { percent: 125, width: 2048, height: 576 },
  { percent: 150, width: 1707, height: 480 },
];
const STATES = [
  { size: 8, state: 'two' },
  { size: 12, state: 'every' },
  { size: 20, state: 'many' },
];

for (const { percent, width, height } of SCALES) {
  for (const { size, state } of STATES) {
    for (const theme of ['dark', 'light']) {
      test(`P1 ${percent} %, ${size} tiles, ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(
          `${MOCKUP}#screen=strip&state=${state}&theme=${theme}&motion=off&ui=off`
        );
        await page.evaluate(() => document.fonts.ready);
        // The mockup cuts names once, so again now that the font is there.
        await page.evaluate(() => dispatchEvent(new Event('resize')));
        await page.waitForTimeout(200);
        const wanted = PNG.sync.read(await page.screenshot());
        await openBoard(
          page,
          `size=${size}&theme=${theme}&still${size === 12 ? '&alone' : ''}`
        );
        await page.waitForTimeout(200);
        const got = PNG.sync.read(await page.screenshot());
        const differ = pixelmatch(
          wanted.data,
          got.data,
          undefined,
          width,
          height,
          {
            threshold: 0.1,
          }
        );
        test.info().annotations.push({
          type: 'pixels',
          description: String(differ),
        });
        console.log(`   ${differ} of ${width * height} pixels differ`);
        expect(differ).toBeLessThanOrEqual(width * height * 0.001);
      });
    }
  }
}
