import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { REPLACED } from '../src/adapters/page';

/** scripts/copy-page.mjs, the last step of the build of the hub: the built page, into its bundle folder. */

const SCRIPT = path.resolve(__dirname, '../../../scripts/copy-page.mjs');
let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'copy page-'));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

function write(file: string, content = file) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}
/** The page itself, with everything that the hub writes into it. */
const HTML = REPLACED.join('\n');
const run = () =>
  spawnSync(process.execPath, [SCRIPT, `--root=${root}`], { encoding: 'utf8' });

it('brings the page, its folders and the licences with a list of them, and takes old files away', () => {
  write('apps/dashboard/dist/browser/index.html', HTML);
  write('apps/dashboard/dist/browser/media/font.woff2');
  write('apps/dashboard/dist/3rdpartylicenses.txt');
  write('apps/hub/dist/bundle/index.js');
  write('apps/hub/dist/bundle/page/main-old.js');
  const r = run();
  expect(r.status, r.stderr).toBe(0);
  const bundle = path.join(root, 'apps/hub/dist/bundle');
  const files = fs
    .readdirSync(bundle, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .map((file) => path.relative(bundle, file).replaceAll('\\', '/'));
  expect(files.sort()).toEqual([
    'index.js',
    'page-files.json',
    'page/3rdpartylicenses.txt',
    'page/index.html',
    'page/media/font.woff2',
  ]);
  // What `--check` compares: see readWholePage() of the hub.
  const digest = (text: string) =>
    createHash('sha256').update(text).digest('hex');
  expect(
    JSON.parse(fs.readFileSync(path.join(bundle, 'page-files.json'), 'utf8'))
  ).toEqual({
    '3rdpartylicenses.txt': digest('apps/dashboard/dist/3rdpartylicenses.txt'),
    'index.html': digest(HTML),
    'media/font.woff2': digest('apps/dashboard/dist/browser/media/font.woff2'),
  });
});

it('fails without a built page, and says what to run', () => {
  write('apps/hub/dist/bundle/index.js');
  const r = run();
  expect(r.status).toBe(1);
  expect(r.stderr).toContain('pnpm build');
});

// Without the line of the title, a demo would have the title of a real hub, and nobody would say so.
it.each(REPLACED)(
  'fails when the page has no %s, which the hub replaces',
  (part) => {
    write('apps/dashboard/dist/browser/index.html', HTML.replace(part, ''));
    write('apps/dashboard/dist/3rdpartylicenses.txt');
    write('apps/hub/dist/bundle/page/index.html', 'the one before');
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`has no ${part}`);
    // It fails before it touches anything.
    const page = path.join(root, 'apps/hub/dist/bundle/page/index.html');
    expect(fs.readFileSync(page, 'utf8')).toBe('the one before');
  }
);
