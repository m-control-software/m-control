import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * `probe-grok-build.mjs` looks at the real conversations of whoever runs it, and its report is
 * pasted into a chat. So a made-up home gets a name, a client, a prompt, an address and a
 * token in every place that the probe opens, and none of them may be in the report.
 */

const SCRIPT = path.join(__dirname, '../scripts/probe-grok-build.mjs');
const USER = 'zofiatester';
const CLIENT = 'zebrabank';
const ID_A = '11111111-2222-4333-8444-555555555555';
const ID_B = '66666666-2222-4333-8444-555555555555';
const TOKEN = ['sk', 'live', 'abcdefghijklmnop1234567890'].join('-');
const PLANTED = [USER, CLIENT, 'mango', 'tool.ps1', TOKEN, '@', ID_A, ID_B];

let root: string;
let home: string;
let appdata: string;
let db: DatabaseSync;
let hooksBefore: string;
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const session = (status: string, blocking: boolean) =>
  JSON.stringify({
    composerId: ID_A,
    name: `Fix the ${CLIENT} mango`,
    status,
    hasBlockingPendingActions: blocking,
    lastUpdatedAt: Date.now(),
    userEmail: `${USER}@${CLIENT}.example`,
    conversation: [{ type: 'user', text: `a mango for ${USER}` }],
    projects: { [CLIENT]: { open: true } },
    files: { [`/home/${USER}/src/${CLIENT}-portal/a.ts`]: { lines: 3 } },
  });

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
  home = path.join(root, 'home', USER);
  appdata = path.join(home, 'AppData', 'Roaming');
  const slug = `c-Users-${USER}-src-${CLIENT}-portal`;
  write(
    path.join(home, '.cursor', 'hooks.json'),
    JSON.stringify({
      version: 1,
      hooks: { stop: [{ command: `/home/${USER}/tool.ps1 mango` }] },
    })
  );
  write(
    path.join(
      home,
      '.cursor',
      'projects',
      slug,
      'agent-transcripts',
      `${ID_A}.jsonl`
    ),
    `${JSON.stringify({ role: 'user', text: `mango for ${CLIENT}` })}\n`
  );
  write(
    path.join(home, '.cursor', 'skills', `${CLIENT}-deploy`, 'SKILL.md'),
    ''
  );
  write(path.join(home, '.cursor', 'worktrees', CLIENT, 'mango.txt'), '');
  write(
    path.join(home, '.grok', 'active_sessions.json'),
    JSON.stringify([
      {
        sessionId: ID_B,
        cwd: `/home/${USER}/${CLIENT}`,
        phase: 'idle',
        accessToken: TOKEN,
      },
    ])
  );
  write(
    path.join(
      appdata,
      'Cursor',
      'User',
      'workspaceStorage',
      'abcdef0123456789abcdef0123456789',
      'workspace.json'
    ),
    JSON.stringify({
      folder: `file:///c%3A/Users/${USER}/src/${CLIENT}-portal`,
    })
  );
  write(
    path.join(root, 'programs', 'cursor', 'resources', 'app', 'product.json'),
    JSON.stringify({
      nameShort: 'Grok Build',
      version: '3.36.1',
      urlProtocol: 'cursor',
    })
  );
  hooksBefore = fs.readFileSync(
    path.join(home, '.cursor', 'hooks.json'),
    'utf8'
  );
  const file = path.join(
    appdata,
    'Cursor',
    'User',
    'globalStorage',
    'state.vscdb'
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(`CREATE TABLE ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB);
    CREATE TABLE cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB);
    CREATE TABLE composerHeaders (composerId TEXT PRIMARY KEY, name TEXT, recency INTEGER, status TEXT);
    CREATE INDEX byRecency ON composerHeaders(recency);`);
  db.prepare('INSERT INTO ItemTable VALUES (?, ?)').run(
    'cursorAuth/accessToken',
    TOKEN
  );
  db.prepare('INSERT INTO ItemTable VALUES (?, ?)').run(
    `composer.${CLIENT}`,
    JSON.stringify({ name: 'mango' })
  );
  db.prepare('INSERT INTO cursorDiskKV VALUES (?, ?)').run(
    `composerData:${ID_A}`,
    session('completed', false)
  );
  db.prepare('INSERT INTO composerHeaders VALUES (?, ?, ?, ?)').run(
    ID_A,
    'mango',
    1,
    'completed'
  );
});
afterAll(() => {
  db.close();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
});

/** Runs the probe, and changes the session while step 4 waits. Gives the report. */
async function probe(): Promise<string> {
  const child = spawn(process.execPath, ['--no-warnings', SCRIPT, '--quick'], {
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      USER,
      USERNAME: USER,
      APPDATA: appdata,
      LOCALAPPDATA: path.join(root, 'none'),
      PROGRAMDATA: path.join(root, 'none'),
      ProgramFiles: path.join(root, 'programs'),
    },
  });
  let seen = '';
  let step = 0;
  child.stdout.on('data', (chunk: Buffer) => {
    seen += chunk.toString();
    while (seen.includes(`>>> ${step + 1} of`)) {
      step += 1;
      if (step === 4)
        db.prepare('UPDATE cursorDiskKV SET value = ? WHERE key = ?').run(
          session('generating', true),
          `composerData:${ID_A}`
        );
      child.stdin.write(step === 5 ? 's\n' : '\n');
    }
  });
  await new Promise((done) => child.on('close', done));
  const dir = path.join(home, '.m-control', 'baseline');
  return fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8');
}

describe('probe-grok-build.mjs', () => {
  let report: string;
  beforeAll(async () => {
    report = await probe();
  }, 60_000);

  it('a report has nothing that was planted in the made-up home', () => {
    const found = PLANTED.filter((word) =>
      report.toLowerCase().includes(word.toLowerCase())
    );
    expect(found).toEqual([]);
  });

  it('a report names the version, the tables, the fields and the words of a session', () => {
    expect(report).toContain('version = 3.36.1');
    expect(report).toContain('urlProtocol = cursor');
    expect(report).toContain('table cursorDiskKV: key*, value');
    expect(report).toContain('newest by: recency, index used: true');
    expect(report).toContain('hooks.stop: 1 (command)');
    expect(report).toContain('[].accessToken: credential field, not read');
  });

  it('a report says what changed between two steps, for the same session', () => {
    expect(report).toContain(
      'session <uuid#1> > status: "completed"  ->  "generating"'
    );
    expect(report).toContain(
      'session <uuid#1> > hasBlockingPendingActions: false  ->  true'
    );
    expect(report).toContain('# 5 approved   skipped');
  });

  it('a folder of the checkouts of the user is not walked', () => {
    expect(report).not.toContain('worktrees');
  });

  it('it changes no file of the made-up home', () => {
    const hooks = path.join(home, '.cursor', 'hooks.json');
    expect(fs.readFileSync(hooks, 'utf8')).toBe(hooksBefore);
    expect(fs.readdirSync(path.join(home, '.cursor')).sort()).toEqual([
      'hooks.json',
      'projects',
      'skills',
      'worktrees',
    ]);
  });
});
