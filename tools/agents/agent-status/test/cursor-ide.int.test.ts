import { execFileSync, spawn } from 'child_process';
import * as fs from 'fs';
import { createRequire } from 'module';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectProtocol, runTool } from '@m-control/test-support';

/**
 * The cursor-ide provider reads databases that reach 10 GB with a synchronous
 * driver. One slow query used to hang the whole tool, so these tests cover the
 * query, the copy limit, and that a hung provider costs only itself.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const nodeRequire = createRequire(__filename);
const store = nodeRequire('../lib/cursor-store.js') as {
  COMPOSER_HEADS_SQL: string;
  composersByKeySql(count: number): string;
  query(
    db: string,
    sql: string,
    params?: unknown[],
    maxCopyBytes?: number
  ): Promise<Array<Record<string, unknown>>>;
  sqliteSupport(version?: string): 'builtin' | 'flag' | 'none';
};

// Not a static import: Vite does not know node:sqlite as a builtin everywhere.
const { DatabaseSync } = nodeRequire(
  'node:sqlite'
) as typeof import('node:sqlite');

let sandbox: string;
let globalDb: string;

function createGlobalStore(rows: Record<string, unknown> = {}): void {
  fs.mkdirSync(path.dirname(globalDb), { recursive: true });
  const db = new DatabaseSync(globalDb);
  db.exec(
    'CREATE TABLE cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)'
  );
  const insert = db.prepare('INSERT INTO cursorDiskKV VALUES (?, ?)');
  for (const [key, value] of Object.entries(rows))
    insert.run(key, JSON.stringify(value));
  db.close();
}

function run(input: Record<string, string>) {
  return runTool(TOOL_DIR, {
    config: {
      'agent-status.claudeProjectsDir': path.join(sandbox, 'claude'),
      'agent-status.cursorIdeDir': path.join(sandbox, 'cursor'),
    },
    input,
    workspaceRoot: sandbox,
    env: { ...process.env, HOME: sandbox, USERPROFILE: sandbox },
  });
}

/** One Claude session, to prove the other providers still report. */
function createClaudeSession(): void {
  const project = path.join(sandbox, 'claude', 'proj');
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(
    path.join(project, 'abcdef1234.jsonl'),
    JSON.stringify({ cwd: '/work/demo', type: 'user' }) + '\n'
  );
}

const providerNamed = (r: ReturnType<typeof run>, id: string) =>
  (r.result?.providers as Array<Record<string, unknown>>).find(
    (p) => p.id === id
  );

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'cursor-ide-'));
  globalDb = path.join(sandbox, 'cursor', 'globalStorage', 'state.vscdb');
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe('cursor store queries', () => {
  it.each([
    ['conversation heads', () => store.COMPOSER_HEADS_SQL, []],
    ['conversations by key', () => store.composersByKeySql(2), ['a', 'b']],
  ])('%s go through the key index, not a table scan', (_name, sql, params) => {
    createGlobalStore();
    const db = new DatabaseSync(globalDb, { readOnly: true });
    const plan = db
      .prepare(`EXPLAIN QUERY PLAN ${sql()}`)
      .all(...params)
      .map((row) => String(row.detail));
    db.close();
    expect(plan.join('\n')).toMatch(/SEARCH cursorDiskKV USING INDEX/);
    expect(plan.join('\n')).not.toMatch(/SCAN/);
  });

  it('returns only conversation records', async () => {
    createGlobalStore({
      'composerData:1': {},
      'composerData:2': {},
      'composerDataX:3': {},
      'bubbleId:4': {},
    });
    const rows = await store.query(globalDb, store.COMPOSER_HEADS_SQL);
    expect(rows.map((r) => r.key)).toEqual([
      'composerData:1',
      'composerData:2',
    ]);
  });

  it('copies a locked database only when it is small enough', async () => {
    createGlobalStore({ 'composerData:1': {} });
    const holder = new DatabaseSync(globalDb);
    holder.exec('BEGIN EXCLUSIVE');
    try {
      const rows = await store.query(globalDb, store.COMPOSER_HEADS_SQL);
      expect(rows).toHaveLength(1);
      await expect(
        store.query(globalDb, store.COMPOSER_HEADS_SQL, [], 10)
      ).rejects.toThrow(/too large to copy/);
    } finally {
      holder.close();
    }
  });

  it.each([
    ['22.4.0', 'none'],
    ['22.5.0', 'flag'],
    ['22.13.0', 'builtin'],
    ['23.3.0', 'flag'],
    ['23.4.0', 'builtin'],
    ['24.21.0', 'builtin'],
  ])('knows how Node %s offers node:sqlite: %s', (version, support) => {
    expect(store.sqliteSupport(version)).toBe(support);
  });
});

