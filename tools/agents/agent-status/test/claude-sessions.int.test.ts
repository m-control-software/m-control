import { execFileSync } from 'child_process';
import * as fs from 'fs';
import { createRequire } from 'module';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectProtocol, runTool } from '@m-control/test-support';

/**
 * Claude Code's own session files (~/.claude/sessions/<pid>.json) are the
 * source of truth for claude-code. The reader is tested with process facts
 * passed in, so the Windows rules run everywhere; the rest runs the tool
 * against a sandboxed HOME. All fixtures are invented.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const nodeRequire = createRequire(__filename);

interface Entry {
  pid: number;
  readable: boolean;
  sessionId?: string;
  cwd?: string;
  status?: string;
  waitingFor?: string;
  entrypoint?: string;
  procStart?: string;
  statusSince?: string;
}
interface Facts {
  isRunning(pid: number): boolean;
  startTime(pid: number): string | null;
}
const sessions = nodeRequire('../lib/claude-sessions.js') as {
  parseEntry(pid: number, text: string): Entry;
  processState(
    entry: Entry,
    facts: Facts
  ): 'verified' | 'unverified' | 'gone' | 'reused';
  mapStatus(entry: Entry): { status: string; detail: string };
  readSessions(dir: string): Promise<{ state: string; entries: Entry[] }>;
};
const processes = nodeRequire('../lib/processes.js') as {
  windowsScript(pids: number[]): string;
  parseWindowsList(
    json: string
  ): Array<{ pid: number; cmd: string; startTime: string | null }>;
};

const SECRET = 'fake-secret-0123456789';
const START = '134109324051234567';
/** Differs from START only in a digit a double cannot hold. */
const START_PLUS_ONE = '134109324051234568';

const facts = (startTime: string | null, running = true): Facts => ({
  isRunning: () => running,
  startTime: () => startTime,
});
const entry = (fields: Record<string, unknown>): Entry =>
  sessions.parseEntry(4242, JSON.stringify(fields));

describe('session file reader', () => {
  it.each([
    ['same start time', START, facts(START), 'verified'],
    ['another start time', START, facts(START_PLUS_ONE), 'reused'],
    ['start time unreadable', START, facts(null), 'unverified'],
    ['no procStart in the file', undefined, facts(START), 'unverified'],
    ['procStart in an unknown format', 'Mon 09:00', facts(START), 'unverified'],
    ['procStart in Unix ms', '1766437200000', facts(START), 'unverified'],
    [
      'procStart in .NET ticks',
      '639020340000000000',
      facts(START),
      'unverified',
    ],
    ['procStart in Linux ticks', '8412345', facts(START), 'unverified'],
    ['process gone', START, facts(null, false), 'gone'],
  ])('%s', (_name, procStart, f, expected) => {
    expect(sessions.processState(entry({ procStart }), f)).toBe(expected);
  });

  it('does not trust a start time that JSON already rounded', () => {
    const parsed = sessions.parseEntry(4242, `{"procStart": ${START}}`);
    expect(parsed).not.toHaveProperty('procStart');
  });

  it.each([
    ['busy', undefined, 'working'],
    ['waiting', 'permission prompt', 'awaiting-input'],
    ['waiting', undefined, 'awaiting-input'],
    ['waiting', 'dialog open', 'idle'],
    ['idle', undefined, 'idle'],
    ['compacting', undefined, 'unknown'],
    [undefined, undefined, 'unknown'],
  ])('maps %s / %s to %s', (status, waitingFor, expected) => {
    expect(sessions.mapStatus(entry({ status, waitingFor })).status).toBe(
      expected
    );
  });

  it('keeps only allowlisted fields', () => {
    const parsed = entry({
      pid: 4242,
      sessionId: 's',
      cwd: '/work/demo',
      status: 'busy',
      statusUpdatedAt: 1_700_000_000_000,
      entrypoint: 'cli',
      procStart: START,
      peerToken: SECRET,
      nested: { token: SECRET },
    });
    expect(parsed).toEqual({
      pid: 4242,
      readable: true,
      sessionId: 's',
      cwd: '/work/demo',
      status: 'busy',
      statusSince: '2023-11-14T22:13:20.000Z',
      entrypoint: 'cli',
      procStart: START,
    });
  });

  it.each([1e300, -1, '2026', null, {}])(
    'ignores the unusable timestamp %s',
    (statusUpdatedAt) => {
      expect(entry({ statusUpdatedAt })).not.toHaveProperty('statusSince');
    }
  );
});

