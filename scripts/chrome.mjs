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

/**
 * `debugPort`: for a second connection to the same browser, beside that of Playwright.
 * `hasScrollBars`: as Chrome on Windows has them. Playwright hides them.
 * `leavesSignals`: after Ctrl+C the script closes it (scripts/started.mjs). Without it Playwright does,
 * and ends the script at once.
 */
export const launchChrome = ({
  debugPort,
  hasScrollBars = false,
  leavesSignals = false,
} = {}) =>
  chromium.launch({
    ...CHROME,
    handleSIGINT: !leavesSignals,
    handleSIGTERM: !leavesSignals,
    handleSIGHUP: !leavesSignals,
    ignoreDefaultArgs: hasScrollBars ? ['--hide-scrollbars'] : [],
    args: debugPort ? [`--remote-debugging-port=${debugPort}`] : [],
    timeout: LIMIT,
  });
