import { ApiError, ROUTES } from '@m-control/contracts';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApi } from '../src/adapters/api';
import { type PageFile, readPage, readWholePage } from '../src/adapters/page';
import { health } from '../src/app/health';
import { addressOf } from '../src/domain/gate';
import { PAGE_FILES, writeList, writePage } from './page-folder';

/** The page of the dashboard and its files: what the hub reads, and what it answers for them. */

const ADDRESS = addressOf(29641);
const VERSION = '1.2.3-dev';

let root: string;
let folder: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'hub page-'));
  folder = writePage(root);
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

const read = () => readPage({ root, version: VERSION });

const apiWith = (page?: PageFile[], isDemo = false) =>
  createApi(
    { health: ROUTES.health },
    { health },
    {
      find: () => undefined,
      onFault: (_route, fault) => {
        throw fault;
      },
      actions: { run: (_device, _action, _body, act) => act() },
      page,
      isDemo,
    }
  );

/** Asks as a browser does that nobody has signed in. */
function asking(page?: PageFile[], isDemo = false) {
  const api = apiWith(page, isDemo);
  return async (
    target: string,
    headers: Record<string, string> = {},
    method = 'GET'
  ) =>
    api.fetch(
      new Request(ADDRESS.origin + target, {
        method,
        headers: { host: ADDRESS.host, ...headers },
      }),
      ADDRESS
    );
}

const errorOf = async (answer: Response) => ({
  status: answer.status,
  code: ApiError.parse(await answer.json()).code,
});

describe('readPage', () => {
  it('gives every file, with the folders below, and the page as /', () => {
    const paths = read().map((file) => file.path);
    const files = Object.keys(PAGE_FILES).filter((f) => f !== 'index.html');
    expect(paths.sort()).toEqual(['/', ...files.map((f) => `/${f}`)].sort());
  });

  it('writes the version into the page', () => {
    const page = read().find((file) => file.path === '/');
    const text = Buffer.from(page?.body ?? []).toString();
    expect(text).toContain(`name="m-control-version" content="${VERSION}"`);
  });

  it.each([
    [true, 'yes'],
    [false, 'no'],
  ])('writes into the page whether it is a demo: %s', (isDemo, word) => {
    const files = readPage({ root, version: VERSION }, isDemo);
    const page = files.find((file) => file.path === '/');
    const text = Buffer.from(page?.body ?? []).toString();
    expect(text).toContain(`name="m-control-demo" content="${word}"`);
    expect(text).not.toContain('%');
  });

  it('fails without a page', () => {
    fs.rmSync(path.join(folder, 'index.html'));
    expect(read).toThrow('ENOENT');
    fs.rmSync(folder, { recursive: true });
    expect(read).toThrow('ENOENT');
  });

  it.each(['x.exe', 'no-ending', 'a b.js', 'a*.js', 'é.js'])(
    'refuses a file that it does not know how to serve: %s',
    (name) => {
      // Windows does not take every name.
      try {
        fs.writeFileSync(path.join(folder, name), '');
      } catch {
        return;
      }
      expect(read).toThrow(name);
    }
  );

  it.each(['api/health', 'api/x.js', 'API/v1/x.js'])(
    'refuses a file where only the routes are: %s',
    (name) => {
      writePage(root, { [name]: 'x' });
      expect(read).toThrow(
        `below api/, where only the routes of the hub are: ${name}`
      );
    }
  );

  describe('does not follow a link', () => {
    let outside: string;
    beforeEach(() => {
      outside = fs.mkdtempSync(path.join(os.tmpdir(), 'hub outside-'));
      fs.writeFileSync(path.join(outside, 'secret.txt'), 'SECRET');
      fs.writeFileSync(path.join(outside, 'index.html'), 'SECRET');
    });
    afterEach(() => {
      fs.rmSync(outside, { recursive: true, force: true, maxRetries: 5 });
    });
    /** Windows lets everybody make a junction, and a link to a file only some. */
    const link = (to: string, name: string, type: 'junction' | 'file') =>
      fs.symlinkSync(to, path.join(folder, name), type);

    it('to a folder', () => {
      link(outside, 'more', 'junction');
      expect(read).toThrow('link in the place of a file: more');
    });

    it('to a file, also to one of the page or to nothing', () => {
      for (const to of [
        path.join(outside, 'secret.txt'),
        path.join(folder, 'main-1.js'),
        path.join(outside, 'none.txt'),
      ]) {
        try {
          link(to, 'linked.txt', 'file');
        } catch (err) {
          // Windows, for a user who may not.
          if ((err as NodeJS.ErrnoException).code === 'EPERM') return;
          throw err;
        }
        expect(read, to).toThrow('link in the place of a file: linked.txt');
        fs.rmSync(path.join(folder, 'linked.txt'));
      }
    });

    it('in the place of the whole folder', () => {
      fs.rmSync(folder, { recursive: true });
      fs.symlinkSync(outside, folder, 'junction');
      expect(read).toThrow('folder of the page is a link');
    });
  });
});

