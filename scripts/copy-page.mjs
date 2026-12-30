// Puts the built page of the dashboard next to the bundle of the hub, which serves it. The
// `build` of the hub runs it last, after ncc has written the bundle.
//
//   node scripts/copy-page.mjs [--root=<dir>]    --root is for its own tests
//
// It fails when the page is not built: so a hub without a page is one whose folder somebody
// has deleted, and never one that was built so.

import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root =
  /^--root=(.+)$/.exec(process.argv[2] ?? '')?.[1] ??
  fileURLToPath(new URL('..', import.meta.url));
const built = join(root, 'apps', 'dashboard', 'dist');
const page = join(root, 'apps', 'hub', 'dist', 'bundle', 'page');

if (!existsSync(join(built, 'browser', 'index.html'))) {
  console.error(
    `copy-page: the page of the dashboard is not built (${built}). Run 'pnpm build' in ${root}, which builds it before the hub.`
  );
  process.exit(1);
}
// The names of the files change with their content, so the old ones would stay.
rmSync(page, { recursive: true, force: true, maxRetries: 5 });
cpSync(join(built, 'browser'), page, { recursive: true });
cpSync(join(built, '3rdpartylicenses.txt'), join(page, '3rdpartylicenses.txt'));
