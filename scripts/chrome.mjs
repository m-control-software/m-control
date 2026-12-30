// The installed Chrome, for whatever needs a real browser: `pnpm look`, scripts/smoke-page.mjs,
// `pnpm e2e` and `pnpm ui:shot`. Nothing is downloaded. LOOK_CHROME is the path of another Chrome or
// Chromium to use. `node scripts/look.mjs --probe` says whether there is one.

import { chromium } from '@playwright/test';

/** Longer than any single step takes. Without it, a Chrome that hangs hangs CI. */
export const LIMIT = 30_000;

/** Which browser Playwright starts. */
export const CHROME = process.env.LOOK_CHROME
  ? { executablePath: process.env.LOOK_CHROME }
  : { channel: 'chrome' };

/** `debugPort`: for a second connection to the same browser, beside that of Playwright. */
export const launchChrome = ({ debugPort } = {}) =>
  chromium.launch({
    ...CHROME,
    args: debugPort ? [`--remote-debugging-port=${debugPort}`] : [],
    timeout: LIMIT,
  });
