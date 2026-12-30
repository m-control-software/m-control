import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  get,
  newInstalledBox,
  signIn,
  until,
  useHubBuild,
} from './hub-sandbox';

/** The page of the dashboard, from a hub that runs as a process of its own. */

useHubBuild();

const VERSION = '1.2.3-aaaaaaa';

describe('the page of a hub', { timeout: 120_000 }, () => {
  it('is served from memory: the folder of the version can go', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [VERSION, '1.2.3-bbbbbbb']);
    const { port } = await box.started();
    const before = await get(port, '/');
    expect(before.status).toBe(200);
    expect(before.body).toContain(`content="${VERSION}"`);

    const folder = box.inHome('app', VERSION);
    fs.rmSync(folder, { recursive: true, maxRetries: 10 });
    expect(await get(port, '/')).toEqual(before);
    expect(await get(port, '/main.js')).toEqual({
      status: 200,
      body: 'the script',
    });
  });

  it('can be missing: the hub runs, and says so in its place', async ({
    onTestFinished,
  }) => {
    const box = newInstalledBox(onTestFinished, [VERSION, '1.2.3-bbbbbbb']);
    const bundle = box.inHome('app', VERSION, 'apps/hub/dist/bundle');
    fs.rmSync(path.join(bundle, 'page'), { recursive: true, maxRetries: 10 });
    const { port } = await box.started();
    const page = await get(port, '/');
    expect(page.status).toBe(503);
    expect(page.body).toContain('run the installer again');
    expect((await get(port, '/api/health')).status).toBe(200);
    const credential = await signIn(box.state, port);
    const known = await get(port, '/api/none', { credential });
    expect(known.status).toBe(404);

    await until('it says that it has started', () =>
      box.logLines().some(({ event }) => event === 'started')
    );
    const about = box.logLines().filter(({ event }) => /page/.test(`${event}`));
    expect(about).toEqual([
      {
        time: expect.any(String),
        level: 'error',
        event: 'page-not-read',
        error: 'Error',
        code: 'ENOENT',
        at: expect.any(Array),
      },
    ]);
    // Neither the folder nor the home.
    expect(JSON.stringify(about)).not.toContain(path.basename(box.home));
  });

  it.for([
    ['something in it leads out of the version', '/more/notes.txt'],
    ['a file of it is where the routes are', '/api/notes.txt'],
  ])('is none when %s', async ([, target], { onTestFinished }) => {
    const box = newInstalledBox(onTestFinished, [VERSION, '1.2.3-bbbbbbb']);
    const page = box.inHome('app', VERSION, 'apps/hub/dist/bundle/page');
    const isLink = target.startsWith('/more/');
    const folder = isLink ? box.inHome('private') : path.join(page, 'api');
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'notes.txt'), 'MARKER');
    if (isLink) fs.symlinkSync(folder, path.join(page, 'more'), 'junction');
    const { port } = await box.started();
    expect((await get(port, '/')).status).toBe(503);
    const answer = await get(port, target);
    expect(answer.status).toBe(401);
    expect(answer.body).not.toContain('MARKER');
    expect((await get(port, '/api/health')).status).toBe(200);
    expect(box.logLines()).toContainEqual(
      expect.objectContaining({ event: 'page-not-read', code: 'PAGE_FILE' })
    );
  });
});