describe('Windows process list', () => {
  it('asks for every start time in one script', () => {
    const script = processes.windowsScript([11, 22]);
    expect(script).toContain('@(11,22)');
    expect(script.match(/Get-CimInstance/g)).toHaveLength(1);
    // execFile would have to escape them for powershell.exe.
    expect(script).not.toContain('"');
  });

  it('keeps start times exact and marks missing ones', () => {
    const list = processes.parseWindowsList(
      JSON.stringify([
        { ProcessId: 11, Name: 'a.exe', CommandLine: 'a', StartTime: START },
        { ProcessId: 22, Name: 'b.exe', CommandLine: null, StartTime: '' },
        { ProcessId: 33, Name: 'c.exe', CommandLine: null, StartTime: null },
      ])
    );
    expect(list).toEqual([
      { pid: 11, cmd: 'a', startTime: START },
      { pid: 22, cmd: 'b.exe', startTime: null },
      { pid: 33, cmd: 'c.exe', startTime: null },
    ]);
  });
});

let sandbox: string;
let sessionsDir: string;

const LIVE_PID = process.pid;
/**
 * No process ever gets this one. That of a process that has just ended is not free for long: Windows gives
 * it to another one at once, and a file without `procStart` cannot show that. Windows takes a number for the
 * next lower one that can be divided by four, so this is one of those.
 */
const DEAD_PID = 2 ** 30;

function writeSession(pid: number, fields: Record<string, unknown>): void {
  fs.mkdirSync(sessionsDir, { recursive: true });
  fs.writeFileSync(
    path.join(sessionsDir, `${pid}.json`),
    JSON.stringify({ pid, cwd: '/work/demo', entrypoint: 'cli', ...fields })
  );
}

function writeLog(sessionId: string, lines: unknown[], ageMs = 0): void {
  const project = path.join(sandbox, '.claude', 'projects', 'demo');
  fs.mkdirSync(project, { recursive: true });
  const file = path.join(project, `${sessionId}.jsonl`);
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l) + '\n').join(''));
  const at = new Date(Date.now() - ageMs);
  fs.utimesSync(file, at, at);
}

const USER = { type: 'user', cwd: '/work/demo', message: { role: 'user' } };
const AGENT = {
  type: 'assistant',
  message: { role: 'assistant', stop_reason: 'end_turn' },
};
const TOOL_CALL = {
  type: 'assistant',
  message: { role: 'assistant', stop_reason: 'tool_use' },
};
/** Claude Code writes its own errors to the log as if the agent had spoken. */
const API_ERROR = {
  type: 'assistant',
  isApiErrorMessage: true,
  message: {
    role: 'assistant',
    model: '<synthetic>',
    stop_reason: 'stop_sequence',
  },
};
const minutesAgo = (n: number) => Date.now() - n * 60_000;

function run(input: Record<string, string> = {}) {
  const r = runTool(TOOL_DIR, {
    input: { providers: 'claude-code', ...input },
    workspaceRoot: sandbox,
    env: { ...process.env, HOME: sandbox, USERPROFILE: sandbox },
  });
  expectProtocol(r, 'agent-status');
  return r;
}
const agentsOf = (r: ReturnType<typeof run>) =>
  r.result?.agents as Array<Record<string, unknown>>;