describe('cursor-ide provider', { timeout: 30_000 }, () => {
  it('reports a recent chat from the global store', () => {
    createGlobalStore({
      'composerData:chat-0001-aaaa': {
        name: 'Fix login',
        lastUpdatedAt: Date.now(),
        conversation: [{ type: 1 }, { type: 2 }],
      },
      'composerData:chat-0002-bbbb': {
        name: 'Old one',
        lastUpdatedAt: Date.now() - 30 * 24 * 3_600_000,
      },
    });
    const r = run({ providers: 'cursor-ide', showIdle: 'true' });
    expectProtocol(r, 'agent-status');
    expect(providerNamed(r, 'cursor-ide')).toEqual({
      id: 'cursor-ide',
      ok: true,
      count: 1,
    });
    expect(r.result?.agents).toEqual([
      expect.objectContaining({
        provider: 'cursor-ide',
        title: 'Cursor — Fix login',
      }),
    ]);
  });

  // Node.js turns a longer timer into 1 ms. An age that overflows to Infinity
  // becomes null on its way to the child process, and then nothing is recent.
  it.each([
    ['providerTimeoutSeconds', '2147483.648'],
    ['providerTimeoutSeconds', '3000000'],
    ['providerTimeoutSeconds', '1e999'],
    ['maxAgeHours', '1e305'],
  ])('still reports with %s=%s', (key, value) => {
    createClaudeSession();
    createGlobalStore({
      'composerData:chat-0001-aaaa': {
        lastUpdatedAt: Date.now() - 3_600_000,
      },
    });
    const r = run({
      providers: 'claude-code,cursor-ide',
      showIdle: 'true',
      [key]: value,
    });
    expectProtocol(r, 'agent-status');
    for (const id of ['claude-code', 'cursor-ide']) {
      expect(providerNamed(r, id)).toEqual({ id, ok: true, count: 1 });
    }
    expect(r.stderr).toBe('');
  });

  it('takes a chat for active with activeSeconds=1e306', () => {
    createGlobalStore({
      'composerData:chat-0001-aaaa': {
        lastUpdatedAt: Date.now() - 3_600_000,
      },
    });
    // The tool looks for a process with this word in its command line.
    const cursor = spawn(
      process.execPath,
      ['-e', 'setTimeout(() => {}, 60_000)', 'cursor'],
      { stdio: 'ignore' }
    );
    try {
      const r = run({ providers: 'cursor-ide', activeSeconds: '1e306' });
      expectProtocol(r, 'agent-status');
      expect(r.result?.agents).toEqual([
        expect.objectContaining({ status: 'working' }),
      ]);
    } finally {
      cursor.kill();
    }
  });

  it('is skipped, not failed, when Cursor is not installed', () => {
    const r = run({ providers: 'cursor-ide' });
    expectProtocol(r, 'agent-status');
    const provider = providerNamed(r, 'cursor-ide');
    expect(provider).toMatchObject({ ok: false });
    expect(provider).not.toHaveProperty('failed');
  });

  it('is reported as failed when the store is corrupt, and the others still return', () => {
    createClaudeSession();
    fs.mkdirSync(path.dirname(globalDb), { recursive: true });
    fs.writeFileSync(globalDb, 'this is not a database, not even close');
    const r = run({ providers: 'claude-code,cursor-ide' });
    expectProtocol(r, 'agent-status');
    expect(providerNamed(r, 'claude-code')).toMatchObject({ ok: true });
    expect(providerNamed(r, 'cursor-ide')).toMatchObject({
      ok: false,
      failed: true,
      reason: expect.stringContaining('unreadable'),
    });
  });

  // Opening a FIFO nobody writes to blocks inside the native driver, exactly
  // like a query that never ends. Windows has no mkfifo.
  it.skipIf(process.platform === 'win32')(
    'is stopped when it hangs, and the others still return',
    () => {
      createClaudeSession();
      fs.mkdirSync(path.dirname(globalDb), { recursive: true });
      execFileSync('mkfifo', [globalDb]);
      const startedAt = Date.now();
      const r = run({
        providers: 'claude-code,cursor-ide',
        providerTimeoutSeconds: '2',
        debug: 'true',
      });
      expect(Date.now() - startedAt).toBeLessThan(10_000);
      expectProtocol(r, 'agent-status');
      expect(providerNamed(r, 'claude-code')).toMatchObject({
        ok: true,
        count: 1,
      });
      expect(providerNamed(r, 'cursor-ide')).toMatchObject({
        ok: false,
        failed: true,
        reason: expect.stringContaining('timed out after 2 s'),
      });
      // What the provider logged before it hung is not lost.
      expect(r.stdout).toContain('[cursor-ide debug] userDir=');
    }
  );
});