/** What `--check` reads: only a page as the build has left it. */
describe('readWholePage', () => {
  const readWhole = () => readWholePage({ root, version: VERSION });
  let list: string;
  beforeEach(() => {
    list = writeList(root);
  });
  const WHAT_TO_DO =
    /In a checkout, run 'pnpm build'\. If you have installed m-control, run the installer again\.$/;
  const fault = () => {
    try {
      readWhole();
    } catch (err) {
      const { message } = err as Error;
      expect(message).toMatch(WHAT_TO_DO);
      return message.replace(WHAT_TO_DO, '').trim();
    }
    return 'none';
  };

  it('gives the same as readPage when all is there', () => {
    expect(readWhole()).toEqual(read());
  });

  it.each(Object.keys(PAGE_FILES))('misses %s', (name) => {
    fs.rmSync(path.join(folder, name));
    expect(fault()).toBe(
      `The page is not as it was built: ${name} is missing.`
    );
  });

  it('misses a whole folder', () => {
    fs.rmSync(path.join(folder, 'brand'), { recursive: true });
    expect(fault()).toContain('brand/logo.svg is missing');
  });

  it('notices a file that is cut off, and one that does not belong there', () => {
    fs.writeFileSync(path.join(folder, 'media/font-1.woff2'), 'fo');
    fs.writeFileSync(path.join(folder, 'main-0.js'), 'old');
    expect(fault()).toBe(
      'The page is not as it was built: main-0.js does not belong to it, media/font-1.woff2 is changed.'
    );
  });

  it('names a few when much is wrong', () => {
    fs.rmSync(folder, { recursive: true });
    fs.mkdirSync(folder);
    expect(fault()).toMatch(/is missing, and 4 more\.$/);
  });

  it('says that there is no page', () => {
    fs.rmSync(folder, { recursive: true });
    expect(fault()).toBe('This version has no page.');
  });

  it.each([
    ['gone', undefined, 'ENOENT'],
    ['cut off', '{"index.html":', 'no JSON'],
    ['something else', 'null', 'no list'],
  ])('is not content when the list is %s', (_what, content, why) => {
    if (content === undefined) fs.rmSync(list);
    else fs.writeFileSync(list, content);
    expect(fault()).toBe(
      `page-files.json, the list of the files of the page, is missing or damaged (${why}).`
    );
    // The hub that runs does not need it. An older version has none.
    expect(read()).toHaveLength(Object.keys(PAGE_FILES).length);
  });

  it('does not read the list through a link', () => {
    const elsewhere = path.join(root, 'list.json');
    fs.renameSync(list, elsewhere);
    try {
      fs.symlinkSync(elsewhere, list, 'file');
    } catch (err) {
      // Windows, for a user who may not.
      if ((err as NodeJS.ErrnoException).code === 'EPERM') return;
      throw err;
    }
    expect(fault()).toContain('missing or damaged (no list)');
  });

  it('is not content with an empty list for an empty folder', () => {
    fs.rmSync(folder, { recursive: true });
    fs.mkdirSync(folder);
    fs.writeFileSync(list, '{}');
    expect(fault()).toBe('This version has no page.');
  });

  it('passes on what makes a file unfit, also when the list has it', () => {
    const files = { ...PAGE_FILES, 'api/x.js': 'x' };
    writePage(root, files);
    writeList(root, files);
    expect(fault()).toContain('below api/');
  });
});

