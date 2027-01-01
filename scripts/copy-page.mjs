// Puts the built page of the dashboard next to the bundle of the hub, which serves it. The
// `build` of the hub runs it last, after ncc has written the bundle.
//
//   node scripts/copy-page.mjs [--root=<dir>]    --root is for its own tests
//
// Next to the page it writes page-files.json: every file of the page and the SHA-256 of its
// content. The trial of a version compares the two, so a page with a missing font is never
// switched to. The hub does not serve the list, and one that runs does not read it.
//
// It fails when the page is built without a line that the hub replaces, such as the title: the hub itself
// would not notice. It fails too when the page is not built: so a hub without a page is one whose folder somebody
// has deleted, and never one that was built so.

import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root =
  /^--root=(.+)$/.exec(process.argv[2] ?? '')?.[1] ??
  fileURLToPath(new URL('..', import.meta.url));
const built = join(root, 'apps', 'dashboard', 'dist');
const bundle = join(root, 'apps', 'hub', 'dist', 'bundle');
const page = join(bundle, 'page');
const list = join(bundle, 'page-files.json');
/** What the hub writes something else for, as REPLACED in apps/hub/src/adapters/page.ts. */
const REPLACED = [
  '<title>m-control</title>',
  '%M_CONTROL_VERSION%',
  '%M_CONTROL_DEMO%',
];

if (!existsSync(join(built, 'browser', 'index.html'))) {
  console.error(
    `copy-page: the page of the dashboard is not built (${built}). Run 'pnpm build' in ${root}, which builds it before the hub.`
  );
  process.exit(1);
}
const browser = join(built, 'browser');
const html = readFileSync(join(browser, 'index.html'), 'utf8');
for (const part of REPLACED)
  if (!html.includes(part)) {
    console.error(
      `copy-page: the built index.html has no ${part}, and the hub would replace nothing. Correct apps/dashboard/src/index.html, or what looks for it: REPLACED in apps/hub/src/adapters/page.ts and in scripts/copy-page.mjs.`
    );
    process.exit(1);
  }
const licences = '3rdpartylicenses.txt';
/** Where each file of the page comes from. */
const sources = new Map([[licences, join(built, licences)]]);
for (const entry of readdirSync(browser, {
  recursive: true,
  withFileTypes: true,
})) {
  if (entry.isDirectory()) continue;
  const file = join(entry.parentPath, entry.name);
  sources.set(relative(browser, file).replaceAll('\\', '/'), file);
}

// The list goes first and comes last: a build that was cut off leaves none, and that is noticed.
rmSync(list, { force: true });
// The names of the files change with their content, so the old ones would stay.
rmSync(page, { recursive: true, force: true, maxRetries: 5 });
cpSync(browser, page, { recursive: true });
cpSync(join(built, licences), join(page, licences));
const sha256 = (file) =>
  createHash('sha256').update(readFileSync(file)).digest('hex');
writeFileSync(
  list,
  JSON.stringify(
    Object.fromEntries(
      [...sources].sort().map(([name, file]) => [name, sha256(file)])
    ),
    null,
    2
  )
);
