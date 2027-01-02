import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { DatabaseSync } from 'node:sqlite';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

/**
 * `probe-grok-build.mjs` reads the real conversations of whoever runs it, and its report is pasted
 * into a chat. So a made-up home has a name of its own in every place that the probe opens. Each
 * begins with `zq`, or is one of the last in `PLANTED`, and none of them may be in the report.
 */

const SCRIPT = path.join(__dirname, '../scripts/probe-grok-build.mjs');
const FIRST = '11111111-2222-4333-8444-555555555555';
const SECOND = '66666666-2222-4333-8444-555555555555';
const TOKEN = ['sk', 'live', 'abcdefghijklmnop1234567890'].join('-');
const PLANTED =
  /zq\w*|Łódź\w*|\bpzu\w*|\bjo\b|Kowalska|mango|sk-live|1111|6666|@|%40|c%3A|[A-Z]:\\|[/\\](?:home|users)\b/gi;

type Json = Record<string, unknown>;
const message = (name: string, status: string, more: Json = {}): Json => ({
  type: 2,
  text: 'a mango for zqbubbletext',
  createdAt: new Date().toISOString(),
  toolFormerData: {
    name,
    status,
    params: JSON.stringify({ command: 'zqcommand', zqargument: 'mango' }),
    additionalData: { zqnested: { zqdeep: 'zqvalue' } },
    ...more,
  },
});

/** A home of the app as it is known, with the database in WAL mode, open as the app keeps it. */
class App {
  readonly root = fs.mkdtempSync(path.join(os.tmpdir(), 'zqtmp-'));
  readonly home = path.join(this.root, 'home', 'jo');
  readonly appdata = path.join(this.home, 'AppData', 'Roaming');
  readonly store = path.join(
    this.appdata,
    'Cursor/User/globalStorage/state.vscdb'
  );
  readonly db: DatabaseSync;
  child?: ChildProcess;

  constructor() {
    fs.mkdirSync(path.dirname(this.store), { recursive: true });
    this.db = new DatabaseSync(this.store);
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB);
      CREATE TABLE cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB);
      CREATE TABLE composerHeaders (composerId TEXT PRIMARY KEY, workspaceId TEXT, recency INTEGER,
        isArchived INTEGER, zqcolumn TEXT, value TEXT);
      CREATE INDEX byRecency ON composerHeaders (recency, composerId);
      CREATE TABLE zqtable (key TEXT UNIQUE, "zq Łódź" TEXT);`);
  }

  write(file: string, text: string | Json): void {
    const to = path.join(this.home, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(
      to,
      typeof text === 'string' ? text : JSON.stringify(text)
    );
  }

  item(table: string, key: string, value: string | Json | Buffer): void {
    const stored =
      typeof value === 'string' || Buffer.isBuffer(value)
        ? value
        : JSON.stringify(value);
    this.db
      .prepare(`INSERT OR REPLACE INTO ${table} VALUES (?, ?)`)
      .run(key, stored);
  }

  /** An agent: 70 fields, more than any limit that a probe might set for a map of names. */
  agent(id: string, status: string, blocking: boolean, more: Json = {}): void {
    const rest = Object.fromEntries(
      Array.from({ length: 62 }, (_, i) => [`zqfield${i}`, false])
    );
    this.item(
      'cursorDiskKV',
      `composerData:${id}`,
      // As bytes, which the app does for some rows.
      Buffer.from(
        JSON.stringify({
          ...rest,
          name: 'zqtitle',
          composerId: id,
          lastUpdatedAt: Date.now(),
          originalFileStates: Object.fromEntries(
            ['a', 'b', 'c', 'd', 'e', 'f'].map((f) => [
              `file:///c%3A/zqclient/${f}.ts`,
              { content: 'mango' },
            ])
          ),
          status,
          ...more,
        })
      )
    );
    this.db
      .prepare(
        'INSERT OR REPLACE INTO composerHeaders VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        'zqworkspace',
        Date.now(),
        0,
        'zqcell',
        JSON.stringify({
          name: 'Kowalska',
          hasBlockingPendingActions: blocking,
          agentLocation: 'zqcity',
          environment: 'zqenv-prod',
          userEmail: `jo@${'zqmail.example'}`,
          accessToken: TOKEN,
          workspaceIdentifier: { uri: { fsPath: 'C:\\zq path\\Łódź' } },
        })
      );
  }

  get reports(): string[] {
    const dir = path.join(this.home, '.m-control', 'baseline');
    return fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      : [];
  }

  /** Waits until the newest report has a text, as the app would go on while the probe looks. */
  async until(text: string): Promise<void> {
    await vi.waitFor(() => expect(this.reports.at(-1) ?? '').toContain(text), {
      timeout: 10_000,
      interval: 20,
    });
  }

  /** Starts the probe; `at` is what happens in the app in each step. Gives what was on the screen. */
  async probe(at: Record<number, () => Promise<void> | void>): Promise<string> {
    const child = spawn(process.execPath, [SCRIPT, '--quick'], {
      env: {
        ...process.env,
        HOME: this.home,
        USERPROFILE: this.home,
        APPDATA: this.appdata,
        LOCALAPPDATA: path.join(this.root, 'none'),
        PROGRAMDATA: path.join(this.root, 'ProgramData'),
      },
    });
    this.child = child;
    let screen = '';
    let step = 0;
    let turn = Promise.resolve();
    child.stderr.on('data', (chunk: Buffer) => (screen += chunk.toString()));
    child.stdout.on('data', (chunk: Buffer) => {
      screen += chunk.toString();
      while (screen.includes(`>>> ${step + 1} of`)) {
        step += 1;
        const mine = step;
        turn = turn
          .then(() => at[mine]?.())
          .then(() => void child.stdin.write('\n'));
      }
    });
    await new Promise((done) => child.on('close', done));
    await turn;
    return screen;
  }

  end(): void {
    this.child?.kill('SIGKILL');
    if (this.db.isOpen) this.db.close();
    fs.rmSync(this.root, { recursive: true, force: true, maxRetries: 10 });
  }
}

