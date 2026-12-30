import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/** What the build of the dashboard leaves, in small. The page names all but the font and the icon of the app. */
export const PAGE_FILES: Record<string, string> = {
  'index.html':
    '<!doctype html><html><head>' +
    '<meta name="m-control-version" content="%M_CONTROL_VERSION%">' +
    '<meta name="m-control-demo" content="%M_CONTROL_DEMO%">' +
    '<link rel="icon" href="favicon.ico"><link rel="manifest" href="site.webmanifest"><link rel="stylesheet" href="styles-1.css">' +
    '</head><body><img src="brand/logo.svg"><a href="https://example.org/">x</a>' +
    '<script src="main-1.js" type="module"></script></body></html>',
  'main-1.js': 'console.log(1);',
  'styles-1.css': 'a{}',
  'favicon.ico': 'icon',
  'brand/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  'icons/icon-192.png': 'png',
  'site.webmanifest': '{"icons":[{"src":"icons/icon-192.png"}]}',
  'media/font-1.woff2': 'font',
  '3rdpartylicenses.txt': 'MIT',
};

/** Writes a page into the place where the hub of the copy in `root` looks for it. */
export function writePage(root: string, files = PAGE_FILES): string {
  const folder = path.join(root, 'apps/hub/dist/bundle/page');
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return folder;
}

/** Next to the page, what scripts/copy-page.mjs writes there: the list of its files. */
export function writeList(root: string, files = PAGE_FILES): string {
  const list = path.join(root, 'apps/hub/dist/bundle/page-files.json');
  const digest = (content: string) =>
    createHash('sha256').update(content).digest('hex');
  fs.writeFileSync(
    list,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(files).map(([name, content]) => [name, digest(content)])
      )
    )
  );
  return list;
}