describe('the page', () => {
  it('is answered as HTML, with what protects it', async () => {
    const answer = await asking(read())('/');
    expect(answer.status).toBe(200);
    expect(await answer.text()).toContain('<!doctype html>');
    const etag = answer.headers.get('etag');
    expect(etag).toMatch(/^"[\w-]{20,}"$/);
    // To the letter, because one word more or less decides what a browser runs.
    expect(Object.fromEntries(answer.headers)).toEqual({
      'cache-control': 'no-cache',
      'content-security-policy':
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types angular",
      'content-type': 'text/html; charset=utf-8',
      'cross-origin-resource-policy': 'same-origin',
      etag,
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
    });
  });

  it.each<[string, Record<string, string>]>([
    ['a file on this machine', { 'sec-fetch-site': 'cross-site' }],
    ['a link on another site', { origin: 'https://evil.test' }],
    ['the address bar', { 'sec-fetch-site': 'none' }],
  ])('is answered to a browser that comes from %s', async (_what, headers) => {
    expect((await asking(read())('/', headers)).status).toBe(200);
  });

  it('is refused under another name', async () => {
    const answer = await asking(read())('/', { host: 'evil.test:29641' });
    expect(await errorOf(answer)).toEqual({ status: 403, code: 'NOT_ALLOWED' });
  });

  it('is answered to HEAD without a body, and to nothing else', async () => {
    const ask = asking(read());
    const head = await ask('/', {}, 'HEAD');
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS'])
      expect(await errorOf(await ask('/', {}, method)), method).toEqual({
        status: 401,
        code: 'NOT_SIGNED_IN',
      });
  });

  it('has one address', async () => {
    for (const target of ['/index.html', '//', '/#/settings/x', '/settings']) {
      const { status } = await asking(read())(target);
      // What is after # never leaves the browser.
      expect(status, target).toBe(target.startsWith('/#') ? 200 : 401);
    }
  });

  it('is found with a query, which says nothing to it', async () => {
    expect((await asking(read())('/?x=1')).status).toBe(200);
  });
});

describe('a file of the page', () => {
  it.each([
    ['/main-1.js', 'text/javascript; charset=utf-8'],
    ['/styles-1.css', 'text/css; charset=utf-8'],
    ['/brand/logo.svg', 'image/svg+xml'],
    ['/favicon.ico', 'image/x-icon'],
    ['/icons/icon-192.png', 'image/png'],
    ['/site.webmanifest', 'application/manifest+json'],
    ['/media/font-1.woff2', 'font/woff2'],
    ['/3rdpartylicenses.txt', 'text/plain; charset=utf-8'],
  ])('%s is answered as %s', async (target, type) => {
    const answer = await asking(read())(target, {
      'sec-fetch-site': 'same-origin',
    });
    expect(answer.status).toBe(200);
    expect(Object.fromEntries(answer.headers)).toEqual({
      'cache-control': 'no-cache',
      'content-type': type,
      'cross-origin-resource-policy': 'same-origin',
      etag: expect.any(String),
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
    });
    expect(await answer.text()).toBe(PAGE_FILES[target.slice(1)]);
  });

  it.each<Record<string, string>>([
    { origin: 'https://evil.test' },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { host: 'evil.test' },
  ])('is refused with %j', async (headers) => {
    const answer = await asking(read())('/main-1.js', headers);
    expect(await errorOf(answer)).toEqual({ status: 403, code: 'NOT_ALLOWED' });
  });

  it('that is the manifest names the app of a demo, and changes nothing else', async () => {
    // The real one, which the build copies as it is.
    const real = fs.readFileSync(
      path.join(__dirname, '../../dashboard/public/site.webmanifest'),
      'utf-8'
    );
    fs.writeFileSync(path.join(folder, 'site.webmanifest'), real);
    const manifestOf = async (isDemo: boolean) => {
      const page = readPage({ root, version: VERSION }, isDemo);
      const answer = await asking(page, isDemo)('/site.webmanifest');
      expect(answer.headers.get('content-type')).toBe(
        'application/manifest+json'
      );
      return { text: await answer.text(), etag: answer.headers.get('etag') };
    };
    const [ofReal, ofDemo] = [await manifestOf(false), await manifestOf(true)];
    expect(ofReal.text).toBe(real);
    expect(JSON.parse(real)).toMatchObject({
      name: 'm-control',
      short_name: 'm-control',
    });
    expect(JSON.parse(ofDemo.text)).toEqual({
      ...JSON.parse(real),
      name: 'm-control demo',
      short_name: 'm-control demo',
    });
    expect(ofDemo.etag).not.toBe(ofReal.etag);
  });

  it('that is the page titles the tab of a demo as its app, and changes nothing else', async () => {
    const real = fs.readFileSync(
      path.join(__dirname, '../../dashboard/src/index.html'),
      'utf-8'
    );
    fs.writeFileSync(path.join(folder, 'index.html'), real);
    const pageOf = async (isDemo: boolean) => {
      const page = readPage({ root, version: VERSION }, isDemo);
      return (await asking(page, isDemo)('/')).text();
    };
    const [ofReal, ofDemo] = [await pageOf(false), await pageOf(true)];
    expect(ofReal).toContain('<title>m-control</title>');
    expect(ofDemo.split('\n')).toEqual(
      ofReal
        .split('\n')
        .map((line) =>
          line
            .replace(
              '<title>m-control</title>',
              '<title>m-control demo</title>'
            )
            .replace('-demo" content="no"', '-demo" content="yes"')
        )
    );
    expect(ofDemo).toContain('<title>m-control demo</title>');
  });

  it('is refused as a WebSocket, as every route but the stream', async () => {
    const headers = { upgrade: 'websocket' };
    for (const target of ['/', '/main-1.js']) {
      const { status } = await asking(read())(target, headers);
      expect(status, target).toBe(400);
    }
  });

  it('is asked for again each time, and sent only when it has changed', async () => {
    const ask = asking(read());
    for (const target of ['/', '/main-1.js']) {
      const etag = (await ask(target)).headers.get('etag') as string;
      const marks = [etag, `W/${etag}`, `"x", ${etag}`, '*'];
      for (const mark of marks) {
        const again = await ask(target, { 'if-none-match': mark });
        expect(again.status, mark).toBe(304);
        expect(await again.text()).toBe('');
        expect(again.headers.get('etag')).toBe(etag);
        expect(again.headers.get('cache-control')).toBe('no-cache');
      }
      const old = await ask(target, { 'if-none-match': '"x"' });
      expect(old.status).toBe(200);
      // The gate comes first, whatever the browser has.
      const foreign = { 'if-none-match': etag, host: 'evil.test' };
      expect((await ask(target, foreign)).status).toBe(403);
    }
  });

  it('has another mark in a page of another version', async () => {
    const markOf = (version: string) =>
      readPage({ root, version }).find(({ path: at }) => at === '/')?.headers
        .etag;
    expect(markOf('1.2.3')).not.toBe(markOf('1.2.4'));
    expect(markOf('1.2.3')).toBe(markOf('1.2.3'));
  });
});

