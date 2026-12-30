import * as fs from 'fs';
import * as path from 'path';
import { hubPort } from '@m-control/core';
import { expect, it } from 'vitest';

/** The dev server of the page passes `/api` on to a hub of this checkout: apps/dashboard/AGENTS.md. */

const read = (name: string) =>
  JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../apps/dashboard', name), 'utf-8')
  );

it.each([
  ['the real hub', false],
  ['the demo, with --configuration=demo', true],
])('the dev server asks %s of the checkout', (_which, isDemo) => {
  const { options, configurations } =
    read('angular.json').projects.dashboard.architect.serve;
  const { proxyConfig } = isDemo ? configurations.demo : options;
  const address = `http://127.0.0.1:${hubPort('checkout', {}, isDemo)}`;
  expect(read(proxyConfig)).toEqual({
    '/api': {
      target: address,
      ws: true,
      changeOrigin: true,
      headers: { origin: address },
    },
  });
});