const providerOf = (r: ReturnType<typeof run>) =>
  (r.result?.providers as Array<Record<string, unknown>>)[0];

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-sessions-'));
  sessionsDir = path.join(sandbox, '.claude', 'sessions');
});
afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe('a session file that Claude Code is writing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is read again and used once it is complete', async () => {
    writeSession(LIVE_PID, { sessionId: 'live-0001', status: 'busy' });
    const file = path.join(sessionsDir, `${LIVE_PID}.json`);
    const complete = fs.readFileSync(file, 'utf-8');
    fs.writeFileSync(file, complete.slice(0, complete.length / 2));

    // The same object the reader calls. The first read gets the half file; the
    // rest arrives right after it, so nothing here depends on the clock.
    const promises = nodeRequire('fs/promises') as typeof fs.promises;
    const { readFile } = promises;
    const reads: unknown[] = [];
    vi.spyOn(promises, 'readFile').mockImplementation((async (
      ...args: Parameters<typeof readFile>
    ) => {
      const content = await readFile(...args);
      reads.push(content);
      fs.writeFileSync(file, complete);
      return content;
    }) as typeof readFile);

    const { entries } = await sessions.readSessions(sessionsDir);

    expect(reads).toEqual([complete.slice(0, complete.length / 2), complete]);
    expect(entries).toEqual([
      expect.objectContaining({
        pid: LIVE_PID,
        readable: true,
        sessionId: 'live-0001',
        status: 'busy',
      }),
    ]);
  });
});

