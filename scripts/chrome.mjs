// The installed Chrome, for the checks that need a real browser: `pnpm look` and
// scripts/smoke-page.mjs. Nothing is downloaded. LOOK_CHROME is the path of another Chrome or
// Chromium to use. `node scripts/look.mjs --probe` says whether there is one.

import { chromium } from 'playwright-core';

/** Longer than any single step takes. Without it, a Chrome that hangs hangs CI. */
export const LIMIT = 30_000;

/**
 * `debugPort`: for a second connection to the same browser, beside that of Playwright.
 * `hasScrollBars`: as Chrome on Windows has them. Playwright hides them.
 */
export const launchChrome = ({ debugPort, hasScrollBars = false } = {}) =>
  chromium.launch({
    ...(process.env.LOOK_CHROME
      ? { executablePath: process.env.LOOK_CHROME }
      : { channel: 'chrome' }),
    ignoreDefaultArgs: hasScrollBars ? ['--hide-scrollbars'] : [],
    args: debugPort ? [`--remote-debugging-port=${debugPort}`] : [],
    timeout: LIMIT,
  });
