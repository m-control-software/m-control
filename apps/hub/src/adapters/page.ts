import { type Installation, MControlError } from '@m-control/core';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { RouteScope } from '../domain/gate';

/**
 * The page of the dashboard, as the build of this hub has put it next to the bundle. All of it is
 * read once, when the hub starts, because a hub has to run without its version folder.
 *
 * Nothing here answers a request: api.ts registers each file as it registers a route, so that the
 * gate checks it.
 */
export interface PageFile {
  /** The path that it is asked for with. `/` is the page itself. */
  path: string;
  scope: RouteScope & ('page' | 'public');
  headers: { etag: string } & Record<string, string>;
  body: Uint8Array<ArrayBuffer>;
}

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

/** Only what the build makes. Hono would read a `*` or a `:` in a path in its own way. */
const NAME = /^[\w.-]+(?:\/[\w.-]+)*$/;

/** The page itself. index.html is no address of its own, so that the page has only one. */
const PAGE = 'index.html';
/** What the page has in the place of the version. */
const VERSION = '%M_CONTROL_VERSION%';
/** And in the place of `yes` or `no`: whether the sessions of its hub are made up. */
const DEMO = '%M_CONTROL_DEMO%';

/**
 * What a browser may do with the page: nothing that is not a file of this hub. No inline script and
 * no inline style, and nobody shows the page in a frame. `trusted-types angular` is the one policy
 * that Angular makes for its own templates.
 */
const CONTENT_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
  'trusted-types angular',
].join('; ');

const EVERY_FILE = {
  // Ask every time: a hub that was just replaced must not show the page of the one before.
  'cache-control': 'no-cache',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

export const NO_PAGE = {
  status: 503,
  headers: { ...EVERY_FILE, 'content-type': TYPES['.txt'] },
  text:
    'This hub runs, but it has no page.\n' +
    'In a checkout, run: pnpm build\n' +
    'If you have installed m-control, run the installer again.\n' +
    'Then start the hub again: mctl hub stop, then mctl hub start\n',
};

/** Throws when the page of a copy is not there, or has a file that this hub cannot serve. */
export function readPage(
  { root, version }: Pick<Installation, 'root' | 'version'>,
  isDemo = false
): PageFile[] {
  const folder = path.join(root, 'apps', 'hub', 'dist', 'bundle', 'page');
  const files = fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .map((file) => ({
      name: path.relative(folder, file).replaceAll('\\', '/'),
      content: fs.readFileSync(file),
    }));
  if (!files.some(({ name }) => name === PAGE))
    // As any other file that is not there.
    fs.accessSync(path.join(folder, PAGE));
  return files.map(({ name, content }) => {
    const type = TYPES[path.extname(name)];
    if (type === undefined || !NAME.test(name))
      throw new MControlError(
        `The page has a file that the hub cannot serve: ${name}. Give it a plain name, and add its ending to apps/hub/src/adapters/page.ts.`,
        'PAGE_FILE'
      );
    const isPage = name === PAGE;
    const body = isPage
      ? Buffer.from(
          content
            .toString('utf-8')
            .replaceAll(VERSION, () => version)
            .replaceAll(DEMO, isDemo ? 'yes' : 'no')
        )
      : content;
    return {
      path: isPage ? '/' : `/${name}`,
      scope: isPage ? 'page' : 'public',
      headers: {
        ...EVERY_FILE,
        'content-type': type,
        etag: `"${createHash('sha256').update(body).digest('base64url')}"`,
        ...(isPage && {
          'content-security-policy': CONTENT_POLICY,
          'x-frame-options': 'DENY',
        }),
      },
      body: new Uint8Array(body),
    };
  });
}

/** True when a browser has this very content: it names the marks of what it has kept. */
export const isKept = (ifNoneMatch: string | null, { headers }: PageFile) =>
  (ifNoneMatch ?? '')
    .split(',')
    .map((mark) => mark.trim().replace(/^W\//, ''))
    .some((mark) => mark === '*' || mark === headers.etag);
