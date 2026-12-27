import { defineConfig } from '@playwright/test';

// One suite, two builds. It uses the Chromium that is already on the machine.
const STACKS = [
  { name: 'angular', dist: '../../dashboard/dist/browser', port: 4611 },
  { name: 'react', dist: '../../dashboard-react/dist', port: 4612 },
];

export default defineConfig({
  testDir: '.',
  outputDir: '../../../node_modules/.cache/b103-results',
  fullyParallel: true,
  workers: 1,
  reporter: [['list']],
  use: {
    browserName: 'chromium',
    hasTouch: true,
    viewport: { width: 2048, height: 576 },
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  projects: STACKS.map(({ name, port }) => ({
    name,
    use: { baseURL: `http://127.0.0.1:${port}/` },
  })),
  webServer: STACKS.map(({ dist, port }) => ({
    command: `node serve.mjs ${dist} ${port}`,
    port,
    reuseExistingServer: false,
  })),
});
