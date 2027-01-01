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

/** Everything below it is for the routes of the contract, and a file there would look like one. */
const ROUTES_ONLY = /^api\//i;

/** The page itself. index.html is no address of its own, so that the page has only one. */
const PAGE = 'index.html';
/** What the page has in the place of the version. */
const VERSION = '%M_CONTROL_VERSION%';
/** And in the place of `yes` or `no`: whether the sessions of its hub are made up. */
const DEMO = '%M_CONTROL_DEMO%';
/** What a browser reads when it installs the page as an app. */
const MANIFEST = 'site.webmanifest';
/** Of the page of every hub, as the build leaves it. The dev server shows that too, also for a demo. */
const TITLE = '<title>m-control</title>';
/**
 * The app and the tab of a demo are next to those of a real hub, with the same icon. Nothing in the page
 * sets a title later, or this one would be gone.
 */
const DEMO_NAME = 'm-control demo';
/**
 * What asServed() looks for in the page. Without one of them it would serve the page all the same, and say nothing:
 * a hub does not fail for a title. So scripts/copy-page.mjs, which has the same list, fails the build.
 */
export const REPLACED = [TITLE, VERSION, DEMO];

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

/** What helps against every fault of a page, in a checkout and in an install. */
export const BUILD_AGAIN =
  "In a checkout, run 'pnpm build'. If you have installed m-control, run the installer again.";

type Copy = Pick<Installation, 'root' | 'version'>;

const bundleOf = ({ root }: Copy) =>
  path.join(root, 'apps', 'hub', 'dist', 'bundle');

/** A file as it is on the disk. */
interface FoundFile {
  name: string;
  content: Buffer;
}

/**
 * Every file of the page, or a fault for one that this hub cannot serve. Nothing is read before
 * all of them are known to be good, and nothing through a link: it can lead anywhere, and what it
 * leads to would be open to every browser.
 */
function readFiles(copy: Copy): FoundFile[] {
  const folder = path.join(bundleOf(copy), 'page');
  const refuse = (what: string): never => {
    throw new MControlError(what, 'PAGE_FILE');
  };
  if (!fs.lstatSync(folder).isDirectory())
    refuse(`The folder of the page is a link, or no folder. ${BUILD_AGAIN}`);
  // It does not go into a folder that is a link.
  const files = fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .map((file) => ({
      file,
      name: path.relative(folder, file).replaceAll('\\', '/'),
    }));
  for (const { file, name } of files) {
    // Not the kind that readdir gives: on Windows, that is a link for other things too.
    if (!fs.lstatSync(file).isFile())
      refuse(
        `The page has a link in the place of a file: ${name}. ${BUILD_AGAIN}`
      );
    if (ROUTES_ONLY.test(name))
      refuse(
        `The page has a file below api/, where only the routes of the hub are: ${name}. If it comes from apps/dashboard, give it another folder there. ${BUILD_AGAIN}`
      );
    if (TYPES[path.extname(name)] === undefined || !NAME.test(name))
      refuse(
        `The page has a file that the hub cannot serve: ${name}. If it belongs to the page, give it a plain name, and add its ending to apps/hub/src/adapters/page.ts. ${BUILD_AGAIN}`
      );
  }
  return files.map(({ file, name }) => ({
    name,
    content: fs.readFileSync(file),
  }));
}

/** Throws when the page of a copy is not there, or has a file that this hub cannot serve. */
export const readPage = (copy: Copy, isDemo = false): PageFile[] =>
  asServed(readFiles(copy), copy, isDemo);

/**
 * The same for the trial of a version (`--check`), which wants the page as it was built: no file is
 * missing, changed or added. What the page names is not enough for that. The fonts are named in a
 * style, the icons in the manifest, and a notice nowhere. So the build writes a list of all files
 * next to the page, where nobody serves it (scripts/copy-page.mjs).
 */
export function readWholePage(copy: Copy): PageFile[] {
  try {
    const files = readFiles(copy);
    const wrong = differences(files, readList(copy));
    if (wrong.length === 0) return asServed(files, copy);
    const more = wrong.length > 5 ? `, and ${wrong.length - 5} more` : '';
    throw new MControlError(
      `The page is not as it was built: ${wrong.slice(0, 5).join(', ')}${more}. ${BUILD_AGAIN}`,
      'PAGE_NOT_WHOLE'
    );
  } catch (err) {
    if (err instanceof MControlError) throw err;
    const { code } = err as NodeJS.ErrnoException;
    throw new MControlError(
      code === 'ENOENT'
        ? `This version has no page. ${BUILD_AGAIN}`
        : `The page cannot be read (${code ?? String(err)}). ${BUILD_AGAIN}`,
      'PAGE_NOT_WHOLE'
    );
  }
}

/** What the build has written: the name of each file, and the SHA-256 of its content. */
function readList(copy: Copy): Map<string, unknown> {
  const name = 'page-files.json';
  try {
    const file = path.join(bundleOf(copy), name);
    // Not through a link, as with the page. null is no list either, see below.
    const list = fs.lstatSync(file).isFile()
      ? fs.readFileSync(file, 'utf-8')
      : 'null';
    return new Map(Object.entries(JSON.parse(list) as object));
  } catch (err) {
    throw new MControlError(
      `${name}, the list of the files of the page, is missing or damaged (${err instanceof SyntaxError ? 'no JSON' : ((err as NodeJS.ErrnoException).code ?? 'no list')}). ${BUILD_AGAIN}`,
      'PAGE_NOT_WHOLE'
    );
  }
}

function differences(files: FoundFile[], list: Map<string, unknown>): string[] {
  const names = new Set(files.map(({ name }) => name));
  return [
    ...[...list.keys()]
      .filter((name) => !names.has(name))
      .map((name) => `${name} is missing`),
    ...files
      .filter(({ name }) => !list.has(name))
      .map(({ name }) => `${name} does not belong to it`),
    ...files
      .filter(
        ({ name, content }) =>
          list.has(name) &&
          list.get(name) !== createHash('sha256').update(content).digest('hex')
      )
      .map(({ name }) => `${name} is changed`),
  ];
}

function asServed(files: FoundFile[], copy: Copy, isDemo = false): PageFile[] {
  if (!files.some(({ name }) => name === PAGE))
    // As any other file that is not there.
    fs.accessSync(path.join(bundleOf(copy), 'page', PAGE));
  const bodyOf = ({ name, content }: FoundFile): Buffer => {
    if (name === PAGE)
      return Buffer.from(
        content
          .toString('utf-8')
          .replace(TITLE, isDemo ? `<title>${DEMO_NAME}</title>` : TITLE)
          .replaceAll(VERSION, () => copy.version)
          .replaceAll(DEMO, isDemo ? 'yes' : 'no')
      );
    if (name === MANIFEST && isDemo) {
      const manifest = JSON.parse(content.toString('utf-8')) as object;
      const names = { name: DEMO_NAME, short_name: DEMO_NAME };
      return Buffer.from(JSON.stringify({ ...manifest, ...names }));
    }
    return content;
  };
  return files.map((file) => {
    const { name } = file;
    const isPage = name === PAGE;
    const body = bodyOf(file);
    return {
      path: isPage ? '/' : `/${name}`,
      scope: isPage ? 'page' : 'public',
      headers: {
        ...EVERY_FILE,
        // readFiles() has let no other one through.
        'content-type': TYPES[path.extname(name)] as string,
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