/** Everything that this hub answers to somebody without a credential. */
it('opens the page and its files to a stranger, and no path more', async () => {
  const ask = asking(read());
  const known = [
    '/',
    ...Object.keys(PAGE_FILES)
      .filter((file) => file !== 'index.html')
      .map((file) => `/${file}`),
    '/api/health',
  ];
  for (const target of known) {
    expect((await ask(target)).status, target).toBe(200);
  }
  for (const target of [
    '/brand',
    '/brand/',
    '/media/',
    '/main-1.js/',
    '/main-1.js/x',
    '/MAIN-1.js',
    '/x.js',
    '/api',
    '/api/',
    '/api/main-1.js',
    '/%2e%2e%2fmain-1.js',
    '/media%2f..%2fmain-1.js',
    '/robots.txt',
  ]) {
    expect(await errorOf(await ask(target)), target).toEqual({
      status: 401,
      code: 'NOT_SIGNED_IN',
    });
  }
});

describe('a hub without a page', () => {
  it('says how to get one, in place of the page', async () => {
    const answer = await asking()('/', { 'sec-fetch-site': 'cross-site' });
    expect(answer.status).toBe(503);
    expect(answer.headers.get('content-type')).toBe(
      'text/plain; charset=utf-8'
    );
    expect(answer.headers.get('cache-control')).toBe('no-cache');
    const text = await answer.text();
    expect(text).toContain('pnpm build');
    expect(text).toContain('installer');
    expect(text).not.toContain(root);
  });

  it('names the commands of a demo when it is one', async () => {
    const text = await (await asking(undefined, true)('/')).text();
    expect(text).toContain('mctl hub stop --demo, then mctl hub start --demo');
    expect(await (await asking()('/')).text()).not.toContain('--demo');
  });

  it('is still behind the gate, and has its health', async () => {
    const ask = asking();
    expect((await ask('/', { host: 'evil.test' })).status).toBe(403);
    expect((await ask('/main-1.js')).status).toBe(401);
    expect((await ask('/api/health')).status).toBe(200);
  });
});
