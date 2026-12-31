// The e2e tests, `pnpm e2e`: a few journeys on the built page, in the installed Chrome, with the
// sessions of a demo hub. What belongs here: docs/ai/CODING-GUIDELINES.md -> "Tests".

import { defineConfig } from '@playwright/test';
import { CHROME, LIMIT } from './scripts/chrome.mjs';
import { SCREENS } from './test-support/demo-hub.mts';

/** They start a script, and it opens its own windows. */
const OF_SCRIPTS = ['*/e2e/ui-shot.spec.ts', '*/e2e/interrupt.spec.ts'];

export default defineConfig({
  testDir: 'apps',
  testMatch: '*/e2e/**/*.spec.ts',
  outputDir: 'reports/e2e',
  // They set the one frame that their demo hub shows. There is one hub for each window.
  workers: 1,
  // A test that passes only the second time has found something.
  retries: 0,
  forbidOnly: process.env.CI === 'true',
  timeout: LIMIT,
  reporter: 'list',
  use: {
    launchOptions: CHROME,
    hasTouch: true,
    colorScheme: 'dark',
    locale: 'en-US',
    timezoneId: 'UTC',
    screenshot: 'only-on-failure',
  },
  projects: [
    ...Object.entries(SCREENS).map(([name, viewport]) => ({
      name,
      testIgnore: OF_SCRIPTS,
      use: { viewport },
    })),
    { name: 'scripts', testMatch: OF_SCRIPTS },
  ],
});
