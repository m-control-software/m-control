import { type Page, expect, test as base } from '@playwright/test';
import {
  type DemoHub,
  DEMO_TIME,
  startDemoHub,
} from '../../../test-support/demo-hub.mts';

interface Fixtures {
  /** The page of the demo hub, signed in, with no session yet. The test fails when the browser reports anything. */
  board: Page;
}

export const test = base.extend<Fixtures, { demo: DemoHub }>({
  demo: [
    // Playwright reads the names of the fixtures that this one needs from the braces.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const demo = await startDemoHub();
      await use(demo);
      await demo.stop();
    },
    { scope: 'worker' },
  ],
  board: async ({ page, demo }, use) => {
    const reports: string[] = [];
    page.on('console', (message) =>
      reports.push(`${message.type()}: ${message.text()}`)
    );
    page.on('pageerror', (error) => reports.push(`thrown: ${error.message}`));
    page.on('requestfailed', (request) =>
      reports.push(`${request.url()}: ${request.failure()?.errorText}`)
    );
    await demo.show({ scene: 'empty' });
    await page.clock.setFixedTime(DEMO_TIME);
    await page.goto(await demo.signInFile());
    await expect(noAgents(page)).toBeVisible();
    await use(page);
    expect(reports, 'the browser reports').toEqual([]);
  },
});

/** Only the board of a hub without a session says this. */
export const noAgents = (page: Page) =>
  page.locator('mc-board').getByText('No agents yet');
