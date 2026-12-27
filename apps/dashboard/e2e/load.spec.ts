import { expect, test } from '@playwright/test';
import { Touch, middle, openBoard, order, settled, swapped } from './board';

declare const demoHub: { feed(everyMs: number): void };

test('P11 20 tiles, 10 updates a second, CPU slowed 6 times', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openBoard(page, 'size=20');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.evaluate(() => {
    const frames: number[] = [];
    const long: number[] = [];
    Object.assign(globalThis, { measured: { frames, long } });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) long.push(Math.round(e.duration));
    }).observe({ type: 'longtask' });
    let last = performance.now();
    requestAnimationFrame(function next(now) {
      frames.push(now - last);
      last = now;
      requestAnimationFrame(next);
    });
    demoHub.feed(100);
  });

  const touch = await Touch.on(page);
  let taps = 0;
  for (let spot = 0; spot < 20; spot++) {
    const title = await page.locator('.tile .title').nth(spot).textContent();
    await touch.tap(await middle(page, spot, 20));
    await page.waitForTimeout(150);
    if ((await page.locator('.opened').textContent())?.trim() === title?.trim())
      taps++;
  }
  let drags = 0;
  for (let i = 0; i < 10; i++) {
    const [from, to] = [i, 19 - i];
    const before = await order(page);
    await touch.dragTo(
      await middle(page, from, 20),
      await middle(page, to, 20)
    );
    await page.waitForTimeout(100);
    await touch.end();
    await settled(page);
    const now = await order(page);
    if (now.join() === swapped(before, from, to).join()) drags++;
  }
  const { frames, long } = await page.evaluate(
    () =>
      (
        globalThis as unknown as {
          measured: { frames: number[]; long: number[] };
        }
      ).measured
  );
  frames.sort((a, b) => a - b);
  const at = (q: number) => frames[Math.floor(frames.length * q)].toFixed(1);
  console.log(
    `   taps ${taps}/20, drags ${drags}/10, ${frames.length} frames: median ${at(0.5)} ms, p95 ${at(0.95)} ms, p99 ${at(0.99)} ms; ${long.length} long tasks, longest ${Math.max(0, ...long)} ms, sum ${long.reduce((a, b) => a + b, 0)} ms`
  );
  expect({ taps, drags }).toEqual({ taps: 20, drags: 10 });
});
