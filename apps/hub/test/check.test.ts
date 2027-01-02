import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  type LogFiles,
  type Source,
  claudeRegistry,
  withoutEntries,
} from '@m-control/agents';
import {
  type ConversationQuery,
  type Device,
  type HookEvent,
  ROUTES,
  type SessionAction,
  type SettingsChange,
} from '@m-control/contracts';
import { readPage } from '../src/adapters/page';
import { StreamSockets } from '../src/adapters/stream-ws';
import { Board } from '../src/app/board';
import { Conversations } from '../src/app/conversations';
import type { Devices } from '../src/app/devices';
import { health } from '../src/app/health';
import type { HookEvents } from '../src/app/hook-events';
import { SCENES } from '../src/app/demo-scenes';
import { Refused } from '../src/app/refused';
import { SessionActions } from '../src/app/session-actions';
import { Settings } from '../src/app/settings';
import { EventStream } from '../src/app/stream';
import { MIGRATIONS } from '../src/adapters/store/migrations';
import { checkHub } from '../src/check';
import { layoutsWith } from './layouts';
import { PAGE_FILES, writePage } from './page-folder';

/** What the installer tries before it switches to a version (`--check`). */

const handlers = (
  devices: Devices,
  _board: Board,
  settings: Settings,
  conversations: Conversations,
  sessionActions: SessionActions,
  hookEvents: Pick<HookEvents, 'take'>
) => ({
  health,
  signIn: ({ code }: { code: string }) => devices.signIn(code),
  changeSettings: (change: SettingsChange) => settings.change(change),
  sessionConversation: (
    _body: undefined,
    { device, query }: { device: Device | null; query: ConversationQuery }
  ) => conversations.read(device, query),
  sessionWindow: (body: SessionAction, { device }: { device: Device | null }) =>
    sessionActions.showWindow(device, body),
  sessionFolder: (body: SessionAction, { device }: { device: Device | null }) =>
    sessionActions.openFolder(device, body),
  hookEvent: (event: HookEvent) => hookEvents.take(event),
});

let root: string;
const page = () => readPage({ root, version: '1.2.3' });

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'hub check-'));
  writePage(root);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

