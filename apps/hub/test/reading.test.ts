import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { ClaudeNotice, ConversationFault, Fault } from '@m-control/agents';
import { ConfigError } from '@m-control/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Board } from '../src/app/board';
import {
  readRealSessions,
  tellConversation,
  tellFault,
  tellNotice,
} from '../src/reading';
import { HUB } from './entities';

/** The lines of a log. */
function newLog() {
  const lines: unknown[][] = [];
  return { lines, write: (...line: unknown[]) => void lines.push(line) };
}

describe('the log of the reading', () => {
  it.each<[ClaudeNotice, unknown[]]>([
    [
      { about: 'folder', source: 'claude', is: 'home' },
      ['info', 'claude-folder', { source: 'claude', is: 'home' }],
    ],
    [
      { about: 'folder', source: 'claude-2', is: 'config' },
      ['info', 'claude-folder', { source: 'claude-2', is: 'config' }],
    ],
    [
      { about: 'folder', source: 'claude', is: 'network' },
      ['warn', 'claude-folder', { source: 'claude', is: 'network' }],
    ],
    [
      { about: 'start-times', is: 'ready', pid: 7 },
      ['info', 'start-times', { is: 'ready', helper: 7 }],
    ],
    [
      { about: 'start-times', is: 'off' },
      ['info', 'start-times', { is: 'off' }],
    ],
    [
      { about: 'start-times', is: 'silent' },
      ['warn', 'start-times', { is: 'silent' }],
    ],
    [
      { about: 'start-times', is: 'given-up' },
      ['warn', 'start-times', { is: 'given-up' }],
    ],
    [
      { about: 'session-log', source: 'claude-2', is: 'too-long', pid: 12 },
      [
        'warn',
        'session-log-not-read',
        { source: 'claude-2', is: 'too-long', pid: 12 },
      ],
    ],
  ])('has %j', (notice, line) => {
    const log = newLog();
    tellNotice(log, notice);
    expect(log.lines).toEqual([line]);
  });

  const fault: Fault = {
    source: 'claude',
    reason: 'late',
    pid: null,
    field: null,
    error: null,
  };
  const zebra = Object.assign(new Error("EACCES, scandir '/zebra'"), {
    code: 'EACCES',
    path: '/zebra',
  });
  it.each<[Partial<ConversationFault>, object]>([
    [{ is: 'not-opened' }, { is: 'not-opened' }],
    [
      { is: 'late', pid: null },
      { is: 'late', pid: null },
    ],
    // Of an error, the name and the code.
    [
      { is: 'threw', error: zebra },
      { is: 'threw', error: 'Error', code: 'EACCES' },
    ],
  ])('has a conversation that could not be read: %j', (change, fields) => {
    const log = newLog();
    const all = { source: 'claude-2', is: 'busy', pid: 12, error: null };
    tellConversation(log, { ...all, ...change } as ConversationFault);
    expect(log.lines).toMatchObject([
      [
        'warn',
        'session-conversation-not-read',
        { source: 'claude-2', pid: 12, ...fields },
      ],
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('zebra');
  });

  it.each<[Partial<Fault>, unknown[]]>([
    [{}, ['error', 'source-failed', { source: 'claude', reason: 'late' }]],
    [
      { reason: 'threw', error: zebra },
      [
        'error',
        'source-failed',
        {
          source: 'claude',
          reason: 'threw',
          error: 'Error',
          code: 'EACCES',
          at: expect.any(Array),
        },
      ],
    ],
    [
      { reason: 'unreadable', pid: 12 },
      [
        'warn',
        'session-not-read',
        { source: 'claude', reason: 'unreadable', pid: 12, field: null },
      ],
    ],
    [
      { reason: 'invalid', pid: 12, field: 'since' },
      [
        'warn',
        'session-not-read',
        { source: 'claude', reason: 'invalid', pid: 12, field: 'since' },
      ],
    ],
  ])('has of a fault %j only its words', (change, line) => {
    const log = newLog();
    tellFault(log, { ...fault, ...change });
    expect(log.lines).toEqual([line]);
    expect(JSON.stringify(log.lines)).not.toContain('zebra');
  });
});

describe('the sessions of this machine', () => {
  let home: string;
  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'hub zebra-'));
    fs.mkdirSync(path.join(home, '.claude', 'sessions'), { recursive: true });
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  const start = (env = {}) => {
    const board = new Board();
    const log = newLog();
    const reading = readRealSessions({
      board,
      hubId: HUB,
      log,
      env: { M_CONTROL_START_TIMES: 'off', ...env },
      home,
      platform: process.platform,
    });
    return { board, log, reading };
  };
  const until = async (check: () => boolean) => {
    while (!check()) await new Promise((resolve) => setTimeout(resolve, 5));
  };
  const file = () =>
    path.join(home, '.claude', 'sessions', `${process.pid}.json`);

  it('get onto the board, and nothing of them into the log', async () => {
    fs.writeFileSync(
      file(),
      JSON.stringify({
        sessionId: 'zebra',
        status: 'idle',
        cwd: path.join(home, 'zebra-shop'),
        name: 'zebra title',
        nameSource: 'user',
        zebra: 'zebra',
      })
    );
    const { board, log, reading } = start();
    await until(() => board.all('sessions').length > 0);
    reading.stop();
    expect(board.all('sessions')).toMatchObject([
      {
        hubId: HUB,
        status: 'idle',
        project: 'zebra-shop',
        title: 'zebra title',
        sensitivity: 'local-only',
      },
    ]);
    expect(log.lines.map(([, event]) => event)).toEqual([
      'claude-folder',
      'start-times',
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('zebra');
  });

  it('keep no hub alive that stops', () => {
    // Only the timers that keep a process alive are in this list.
    const timers = () =>
      process.getActiveResourcesInfo().filter((what) => what === 'Timeout')
        .length;
    const before = timers();
    const { reading } = start();
    const during = timers();
    reading.stop();
    expect(during).toBe(before);
  });

  it('that cannot be read are in the log by their PID', async () => {
    fs.writeFileSync(file(), '{"token":"zebra');
    const { board, log, reading } = start();
    await until(() => log.lines.length > 2);
    reading.stop();
    expect(board.all('sessions')).toMatchObject([{ status: 'unknown' }]);
    expect(log.lines[2]).toEqual([
      'warn',
      'session-not-read',
      {
        source: 'claude',
        reason: 'unreadable',
        pid: process.pid,
        field: null,
      },
    ]);
  });

  it('get the end of their log read, and nothing of it into the log of the hub', async () => {
    const id = 'zebra-session';
    const project = path.join(home, '.claude', 'projects', '-zebra-shop');
    fs.mkdirSync(project, { recursive: true });
    const log = path.join(project, `${id}.jsonl`);
    const line = (change: object) =>
      `${JSON.stringify({
        type: 'assistant',
        timestamp: new Date().toISOString(),
        credential: 'zebra',
        message: { content: [{ type: 'text', text: 'zebra' }] },
        ...change,
      })}\n`;
    const says = (status: string) =>
      fs.writeFileSync(file(), JSON.stringify({ sessionId: id, status }));
    says('busy');
    const { board, log: written, reading } = start();
    const status = () => board.all('sessions')[0]?.status;
    await until(() => status() === 'working');
    fs.writeFileSync(log, line({ isApiErrorMessage: true }));
    says('idle');
    await until(() => status() === 'failed');
    // No message is in what is read of this one.
    fs.writeFileSync(log, `"${'zebra'.repeat(60_000)}"\n`);
    await until(() => status() === 'idle');
    reading.stop();
    expect(written.lines.slice(2)).toEqual([
      [
        'warn',
        'session-log-not-read',
        { source: 'claude', is: 'too-long', pid: process.pid },
      ],
    ]);
    expect(
      JSON.stringify([written.lines, board.all('sessions')])
    ).not.toContain('zebra');
    // Three reads, a second apart.
  }, 30_000);

  describe('with a user config', () => {
    /** A session of this process in a config folder. */
    const write = (folder: string) => {
      const config = path.join(home, folder);
      fs.mkdirSync(path.join(config, 'sessions'), { recursive: true });
      fs.writeFileSync(
        path.join(config, 'sessions', `${process.pid}.json`),
        JSON.stringify({ status: 'idle' })
      );
      return config;
    };
    const configure = (content: unknown) => {
      fs.mkdirSync(path.join(home, '.m-control'), { recursive: true });
      fs.writeFileSync(
        path.join(home, '.m-control', 'config.json'),
        typeof content === 'string' ? content : JSON.stringify(content)
      );
    };
    const withProfiles = (profiles: unknown, more = {}) =>
      configure({
        configVersion: 1,
        agents: { claude: { profiles } },
        ...more,
      });
    /** The labels on the board when there are so many sessions, and the log. */
    async function labels(count: number, env = {}) {
      const { board, log, reading } = start(env);
      await until(() => board.all('sessions').length >= count);
      reading.stop();
      const all = board.all('sessions').map(({ profile }) => profile);
      const lines = log.lines.filter(([, event]) => event !== 'start-times');
      const { isConfigUsed } = reading;
      return { labels: all.sort(), isConfigUsed, lines };
    }
    const HOME = ['info', 'claude-folder', { source: 'claude', is: 'home' }];

    it('has the sessions of every profile, each with its label', async () => {
      write('.claude');
      const first = write('zebra-1');
      const third = write('zebra-3');
      withProfiles(
        [
          { label: 'zebra work', dir: first },
          { label: 'zebra private' },
          { dir: third },
        ],
        // A mistake for the tools, which `mctl` refuses.
        { runtimes: 'zebra' }
      );
      const found = await labels(3, { CLAUDE_CONFIG_DIR: write('zebra-4') });
      expect(found.labels).toEqual([null, 'zebra private', 'zebra work']);
      expect(found.isConfigUsed).toBe(true);
      expect(found.lines).toEqual([
        ['info', 'claude-folder', { source: 'claude-1', is: 'config' }],
        HOME,
        ['info', 'claude-folder', { source: 'claude-3', is: 'config' }],
      ]);
    });

    it('is a hub of before without a list', async () => {
      write('.claude');
      configure({ configVersion: 1, tools: { some: 'zebra' } });
      const found = await labels(1);
      expect(found).toEqual({
        labels: [null],
        isConfigUsed: true,
        lines: [HOME],
      });
    });

    it.each<[string, () => void, string]>([
      [
        'is no JSON',
        () => configure('{ "configVersion": 1, "token": zebra-98765 }'),
        'file',
      ],
      [
        'has another version',
        () => configure({ configVersion: 'zebra' }),
        'file',
      ],
      [
        'cannot be read',
        () =>
          fs.mkdirSync(path.join(home, '.m-control', 'config.json'), {
            recursive: true,
          }),
        'file',
      ],
      [
        'has one wrong entry',
        () =>
          withProfiles([
            { label: 'zebra', dir: write('zebra-1') },
            { label: 'zebra', dir: 'zebra-2' },
          ]),
        'profiles',
      ],
    ])(
      'that %s, is a hub of before that says so',
      async (_what, prepare, because) => {
        write('.claude');
        prepare();
        const found = await labels(1);
        expect(found.labels).toEqual([null]);
        expect(found.isConfigUsed).toBe(false);
        expect(found.lines).toEqual([
          ['warn', 'config-not-used', expect.objectContaining({ because })],
          HOME,
        ]);
        expect(JSON.stringify(found.lines)).not.toMatch(/zebra|98765/);
      }
    );
  });

  it('are not read with a setting that nobody knows', () => {
    expect(() => start({ M_CONTROL_START_TIMES: 'no' })).toThrow(ConfigError);
  });
});