describe('probe-grok-build.mjs on the store of the app', () => {
  let app: App;
  let report: string;
  let screen: string;

  beforeAll(async () => {
    app = new App();
    const slug = 'c-Users-jo-src-zqslug-pzu';
    const transcript = `.cursor/projects/${slug}/agent-transcripts/${FIRST}/${FIRST}.jsonl`;
    const said = `${JSON.stringify({
      role: 'user',
      message: {
        content: [
          { type: 'text', text: 'mango' },
          { type: 'tool_use', name: 'zqtool', input: { zqinput: 'pzu' } },
        ],
      },
    })}\n`;
    const hooks = {
      version: 'zqversion',
      hooks: {
        stop: [{ type: 'zqtype', command: 'C:\\zq\\tool.ps1' }, {}],
        zqevent: [{}],
      },
    };
    app.write(transcript, said);
    app.write('.cursor/hooks.json', hooks);
    app.write('../../ProgramData/Cursor/hooks.json', '{ zqbroken');
    app.write('.cursor/mcp.json', { mcpServers: { 'zqacme-jira': {} } });
    app.write('.grok/auth.json', { key: TOKEN });
    app.write('.cursor/zqdirect.md', 'mango');
    app.item('ItemTable', 'cursorAuth/accessToken', TOKEN);
    app.item('ItemTable', 'zqextension.zqview', { zq: 1 });
    app.item('ItemTable', 'composer.pzu', { pzuPortal: 1, type: 'pzu' });
    app.item('cursorDiskKV', 'zqprefix:zqrest', { zq: 1 });
    app.item('cursorDiskKV', 'zqnoseparator', 'zq');
    app.item('cursorDiskKV', `agentKv:blob:zq${TOKEN}`, { role: 'zqrole' });
    app.item('zqtable', 'agent.zq', 'zqplain');
    app.agent(FIRST, 'completed', false, { subtitle: 'pzu' });

    let other: DatabaseSync | undefined;
    const bubble = `bubbleId:${FIRST}:22222222-2222-4333-8444-555555555555`;
    screen = await app.probe({
      1: () => {
        app.write('.cursor/projects/zqnew/mcps/zqserver.json', 'zq');
        app.write('.cursor/projects/zqnew/agent-tools/zqfile.txt', 'zq');
        other = new DatabaseSync(path.join(app.home, '.cursor/zqother.db'));
        other.exec(
          'PRAGMA journal_mode = WAL; CREATE TABLE sessions (key TEXT UNIQUE, zqcol TEXT)'
        );
      },
      2: async () => {
        app.agent(FIRST, 'generating', true, { subtitle: 'zqother' });
        app.item(
          'cursorDiskKV',
          bubble,
          message('run_terminal_command_v2', 'loading')
        );
        await app.until('"loading"');
        app.agent(FIRST, 'generating', false);
        app.item(
          'cursorDiskKV',
          bubble,
          message('run_terminal_command_v2', 'completed', {
            userDecision: 'accepted',
          })
        );
        await app.until('"accepted"');
      },
      3: () => {
        app.agent(SECOND, 'zqbegun', true, { zqflag: false });
        app.item(
          'cursorDiskKV',
          `bubbleId:${SECOND}:33333333-2222-4333-8444-555555555555`,
          message('mcp-zqacme-ask', 'zqtoolstatus')
        );
      },
      4: () => {
        app.agent(FIRST, 'aborted', false);
        app.write(
          transcript,
          `${said}${JSON.stringify({ type: 'turn_ended', status: 'aborted', error: 'zqfailure mango' })}\n`
        );
      },
      5: () => app.agent(SECOND, 'zqstatus', false, { zqflag: true }),
    });
    other?.close();
    [report] = app.reports;
  }, 60_000);
  afterAll(() => app.end());

  it('a report has nothing that was planted in the made-up home', () => {
    expect(report.match(PLANTED) ?? []).toEqual([]);
  });

  it('a report has only words that are written in the script', () => {
    const own = new Set(
      fs
        .readFileSync(SCRIPT, 'utf8')
        .toLowerCase()
        .match(/[\p{L}\p{N}_]+/gu)
    );
    const words = report
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*/gu);
    expect([...new Set(words)].filter((word) => !own.has(word))).toEqual([]);
  });

  it('the screen names the unknown words of a state once, at the end, and nothing else that was planted', () => {
    const [before, asked] = screen.split('One thing more');
    expect(before.match(PLANTED) ?? []).toEqual([]);
    expect(asked).toMatch(/<word#\d+> = zqtoolstatus/);
    expect(asked).toMatch(/<field#\d+> = zqflag/);
    expect(asked).not.toMatch(/mango|zqtitle|zqcommand|zqnested|sk-live/);
  });

  it('a change that is only in the WAL is seen, in an entry with more than 64 fields', () => {
    expect(report).toContain('value.hasBlockingPendingActions: false -> true');
    expect(report).toContain('value.hasBlockingPendingActions: true -> false');
    expect(report).toContain('status: "completed" -> "generating"');
    expect(report).toContain('status: "generating" -> "aborted"');
  });

  it('a message says which tool waits, and how it went on', () => {
    expect(report).toContain('toolFormerData.name: "run_terminal_command_v2"');
    expect(report).toContain('toolFormerData.status: "loading" -> "completed"');
    expect(report).toContain(
      'toolFormerData.userDecision: absent -> "accepted"'
    );
  });

  it('a word that is on no list has a number, so that a change of it is seen', () => {
    expect(report).toMatch(/ {4}status: <word#\d+> -> <word#\d+>/);
  });

  it('a transcript says how a turn ended', () => {
    expect(report).toMatch(
      /transcript line 2\n {4}type: "turn_ended"\n {4}status: "aborted"\n {4}error: text, short/
    );
  });

  it('a hooks file is its known events and how many entries they have', () => {
    expect(report).toContain(
      'hooks of the user: a file; stop 2; unknown events 1'
    );
    expect(report).toContain('hooks of the organization: not readable');
  });

  it('a report says where else to look: files that grew, tables and beginnings of keys', () => {
    expect(report).toContain(
      'file changed: home/.cursor/projects/<name>/agent-tools/<name>.txt'
    );
    expect(report).toContain('file changed: home/.cursor/<name>.db');
    expect(report).toContain(
      'Roaming/Cursor/User/globalStorage/state.vscdb-wal'
    );
    expect(report).toMatch(/database home\/\.cursor\/<name>\.db\n {2}table/);
    expect(report).toMatch(/table <field#\d+>: key, <field#\d+>/);
    expect(report).toMatch(
      /begin with <field#\d+>, one of them: <field#\d+> 1\n/
    );
    expect(report).toContain(
      'keys that begin with bubbleId, one of them: type'
    );
  });
});

describe('probe-grok-build.mjs when something is not as expected', () => {
  let app: App | undefined;
  afterEach(() => app?.end());

  it('a store that the app has closed is not opened, and no file appears next to it', async () => {
    app = new App();
    app.agent(FIRST, 'completed', false);
    app.db.close();
    const before = fs.readdirSync(path.dirname(app.store));
    const screen = await app.probe({});
    expect(before).toEqual(['state.vscdb']);
    expect(fs.readdirSync(path.dirname(app.store))).toEqual(before);
    expect(app.reports[0]).toContain('database 1: closed by the app');
    expect(screen).toContain('NOT found');
  });

  it('a probe that is killed leaves what it has seen', async () => {
    app = new App();
    app.agent(FIRST, 'completed', false);
    const here = app;
    await app.probe({
      1: async () => {
        here.agent(FIRST, 'generating', false);
        await here.until('"generating"');
        here.child?.kill('SIGKILL');
      },
    });
    expect(app.reports[0]).toContain('status: "completed" -> "generating"');
  });

  it('a store of another form, or none, is said and stops nothing', async () => {
    app = new App();
    app.db.exec('DROP TABLE composerHeaders');
    await app.probe({});
    expect(app.reports[0]).toContain('not readable, no agents');
    expect(app.reports[0]).toContain('table cursorDiskKV: key, value');
  });

  it.each([
    ['too large', JSON.stringify({ text: 'x'.repeat(4_100_000) })],
    ['no JSON', 'zq is no JSON'],
  ])(
    'an entry that is %s says so, and the other agents are still followed',
    async (why, entry) => {
      app = new App();
      const here = app;
      app.agent(FIRST, 'completed', false);
      app.agent(SECOND, 'completed', false);
      app.item('cursorDiskKV', `composerData:${SECOND}`, entry);
      const screen = await app.probe({
        2: () => here.agent(FIRST, 'generating', true),
      });
      expect(screen).toContain('The agents of the app were found');
      expect(app.reports[0]).toContain(`not read: ${why}`);
      expect(app.reports[0]).toContain('status: "completed" -> "generating"');
    }
  );

  it('headers that are a key of ItemTable are shown, and the probe ends after step 1', async () => {
    app = new App();
    app.db.exec('DROP TABLE composerHeaders');
    app.item('ItemTable', 'composer.aFirstKey', 'true');
    app.item('ItemTable', 'composer.composerHeaders', {
      allComposers: [
        { name: 'zqtitle', hasBlockingPendingActions: false, zqfield: 1 },
      ],
    });
    const screen = await app.probe({});
    const [atOnce, atTheEnd] = app.reports[0].split('Enter after step 1');
    for (const part of [atOnce, atTheEnd])
      expect(part).toContain(
        'allComposers[last].hasBlockingPendingActions: false'
      );
    expect(app.reports[0].match(PLANTED) ?? []).toEqual([]);
    expect(screen).toContain('do step 1 only');
    expect(screen).not.toContain('>>> 2 of');
  });

  it('a folder with the new name of the app is one of the app', async () => {
    app = new App();
    for (const name of ['GrokBuild', 'grok-build'])
      fs.mkdirSync(path.join(app.home, name));
    await app.probe({});
    const [, folders] = app.reports[0].split('\n');
    expect(folders).toContain('GrokBuild');
    expect(folders).toContain('grok-build');
  });

  it('an error says its kind and no path', async () => {
    app = new App();
    app.write('.m-control', 'a file where the folder should be');
    const screen = await app.probe({});
    expect(screen).toMatch(/The probe has stopped: E[A-Z]+\./);
    expect(screen.match(PLANTED) ?? []).toEqual([]);
    expect(screen).not.toContain(app.root);
  });

  it('a hooks file that cannot be read stops nothing', async () => {
    app = new App();
    app.agent(FIRST, 'completed', false);
    fs.mkdirSync(path.join(app.home, '.cursor', 'hooks.json'), {
      recursive: true,
    });
    await app.probe({});
    expect(app.reports[0]).toContain('hooks of the user: not readable');
    expect(app.reports[0]).toContain('Enter after step 6');
  });

  it('a second run writes a second report', async () => {
    app = new App();
    await app.probe({});
    await new Promise((done) => setTimeout(done, 1000));
    await app.probe({});
    expect(app.reports).toHaveLength(2);
  });
});