describe('checkHub', () => {
  it('is content with a hub whose health answers', async () => {
    await expect(checkHub(ROUTES, handlers, page())).resolves.toBeUndefined();
  });

  it('is not content with a layout of the store that cannot be made', async () => {
    await expect(
      checkHub(ROUTES, handlers, page(), layoutsWith('fails'))
    ).rejects.toThrow('nowhere');
    await expect(
      checkHub(ROUTES, handlers, page(), layoutsWith('breaks'))
    ).rejects.toThrow('place');
  });

  it('passes on the fault of a health that fails', async () => {
    const broken = () => {
      throw new Error('it has no legs');
    };
    await expect(
      checkHub(
        ROUTES,
        (...parts) => ({ ...handlers(...parts), health: broken }),
        page()
      )
    ).rejects.toThrow('it has no legs');
  });

  it('is not content when the window or the folder of a session is not shown', async () => {
    const broken = vi.spyOn(SessionActions.prototype, 'openFolder');
    broken.mockRejectedValue(new Refused('NOT_FOUND', 'no'));
    await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
      'The window and the folder of a session is answered with 404'
    );
  });

  it('is not content with an answer that the contract does not have', async () => {
    const odd = () => ({ status: 'fine' }) as never;
    await expect(
      checkHub(
        ROUTES,
        (...parts) => ({ ...handlers(...parts), health: odd }),
        page()
      )
    ).rejects.toThrow();
  });

  it('is not content with a health that is not there', async () => {
    // Asked with GET, it is no such route, and whoever is not signed in hears nothing of that.
    const routes = {
      health: { ...ROUTES.health, method: 'POST', body: z.object({}) },
    } as const;
    await expect(checkHub(routes, () => ({ health }), page())).rejects.toThrow(
      '401'
    );
  });

  it('is not content with a health that needs a credential', async () => {
    const routes = {
      ...ROUTES,
      health: { ...ROUTES.health, scope: 'admin' as const },
    };
    await expect(checkHub(routes, handlers, page())).rejects.toThrow('401');
  });

  it('is not content with a route that does not say what it needs', async () => {
    const routes = {
      ...ROUTES,
      signIn: { ...ROUTES.signIn, scope: undefined as never },
    };
    await expect(checkHub(routes, handlers, page())).rejects.toThrow('signIn');
  });

  it('is not content with a stream that says nothing, or that fails', async () => {
    const open = vi.spyOn(EventStream.prototype, 'open');
    open.mockReturnValue(() => undefined);
    await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
      'The stream'
    );
    open.mockImplementation(() => {
      throw new Error('it has no water');
    });
    await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
      'no water'
    );
  });

  it('is not content when a device that is removed goes on, or nobody is told', async () => {
    const end = vi.spyOn(StreamSockets.prototype, 'endDevice');
    end.mockReturnValue(0);
    await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
      'a browser that is removed'
    );
    end.mockRestore();
    vi.spyOn(Board.prototype, 'removeDevice').mockReturnValue(undefined);
    await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
      'another browser'
    );
  });

  it('is not content without the change of a setting, or with one that says no', async () => {
    const { health: healthRoute, signIn } = ROUTES;
    const routes = { health: healthRoute, signIn };
    await expect(checkHub(routes, handlers, page())).rejects.toThrow(
      'A browser that changes a limit is answered with 404'
    );
    await expect(
      checkHub(
        ROUTES,
        (...parts) => ({
          ...handlers(...parts),
          changeSettings: () => {
            throw new Refused('NOT_FOUND', 'There is no such setting.');
          },
        }),
        page()
      )
    ).rejects.toThrow('A browser that changes a limit');
  });

  it('leaves no timer behind: the installer waits for the end of its process', async () => {
    // Only those that it starts: how many the whole process has changes at any moment, and can hide one.
    const left = new Map<unknown, string>();
    const { setTimeout: start, clearTimeout: stop } = globalThis;
    const starts = vi.spyOn(globalThis, 'setTimeout');
    starts.mockImplementation(((act: () => void, ms: number) => {
      const timer = start(() => {
        left.delete(timer);
        act();
      }, ms);
      left.set(timer, `${ms} ms`);
      return timer;
    }) as typeof setTimeout);
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation((timer) => {
      left.delete(timer);
      stop(timer);
    });
    await checkHub(ROUTES, handlers, page());
    expect(starts).toHaveBeenCalledWith(expect.any(Function), 1000);
    expect([...left.values()]).toEqual([]);
  });

  it('is not content when the event of a hook reaches no session', async () => {
    await expect(
      checkHub(
        ROUTES,
        (...parts) => ({
          ...handlers(...parts),
          hookEvent: () => ({ taken: true as const }),
        }),
        page()
      )
    ).rejects.toThrow('a hook says that it waits is answered with done');
    const { hookEvent, ...without } = ROUTES;
    await expect(checkHub(without, handlers, page())).rejects.toThrow(
      'The event of a hook from the command line is answered with 404'
    );
    const open = { ...ROUTES, hookEvent: { ...hookEvent, scope: 'status' } };
    await expect(
      checkHub(open as unknown as typeof ROUTES, handlers, page())
    ).rejects.toThrow();
  });

  it('is not content when the command line may change a setting', async () => {
    const routes = {
      ...ROUTES,
      changeSettings: { ...ROUTES.changeSettings, scope: 'status' as const },
    };
    await expect(checkHub(routes, handlers, page())).rejects.toThrow(
      'The command line that changes a limit is answered with 200'
    );
  });

  it('is not content when no other browser hears of a changed setting', async () => {
    const show = vi.spyOn(Board.prototype, 'putSettings');
    show.mockReturnValue(undefined);
    await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
      'The stream of a browser while a limit changes'
    );
  });

  it('is not content with a scene of the demo that the contract refuses', async () => {
    const [good] = SCENES.day.first;
    const check = (change: object) =>
      checkHub(ROUTES, handlers, page(), MIGRATIONS, {
        day: SCENES.day,
        odd: { first: [good], then: [{}, { 1: change }] },
      });
    await expect(check({ status: 'idle' })).resolves.toBeUndefined();
    await expect(check({ status: 'sleeping' })).rejects.toThrow(
      /frame 2 of "odd"/
    );
  });

  describe('and the reading of sessions', () => {
    const check = (read: typeof claudeRegistry) =>
      checkHub(ROUTES, handlers, page(), MIGRATIONS, SCENES, read);

    it('tries it without a file, a process and a program', async () => {
      const kill = vi.spyOn(process, 'kill');
      const list = vi.spyOn(fs.promises, 'readdir');
      await expect(check(claudeRegistry)).resolves.toBeUndefined();
      expect(kill).not.toHaveBeenCalled();
      expect(list).not.toHaveBeenCalled();
    });

    it('reads the end of a log that is only there', async () => {
      const open = vi.spyOn(fs.promises, 'open');
      const logs: string[] = [];
      await check((of) =>
        claudeRegistry({
          ...of,
          logs: {
            ...of.logs,
            readEnd: (folder, name, bytes) => {
              logs.push(name);
              return of.logs.readEnd(folder, name, bytes);
            },
          },
        })
      );
      expect(logs).toHaveLength(1);
      expect(open).not.toHaveBeenCalled();
    });

    it.each<[string, Partial<LogFiles>]>([
      ['finds no log', { folders: async () => null }],
      [
        'finds no end of a turn in it',
        { readEnd: async () => ({ text: '{}\n', isWhole: true }) },
      ],
      ['cannot open it', { readEnd: () => Promise.reject(new Error('zebra')) }],
    ])('is not content with a reader that %s', async (_what, broken) => {
      await expect(
        check((of) =>
          claudeRegistry({ ...of, logs: { ...of.logs, ...broken } })
        )
      ).rejects.toThrow('sessions that were read');
    });

    it.each<[string, Partial<Source>]>([
      ['cannot give a conversation', { conversation: undefined }],
      [
        'gives no entry of one',
        {
          conversation: async () => ({
            part: withoutEntries('not-yet'),
            because: null,
          }),
        },
      ],
      [
        'throws while it reads one',
        { conversation: () => Promise.reject(new Error('zebra')) },
      ],
    ])('is not content with a reader that %s', async (_what, broken) => {
      await expect(
        check((of) => ({ ...claudeRegistry(of), ...broken }))
      ).rejects.toThrow('The conversation of a session for a browser');
    });

    // A real hub leaves it out and goes on. A trial is there to find it.
    it('is not content with a reader that makes an entry without its text', async () => {
      await expect(
        check((of) => ({
          ...claudeRegistry(of),
          conversation: async () => ({
            part: {
              ...withoutEntries('not-yet'),
              readable: 'yes' as const,
              entries: [
                {
                  ...{ kind: 'said', id: '0.0', at: null, by: 'user' },
                  ...{ text: '', cut: 0, failed: false },
                } as const,
              ],
            },
            because: null,
          }),
        }))
      ).rejects.toThrow('because of its "text"');
    });

    it('is not content when the command line gets a conversation', async () => {
      await expect(
        checkHub(
          ROUTES,
          (...parts) => ({
            ...handlers(...parts),
            // As if everybody was a browser.
            sessionConversation: (_body, { query }) =>
              parts[3].read(
                parts[0].known().find(({ client }) => client === 'browser')!,
                query
              ),
          }),
          page()
        )
      ).rejects.toThrow(
        'The same for the command line is answered with user: m-control-trial'
      );
    });

    it('is not content when the label of the profile gets lost', async () => {
      await expect(
        check((of) => claudeRegistry({ ...of, label: null }))
      ).rejects.toThrow('sessions that were read');
    });

    it('is not content with a reader that is refused', async () => {
      await expect(
        check((of) => ({ ...claudeRegistry(of), freshMs: 1000 }))
      ).rejects.toThrow('freshMs');
    });

    it.each<[string, () => Promise<never>]>([
      [
        'gives nothing',
        async () =>
          ({ absent: false, sessions: [], notRead: [], missing: [] }) as never,
      ],
      ['gives no answer that counts', async () => ({}) as never],
      ['throws', () => Promise.reject(new Error('zebra'))],
      ['never answers', () => new Promise(() => {})],
    ])(
      'is not content with a reader that %s',
      async (_what, read) => {
        await expect(
          check((of) => ({ ...claudeRegistry(of), read }))
        ).rejects.toThrow('sessions that were read');
        // The last one has the 5 s of a read.
      },
      20_000
    );
  });

  describe('and the page', () => {
    it.each(['main-1.js', 'styles-1.css', 'favicon.ico', 'brand/logo.svg'])(
      'is not content when the page names %s and it is not there',
      async (name) => {
        fs.rmSync(path.join(writePage(root), name));
        await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
          `names /${name}`
        );
      }
    );

    it('is not content with a page that has no script', async () => {
      const html = PAGE_FILES['index.html'].replace(/<script.*<.script>/, '');
      writePage(root, { 'index.html': html });
      await expect(checkHub(ROUTES, handlers, page())).rejects.toThrow(
        'no script'
      );
    });

    it('is not content without one', async () => {
      await expect(checkHub(ROUTES, handlers, [])).rejects.toThrow('The page');
    });

    it('is not content when nothing protects it', async () => {
      const open = page().map((file) => ({
        ...file,
        headers: { etag: file.headers.etag },
      }));
      await expect(checkHub(ROUTES, handlers, open)).rejects.toThrow(
        'what a browser may do'
      );
    });

    it('is not content when another site gets a file of it', async () => {
      const open = page().map((file) => ({ ...file, scope: 'page' as const }));
      await expect(checkHub(ROUTES, handlers, open)).rejects.toThrow(
        'for another site'
      );
    });
  });
});