// See protocol.int.test.ts for the timeout: Windows runs start PowerShell.
describe('claude-code with session files', { timeout: 30_000 }, () => {
  it('reports a working session, even when its log is old or missing', () => {
    writeSession(LIVE_PID, {
      sessionId: 'live-0001',
      status: 'busy',
      entrypoint: 'claude-vscode',
      statusUpdatedAt: minutesAgo(3),
    });
    writeLog('live-0001', [USER, AGENT], 48 * 3_600_000);
    const r = run();
    expect(agentsOf(r)).toEqual([
      expect.objectContaining({
        id: 'live-000',
        title: '/work/demo',
        status: 'working',
        live: true,
        entrypoint: 'claude-vscode',
        statusSince: expect.any(String),
      }),
    ]);
    expect(r.stdout).toMatch(/VS Code\) — working · 3m ago/);
  });

  it('reports a waiting session with its reason', () => {
    writeSession(LIVE_PID, {
      sessionId: 'live-0001',
      status: 'waiting',
      waitingFor: 'permission prompt',
    });
    const r = run();
    expect(agentsOf(r)[0]).toMatchObject({
      status: 'awaiting-input',
      waitingFor: 'permission prompt',
      live: true,
    });
    expect(r.result?.summary).toMatchObject({ total: 1, awaitingInput: 1 });
    expect(r.stdout).toContain('awaiting input: permission prompt');
  });

  it.each([
    [minutesAgo(3), /— idle · dialog open · 3m ago"/],
    [undefined, /— idle · dialog open"/],
  ])('shows an open dialog, but not as waiting', (statusUpdatedAt, text) => {
    writeSession(LIVE_PID, {
      sessionId: 'live-0001',
      status: 'waiting',
      waitingFor: 'dialog open',
      statusUpdatedAt,
    });
    writeLog('live-0001', [USER, AGENT]);
    const r = run();
    expect(agentsOf(r)[0]).toMatchObject({
      status: 'idle',
      waitingFor: 'dialog open',
      lastTurn: 'unknown',
      live: true,
    });
    expect(r.result?.summary).toMatchObject({ awaitingInput: 0 });
    expect(r.stdout).toMatch(text);
  });

  it('lists an open dialog before a finished turn', () => {
    writeSession(LIVE_PID, {
      sessionId: 'dialog-1',
      status: 'waiting',
      waitingFor: 'dialog open',
      statusUpdatedAt: minutesAgo(30),
    });
    writeSession(process.ppid, {
      sessionId: 'finished',
      status: 'idle',
      statusUpdatedAt: minutesAgo(1),
    });
    writeLog('finished', [USER, AGENT]);
    expect(agentsOf(run()).map((a) => a.id)).toEqual(['dialog-1', 'finished']);
  });

  it('reports an unknown status as unknown, before idle sessions', () => {
    writeSession(LIVE_PID, { sessionId: 'live-0001', status: 'compacting' });
    writeSession(process.ppid, {
      sessionId: 'live-0002',
      status: 'idle',
      statusUpdatedAt: minutesAgo(1),
    });
    const r = run();
    expect(agentsOf(r)).toEqual([
      expect.objectContaining({ status: 'unknown', live: true }),
      expect.objectContaining({ status: 'idle', live: true }),
    ]);
    expect(r.result?.summary).toMatchObject({ total: 2, unknown: 1 });
    expect(r.stdout).toContain('0 failed, 1 unknown · providers');
  });

  it('leaves unknown out of the summary line when there is none', () => {
    writeSession(LIVE_PID, { sessionId: 'live-0001', status: 'busy' });
    const r = run();
    expect(r.result?.summary).toMatchObject({ unknown: 0 });
    expect(r.stdout).toContain('0 failed · providers');
  });

  it.each([
    ['a finished turn', [USER, AGENT], 'finished', /idle · finished 3m ago"/],
    ['no turn yet', [{ type: 'mode' }], 'none', /idle · no turn yet"/],
    ['no log', null, 'none', /idle · no turn yet"/],
    ['an interrupted turn', [USER, AGENT, USER], 'unknown', /— idle"/],
    ['a tool call that never ran', [USER, TOOL_CALL], 'unknown', /— idle"/],
    ['an API error', [USER, API_ERROR], 'unknown', /— idle"/],
    [
      'an API error that names a model',
      [USER, { ...API_ERROR, message: AGENT.message }],
      'unknown',
      /— idle"/,
    ],
    [
      'a line Claude Code wrote itself',
      [USER, { ...API_ERROR, isApiErrorMessage: undefined }],
      'unknown',
      /— idle"/,
    ],
    [
      'a turn too far back to see',
      [USER, AGENT, ...Array(60).fill({ type: 'mode' })],
      'unknown',
      /— idle"/,
    ],
  ])('lists an idle session with %s', (_name, log, lastTurn, text) => {
    writeSession(LIVE_PID, {
      sessionId: 'live-0001',
      status: 'idle',
      statusUpdatedAt: minutesAgo(3),
    });
    if (log) writeLog('live-0001', log);
    const r = run();
    expect(agentsOf(r)).toEqual([
      expect.objectContaining({ status: 'idle', live: true, lastTurn }),
    ]);
    expect(r.stdout).toMatch(text);
    expect(r.result?.summary).toMatchObject({ total: 1, awaitingInput: 0 });
  });

  it('leaves the age out when the file has no statusUpdatedAt', () => {
    writeSession(LIVE_PID, { sessionId: 'live-0001', status: 'idle' });
    writeLog('live-0001', [USER, AGENT]);
    const r = run();
    expect(agentsOf(r)[0]).toMatchObject({ lastTurn: 'finished' });
    expect(agentsOf(r)[0]).not.toHaveProperty('statusSince');
    expect(r.stdout).toMatch(/idle · finished"/);
  });

  it('lists recently finished sessions first among the idle ones', () => {
    const logs: Array<[number, string, unknown[] | null, number]> = [
      [LIVE_PID, 'fresh-01', null, 1],
      [process.ppid, 'older-01', [USER, AGENT], 30],
    ];
    for (const [pid, sessionId, log, age] of logs) {
      writeSession(pid, {
        sessionId,
        status: 'idle',
        statusUpdatedAt: minutesAgo(age),
      });
      if (log) writeLog(sessionId, log, age * 60_000);
    }
    writeLog('closed-1', [USER, AGENT]);
    expect(agentsOf(run({ showIdle: 'true' })).map((a) => a.id)).toEqual([
      'older-01',
      'fresh-01',
      'closed-1',
    ]);
  });

  it('reports a killed session as closed', () => {
    writeSession(DEAD_PID, { sessionId: 'dead-0001', status: 'busy' });
    writeLog('dead-0001', [USER, AGENT]);
    expect(agentsOf(run())).toEqual([]);
    expect(agentsOf(run({ showIdle: 'true' }))).toEqual([
      expect.objectContaining({
        status: 'idle',
        live: false,
        verified: true,
        detail: expect.stringContaining('process is gone'),
      }),
    ]);
  });

  it('reports a log without a session file as closed, however new it is', () => {
    fs.mkdirSync(sessionsDir, { recursive: true });
    writeLog('closed-1', [USER, AGENT]);
    expect(agentsOf(run())).toEqual([]);
    expect(agentsOf(run({ showIdle: 'true' }))[0]).toMatchObject({
      status: 'idle',
      live: false,
      verified: true,
    });
  });

  it('counts only <pid>.json files', () => {
    fs.mkdirSync(sessionsDir, { recursive: true });
    for (const name of [
      `${LIVE_PID}.abc.key`,
      `${LIVE_PID}.json.tmp`,
      'notes.json',
      '0.json',
    ])
      fs.writeFileSync(
        path.join(sessionsDir, name),
        JSON.stringify({ sessionId: 'live-0001', status: 'busy' })
      );
    expect(agentsOf(run())).toEqual([]);
  });

  it('is failed, not empty, when the sessions folder cannot be read', () => {
    fs.mkdirSync(path.dirname(sessionsDir), { recursive: true });
    fs.writeFileSync(sessionsDir, 'a file where the folder should be');
    writeLog('closed-1', [USER, AGENT]);
    const r = run({ showIdle: 'true' });
    expect(providerOf(r)).toMatchObject({ ok: false, failed: true, count: 0 });
  });

  it('never suggests hooks', () => {
    writeSession(LIVE_PID, { sessionId: 'live-0001', status: 'idle' });
    writeLog('closed-1', [USER, AGENT]);
    expect(run({ showIdle: 'true', debug: 'true' }).stdout).not.toMatch(/hook/);
  });

  it('shows a live session whose file is half-written as unknown', () => {
    fs.mkdirSync(sessionsDir, { recursive: true });
    fs.writeFileSync(
      path.join(sessionsDir, `${LIVE_PID}.json`),
      '{"sessionId":"live-0001","status":"bu'
    );
    writeLog('live-0001', [USER, AGENT]);
    const r = run({ showIdle: 'true' });
    expect(agentsOf(r)).toEqual([
      expect.objectContaining({ status: 'unknown', live: true }),
      // Its log cannot be matched, so "closed" is not certain.
      expect.objectContaining({ id: 'live-000', live: false, verified: false }),
    ]);
  });

  it.each([
    [
      'valid',
      `{"sessionId":"live-0001","status":"idle","peerToken":"${SECRET}"}`,
    ],
    ['broken', `{"peerToken":"${SECRET}","status":`],
    ['not JSON', SECRET],
  ])('leaks no credential from a %s file', (_name, text) => {
    fs.mkdirSync(sessionsDir, { recursive: true });
    fs.writeFileSync(path.join(sessionsDir, `${LIVE_PID}.json`), text);
    fs.writeFileSync(path.join(sessionsDir, `${LIVE_PID}.abc.key`), SECRET);
    const r = run({ showIdle: 'true', debug: 'true' });
    expect(agentsOf(r)).toHaveLength(1);
    // V8 quotes only the first characters of the input.
    for (const leak of [SECRET.slice(0, 8), 'peerToken'])
      expect(r.stdout + r.stderr).not.toContain(leak);
  });

  it.runIf(process.platform === 'win32')(
    'compares the real start time on Windows',
    () => {
      const procStart = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `(Get-Process -Id ${LIVE_PID}).StartTime.ToFileTimeUtc()`,
        ],
        { encoding: 'utf-8' }
      ).trim();
      writeSession(LIVE_PID, {
        sessionId: 'live-0001',
        status: 'busy',
        procStart,
      });
      expect(agentsOf(run())[0]).toMatchObject({ live: true, verified: true });

      writeSession(LIVE_PID, {
        sessionId: 'live-0001',
        status: 'busy',
        procStart: String(BigInt(procStart) - 1n),
      });
      expect(agentsOf(run())).toEqual([]);
    }
  );
});
