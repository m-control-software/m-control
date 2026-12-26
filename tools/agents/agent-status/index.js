#!/usr/bin/env node
/**
 * agent-status — Tool Protocol v1
 *
 * Aggregates the status of pending AI coding-agent sessions into one view:
 *
 *   claude-code  — local Claude Code sessions (~/.claude/sessions, ~/.claude/projects)
 *   codex        — local Codex CLI sessions (~/.codex/sessions/**.jsonl)
 *   cursor       — Cursor background agents (api.cursor.com, needs API key)
 *   cursor-ide   — chats inside the Cursor desktop app (local SQLite state)
 *   copilot      — GitHub Copilot coding-agent PRs (api.github.com, needs token)
 *
 * Providers with missing config or missing local data are skipped gracefully —
 * the tool reports what it could see and why the rest was skipped. A provider
 * that breaks or runs out of time is reported as failed; the others still
 * return (see runProvider).
 *
 * stdin  <- JSON ToolRequest (read to EOF before doing any work)
 * stdout -> NDJSON ToolEvent lines ONLY (never raw console.log)
 * stderr -> raw diagnostic output (allowed, not parsed)
 * exit      0 = success, 1 = expected failure (after error event), >=2 = crash
 */

'use strict';

const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const claudeSessions = require('./lib/claude-sessions');
const cursorStore = require('./lib/cursor-store');
const { findHookBlock } = require('./lib/hook-policy');
const { isPidAlive, listProcesses, processFacts } = require('./lib/processes');

const TOOL_ID = 'agent-status';

const ALL_PROVIDERS = [
  'claude-code',
  'codex',
  'cursor',
  'cursor-ide',
  'copilot',
];

// Status vocabulary (ordered by how much the user cares):
//   awaiting-input — the agent is waiting on you (the money shot)
//   working        — the agent is actively doing something
//   failed         — the agent errored / expired
//   unknown        — the source says something this tool cannot interpret
//   idle           — open but not running a turn (live: true), or closed / stale
//                    (hidden unless showIdle=true)
const STATUS_ORDER = {
  'awaiting-input': 0,
  working: 1,
  failed: 2,
  unknown: 3,
  idle: 4,
};
const STATUS_ICONS = {
  'awaiting-input': '◉',
  working: '◐',
  failed: '✗',
  idle: '·',
  unknown: '?',
};

// ---------------------------------------------------------------------------
// Protocol helpers
// ---------------------------------------------------------------------------

/** Settles when the last event is out, and with it every one before. */
let written = Promise.resolve();

function emit(type, payload) {
  const line = JSON.stringify({
    type,
    ts: new Date().toISOString(),
    toolId: TOOL_ID,
    payload,
  });
  written = new Promise((resolve) => {
    process.stdout.write(line + '\n', resolve);
  });
}

/**
 * Ends the process once the events are out. process.exit() alone drops what the
 * reader has not taken yet, and process.exitCode alone would wait for connections
 * and timers that are still open.
 */
async function exitWhenWritten(code) {
  await written;
  process.exit(code);
}

const started = (meta = {}) => emit('started', { meta });
const log = (level, message, data) =>
  emit('log', { level, message, ...(data !== undefined ? { data } : {}) });
const result = (payload) => emit('result', payload);
const error = (message, code, recoverable = true) =>
  emit('error', { message, code, recoverable });

/**
 * Where JSON.parse stopped, as ` (line 3 column 5)`, or '' when Node does not
 * say. Use it in place of the message, which quotes the text around the error:
 * that can be a token.
 */
function jsonErrorPosition(err) {
  return / \(line \d+ column \d+\)$/.exec(err.message)?.[0] ?? '';
}

function readRequest() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch (err) {
        reject(
          new Error(
            `Failed to parse ToolRequest from stdin: not valid JSON${jsonErrorPosition(err)}`
          )
        );
      }
    });
    process.stdin.on('error', reject);
  });
}

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

async function safeStat(p) {
  try {
    return await fs.stat(p);
  } catch {
    return null;
  }
}

async function listDir(p) {
  try {
    return await fs.readdir(p, { withFileTypes: true });
  } catch {
    return [];
  }
}

const TAIL_BYTES = 64 * 1024;

/** Read up to `bytes` from the end of a file (session logs can be huge). */
async function readTail(file, bytes = TAIL_BYTES) {
  const handle = await fs.open(file, 'r');
  try {
    const { size } = await handle.stat();
    const len = Math.min(bytes, size);
    const buf = Buffer.alloc(len);
    await handle.read(buf, 0, len, size - len);
    return buf.toString('utf-8');
  } finally {
    await handle.close();
  }
}

/** Read up to `bytes` from the start of a file. */
async function readHead(file, bytes = 8 * 1024) {
  const handle = await fs.open(file, 'r');
  try {
    const { size } = await handle.stat();
    const len = Math.min(bytes, size);
    const buf = Buffer.alloc(len);
    await handle.read(buf, 0, len, 0);
    return buf.toString('utf-8');
  } finally {
    await handle.close();
  }
}

/** Extract the session's working directory from a JSONL head chunk. */
function extractCwd(text) {
  const m = text.match(/"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (!m) return null;
  try {
    return JSON.parse(`"${m[1]}"`);
  } catch {
    return null;
  }
}

/**
 * Heuristic: who acted last in a JSONL session log?
 * Scans the last lines (newest first) for role/type markers. Works for both
 * Claude Code (`"type":"assistant"` / `"type":"user"`) and Codex rollout
 * files (`"role":"assistant"`, `"task_complete"`).
 */
function inferLastActor(tailText) {
  return findLastAct(tailText).actor;
}

/** The same, with the log line it was read from. */
function findLastAct(tailText) {
  const lines = tailText.split('\n').filter((l) => l.trim().length > 0);
  const from = Math.max(0, lines.length - 50);
  for (let i = lines.length - 1; i >= from; i--) {
    const line = lines[i];
    if (/"task_complete"/.test(line)) return { actor: 'assistant', line };
    if (/"(?:type|role)"\s*:\s*"assistant"/.test(line))
      return { actor: 'assistant', line };
    if (/"(?:type|role)"\s*:\s*"user"/.test(line))
      return { actor: 'user', line };
  }
  return { actor: 'unknown', line: '' };
}

/** Recursively collect .jsonl files under dir (bounded depth). */
async function collectJsonl(dir, depth, out) {
  if (depth < 0) return;
  for (const entry of await listDir(dir)) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectJsonl(full, depth - 1, out);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      out.push(full);
    }
  }
}

/** Classify a local session file into a status via mtime + last-actor heuristics. */
async function classifyLocalSession(file, mtimeMs, opts) {
  const ageMs = Date.now() - mtimeMs;
  if (ageMs < opts.activeMs) {
    return {
      status: 'working',
      detail: 'session log is being written right now',
    };
  }
  const actor = inferLastActor(await readTail(file));
  if (actor === 'assistant') {
    return {
      status: 'awaiting-input',
      detail: 'agent replied — response waiting for you',
    };
  }
  if (actor === 'user') {
    return {
      status: 'idle',
      detail: 'last entry is user input — session likely interrupted',
    };
  }
  return { status: 'idle', detail: 'inactive session' };
}

function toIso(ms) {
  return new Date(ms).toISOString();
}

// ---------------------------------------------------------------------------
// Liveness without session files: hook registry + process scan
// ---------------------------------------------------------------------------
// For Codex, and for Claude Code versions that write no ~/.claude/sessions.
// JSONL heuristics cannot tell "agent replied, waiting for you" apart from
// "terminal was closed" — the log file looks identical. Two extra signals fix
// that:
//   1. A live-session registry maintained by Claude Code lifecycle hooks
//      (install once: `mctl run agent-status setup=claude-hooks`). Ground truth.
//   2. A process scan: if no claude/codex process is running at all, nothing
//      can be awaiting input — stale "awaiting-input" gets demoted to closed.

const STATE_DIR =
  process.env.M_CONTROL_STATE_DIR ||
  path.join(os.homedir(), '.m-control', 'state');
const REGISTRY_FILE = path.join(STATE_DIR, 'claude-sessions.json');

const CLAUDE_CMD_RE =
  /(?:^|[\\/\s"'=])claude(?:\.exe|\.cmd|\.js|\.mjs)?(?:["'\s]|$)/i;
const CODEX_CMD_RE =
  /(?:^|[\\/\s"'=])codex(?:\.exe|\.cmd|\.js|\.mjs)?(?:["'\s]|$)/i;

/** Registry written by hooks/claude-session-hook.js. */
async function readSessionRegistry() {
  try {
    const raw = JSON.parse(await fs.readFile(REGISTRY_FILE, 'utf-8'));
    if (
      raw &&
      typeof raw === 'object' &&
      raw.sessions &&
      typeof raw.sessions === 'object'
    ) {
      return { present: true, sessions: raw.sessions };
    }
  } catch {
    /* not installed yet, or unreadable */
  }
  return { present: false, sessions: {} };
}

/** Drop registry entries whose process died without a SessionEnd hook firing. */
async function pruneSessionRegistry(deadIds) {
  if (deadIds.length === 0) return;
  try {
    const raw = JSON.parse(await fs.readFile(REGISTRY_FILE, 'utf-8'));
    for (const id of deadIds) delete raw.sessions[id];
    const tmp = `${REGISTRY_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(raw, null, 2));
    await fs.rename(tmp, REGISTRY_FILE);
  } catch {
    /* best-effort housekeeping — next run will retry */
  }
}

function relTime(iso) {
  if (!iso) return 'unknown age';
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms)) return 'unknown age';
  const min = Math.round(ms / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------
// Each provider returns: { provider, ok, reason?, agents: Agent[] }
// Agent: { provider, id, title, status, detail, lastActivity, url? }
// claude-code adds live, waitingFor, entrypoint, statusSince, lastTurn (README).

const claudeSessionsDir = () => path.join(os.homedir(), '.claude', 'sessions');

const claudeProjectsDir = (config) =>
  config['agent-status.claudeProjectsDir'] ||
  path.join(os.homedir(), '.claude', 'projects');

async function scanClaudeCode(config, opts, sys) {
  const dir = claudeSessionsDir();
  const registry = await claudeSessions.readSessions(dir);
  if (opts.debug)
    log(
      'info',
      `[claude-code debug] session files: ${registry.state}, ${registry.entries.length} read, ` +
        `${registry.entries.filter((e) => !e.readable).length} unusable`
    );
  if (registry.state === 'absent') return scanClaudeLogs(config, opts, sys);
  if (registry.state === 'failed')
    return failure(
      'claude-code',
      `the session folder ${dir} exists but cannot be read (${registry.code})`
    );
  return scanClaudeSessions(config, opts, sys, registry.entries);
}

/**
 * All session logs. `complete: false` when a folder could not be read, so that
 * a log missing from the list is not taken for a session without one.
 */
async function indexClaudeLogs(root) {
  const logs = [];
  let complete = true;
  const list = async (dir) => {
    try {
      return await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if (err.code !== 'ENOENT') complete = false;
      return [];
    }
  };
  for (const project of await list(root)) {
    if (!project.isDirectory()) continue;
    for (const entry of await list(path.join(root, project.name))) {
      if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue;
      const file = path.join(root, project.name, entry.name);
      const stat = await safeStat(file);
      if (!stat) continue;
      logs.push({
        sessionId: entry.name.replace(/\.jsonl$/, ''),
        project: project.name,
        file,
        mtimeMs: stat.mtimeMs,
      });
    }
  }
  return { complete, logs };
}

/** An API error or a usage limit, logged by Claude Code as an assistant line. */
const NOT_FROM_AGENT_RE =
  /"isApiErrorMessage"\s*:\s*true|"model"\s*:\s*"<synthetic>"/;

/**
 * Tells a finished turn ('finished') from a session nobody has used yet
 * ('none'). Anything else, an interrupted or failed turn included, is 'unknown'.
 */
async function lastTurnOf(entry, logFile, logsComplete) {
  if (!logFile) return entry.sessionId && logsComplete ? 'none' : 'unknown';
  let tail;
  try {
    tail = await readTail(logFile);
  } catch {
    return 'unknown';
  }
  const { actor, line } = findLastAct(tail);
  if (actor === 'assistant') {
    // A tool call with nothing after it was cut off, for example by a crash.
    const cutOff = /"stop_reason"\s*:\s*"tool_use"/.test(line);
    const failed = NOT_FROM_AGENT_RE.test(line);
    return entry.status === 'idle' && !cutOff && !failed
      ? 'finished'
      : 'unknown';
  }
  const sawWholeLog = Buffer.byteLength(tail) < TAIL_BYTES;
  const hasTurn = /"(?:type|role)"\s*:\s*"(?:user|assistant)"/.test(tail);
  return sawWholeLog && !hasTurn ? 'none' : 'unknown';
}

/** Live sessions come from their session files; every other log is closed. */
async function scanClaudeSessions(config, opts, sys, entries) {
  const provider = 'claude-code';
  const facts = processFacts(sys.procs);
  const { complete, logs } = await indexClaudeLogs(claudeProjectsDir(config));
  const logOf = new Map();
  for (const l of logs)
    if (!(logOf.get(l.sessionId)?.mtimeMs > l.mtimeMs))
      logOf.set(l.sessionId, l);

  const agents = [];
  const liveIds = new Set();
  const closedBecause = new Map();
  let allIdentified = true;

  for (const entry of entries) {
    const state = claudeSessions.processState(entry, facts);
    if (state === 'gone' || state === 'reused') {
      closedBecause.set(
        entry.sessionId,
        state === 'gone'
          ? 'its process is gone'
          : 'its process ID now belongs to another process'
      );
      continue;
    }
    if (entry.sessionId) liveIds.add(entry.sessionId);
    else allIdentified = false;

    const sessionLog = logOf.get(entry.sessionId);
    const { status, detail } = claudeSessions.mapStatus(entry);
    agents.push({
      provider,
      id: entry.sessionId?.slice(0, 8) ?? `pid-${entry.pid}`,
      title: entry.cwd ?? sessionLog?.project ?? 'Claude Code session',
      status,
      detail,
      verified: state === 'verified',
      live: true,
      waitingFor: entry.waitingFor,
      entrypoint: entry.entrypoint,
      statusSince: entry.statusSince,
      lastTurn:
        status === 'idle'
          ? await lastTurnOf(entry, sessionLog?.file, complete)
          : undefined,
      lastActivity: sessionLog ? toIso(sessionLog.mtimeMs) : null,
    });
  }

  for (const { sessionId, project, file, mtimeMs } of logs) {
    if (liveIds.has(sessionId) || Date.now() - mtimeMs > opts.maxAgeMs)
      continue;
    const reason = closedBecause.get(sessionId);
    const certain = Boolean(reason) || allIdentified;
    // One unreadable old log must not cost the user the open sessions.
    const head = await readHead(file).catch(() => '');
    agents.push({
      provider,
      id: sessionId.slice(0, 8),
      title: extractCwd(head) || project,
      status: 'idle',
      detail: certain
        ? `session closed (${reason ?? 'it has no session file'})`
        : 'session probably closed (it has no session file, but an open session could not be identified)',
      verified: certain,
      live: false,
      lastActivity: toIso(mtimeMs),
    });
  }
  return { provider, ok: true, agents };
}

/** For Claude Code versions without session files: guesses from the logs. */
async function scanClaudeLogs(config, opts, sys) {
  const provider = 'claude-code';
  const root = claudeProjectsDir(config);

  if (!(await safeStat(root))) {
    return {
      provider,
      ok: false,
      reason: `no local Claude Code sessions (${root} not found)`,
      agents: [],
    };
  }

  const registry = await readSessionRegistry();
  const claudeProcs = sys.procs
    ? sys.procs.filter((p) => CLAUDE_CMD_RE.test(p.cmd))
    : null;

  const agents = [];
  const deadIds = [];
  const hints = [];

  for (const project of await listDir(root)) {
    if (!project.isDirectory()) continue;
    const projectDir = path.join(root, project.name);
    for (const entry of await listDir(projectDir)) {
      if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue;
      const file = path.join(projectDir, entry.name);
      const stat = await safeStat(file);
      if (!stat || Date.now() - stat.mtimeMs > opts.maxAgeMs) continue;

      const sessionId = entry.name.replace(/\.jsonl$/, '');
      const reg = registry.sessions[sessionId];
      let status;
      let detail;
      let verified = false;

      if (Date.now() - stat.mtimeMs < opts.activeMs) {
        // Actively being written — live by definition, registry or not.
        status = 'working';
        detail = 'session log is being written right now';
        verified = true;
      } else if (reg) {
        const alive = isPidAlive(reg.pid, claudeProcs);
        if (alive === false) {
          // Crash / killed terminal: SessionEnd never fired, but the PID is gone.
          status = 'idle';
          detail = 'session closed (its process is gone)';
          verified = true;
          deadIds.push(sessionId);
        } else {
          verified = alive === true;
          if (reg.state === 'working') {
            status = 'working';
            detail = verified
              ? 'live session — agent is working'
              : 'agent is working (hooks)';
          } else {
            status = 'awaiting-input';
            detail =
              (reg.note || 'agent replied — response waiting for you') +
              (verified ? ' (verified live)' : '');
          }
        }
      } else if (registry.present) {
        // Hooks are installed and tracking; an untracked session is not live.
        status = 'idle';
        detail = 'session closed (not in the live-session registry)';
        verified = true;
      } else {
        // No hooks installed — heuristic mode, but never claim "awaiting input"
        // when there is provably no claude process on the whole machine.
        ({ status, detail } = await classifyLocalSession(
          file,
          stat.mtimeMs,
          opts
        ));
        if (status === 'awaiting-input') {
          if (claudeProcs && claudeProcs.length === 0) {
            status = 'idle';
            detail = 'session closed (no Claude Code process is running)';
            verified = true;
          } else {
            detail += ' — unverified';
          }
        }
      }

      const cwd = extractCwd(await readHead(file));
      agents.push({
        provider,
        id: sessionId.slice(0, 8),
        title: cwd || project.name,
        status,
        detail,
        verified,
        lastActivity: toIso(stat.mtimeMs),
      });
    }
  }

  await pruneSessionRegistry(deadIds);
  if (!registry.present && agents.length > 0) {
    const block = await findHookBlock();
    hints.push(
      block
        ? `claude-code statuses are heuristic — ${describeHookBlock(block)}`
        : "claude-code statuses are heuristic — run 'mctl run agent-status setup=claude-hooks' " +
            'once to install lifecycle hooks and get verified live status'
    );
  }
  return { provider, ok: true, agents, hints };
}

async function scanCodex(config, opts, sys) {
  const provider = 'codex';
  const root =
    config['agent-status.codexSessionsDir'] ||
    '' ||
    path.join(os.homedir(), '.codex', 'sessions');

  if (!(await safeStat(root))) {
    return {
      provider,
      ok: false,
      reason: `no local Codex sessions (${root} not found)`,
      agents: [],
    };
  }

  const codexProcs = sys.procs
    ? sys.procs.filter((p) => CODEX_CMD_RE.test(p.cmd))
    : null;

  // Layout: sessions/YYYY/MM/DD/rollout-<timestamp>-<uuid>.jsonl
  const files = [];
  await collectJsonl(root, 4, files);

  const agents = [];
  for (const file of files) {
    const stat = await safeStat(file);
    if (!stat || Date.now() - stat.mtimeMs > opts.maxAgeMs) continue;

    let { status, detail } = await classifyLocalSession(
      file,
      stat.mtimeMs,
      opts
    );
    let verified = status === 'working';
    // Codex has no hook API for a live registry, but the process scan still
    // stops closed sessions from masquerading as "awaiting input".
    if (status === 'awaiting-input') {
      if (codexProcs && codexProcs.length === 0) {
        status = 'idle';
        detail = 'session closed (no Codex process is running)';
        verified = true;
      } else {
        detail += ' — unverified';
      }
    }
    const cwd = extractCwd(await readHead(file));
    const base = path.basename(file, '.jsonl');
    agents.push({
      provider,
      id: base.slice(-8),
      title: cwd || base,
      status,
      detail,
      verified,
      lastActivity: toIso(stat.mtimeMs),
    });
  }
  return { provider, ok: true, agents };
}

/** The configured token as it is sent. '' when it is not set. */
const tokenFrom = (config, key) => (config[key] ?? '').trim();

/**
 * GETs JSON with a token. Every error it throws has a text of its own: fetch
 * quotes a header that it refuses, and JSON.parse the text that it cannot read.
 * `searched` says what a refused request was for.
 */
async function getJson(url, token, opts, { headers = {}, searched } = {}) {
  let res;
  try {
    res = await fetch(url, {
      headers: { ...headers, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(opts.httpTimeoutMs),
    });
    if (res.ok) return await res.json();
  } catch (err) {
    // No `cause`: it has the text that must not get out.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(describeRequestError(err, token, opts));
  }
  throw new Error(
    `${new URL(url).host} returned HTTP ${res.status}` +
      (searched ? ` for ${searched}` : '')
  );
}

const isObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The list from an answer. Anything else in its place is an error, because an
 * empty list would say that nothing is waiting.
 */
function entriesOf(list) {
  if (Array.isArray(list) && list.every(isObject)) return list;
  throw new Error('the answer does not have the form that the API promises');
}

/**
 * The first of the values that is a text with something in it. Use it for every
 * field of an entry: an object can throw when it is put into a text, and that
 * would cost the user all sources.
 */
const firstText = (...values) =>
  values.find((value) => typeof value === 'string' && value !== '');

function describeRequestError(err, token, opts) {
  if (err.name === 'TimeoutError')
    return `no answer within ${opts.httpTimeoutMs / 1000} s`;
  if (err instanceof SyntaxError) return 'the answer is not valid JSON';
  // A code of Node.js such as ENOTFOUND is all that is taken from the error.
  const code = String(err.cause?.code ?? '');
  const safe = /^[A-Z_]{4,40}$/.test(code) && !code.includes(token);
  return `the request failed${safe ? ` (${code})` : ''}`;
}

async function fetchCursor(config, opts) {
  const provider = 'cursor';
  const apiKey = tokenFrom(config, 'agent-status.cursorApiKey');
  if (!apiKey) {
    return {
      provider,
      ok: false,
      reason: 'cursorApiKey not configured — skipped',
      agents: [],
    };
  }

  try {
    const body = await getJson(
      'https://api.cursor.com/v0/agents?limit=50',
      apiKey,
      opts
    );
    const list = entriesOf(Array.isArray(body) ? body : body?.agents);

    const agents = [];
    for (const a of list) {
      const cursorStatus = firstText(a.status) ?? 'not given';
      const raw = cursorStatus.toUpperCase();
      let status = 'unknown';
      if (['RUNNING', 'CREATING', 'PENDING', 'QUEUED'].includes(raw))
        status = 'working';
      else if (['FINISHED', 'COMPLETED'].includes(raw))
        status = 'awaiting-input';
      else if (['ERROR', 'FAILED', 'EXPIRED', 'CANCELLED'].includes(raw))
        status = 'failed';

      const lastActivity = firstText(a.updatedAt, a.createdAt) ?? null;
      // Non-running agents older than the window are history, not "pending".
      if (
        status !== 'working' &&
        lastActivity &&
        Date.now() - Date.parse(lastActivity) > opts.maxAgeMs
      ) {
        continue;
      }
      agents.push({
        provider,
        id: firstText(a.id) ?? '',
        title:
          firstText(a.name, a.summary, a.source?.repository) ??
          'background agent',
        status,
        detail: `Cursor status: ${cursorStatus}`,
        lastActivity,
        url: firstText(a.target?.url, a.url),
      });
    }
    const hints = [];
    if (agents.length === 0) {
      hints.push(
        'cursor API is reachable but lists 0 cloud Background Agents — chats inside the ' +
          'Cursor desktop IDE are covered by the cursor-ide provider instead'
      );
    }
    return { provider, ok: true, agents, hints };
  } catch (err) {
    return {
      provider,
      ok: false,
      failed: true,
      reason: `Cursor API error: ${err.message}`,
      agents: [],
    };
  }
}

// ---------------------------------------------------------------------------
// cursor-ide — chats/agents inside the Cursor desktop app (local SQLite state)
// ---------------------------------------------------------------------------
// Cursor has no public API for IDE sessions; it persists them locally:
//   <User>/workspaceStorage/<hash>/workspace.json     -> which folder
//   <User>/workspaceStorage/<hash>/state.vscdb        -> composer list (ItemTable)
//   <User>/globalStorage/state.vscdb                  -> conversations (cursorDiskKV)
// Message types in conversations: 1 = user, 2 = assistant.

const CURSOR_CMD_RE =
  /(?:^|[\\/\s"'=])cursor(?:\.exe|\.cmd|\.AppImage)?(?:["'\s]|$)/i;

function cursorUserDir(config) {
  const override = config['agent-status.cursorIdeDir'];
  if (override) return override;
  if (process.platform === 'win32') {
    const appData =
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'Cursor', 'User');
  }
  if (process.platform === 'darwin') {
    return path.join(
      os.homedir(),
      'Library',
      'Application Support',
      'Cursor',
      'User'
    );
  }
  return path.join(os.homedir(), '.config', 'Cursor', 'User');
}

function fileUriToPath(uri) {
  try {
    const u = new URL(uri);
    if (u.protocol !== 'file:') return uri;
    let p = decodeURIComponent(u.pathname);
    if (/^\/[a-zA-Z]:/.test(p)) p = p.slice(1); // windows /C:/...
    return process.platform === 'win32' ? p.replace(/\//g, '\\') : p;
  } catch {
    return uri;
  }
}

/** vscdb value columns are BLOB-typed — rows may come back as text or bytes. */
function sqliteText(value) {
  if (typeof value === 'string') return value;
  if (value instanceof Uint8Array) return Buffer.from(value).toString('utf-8');
  return String(value);
}

/** 1 = user, 2 = assistant, null = unknown. */
function lastBubbleType(composerJson) {
  const list = Array.isArray(composerJson.conversation)
    ? composerJson.conversation
    : Array.isArray(composerJson.fullConversationHeadersOnly)
      ? composerJson.fullConversationHeadersOnly
      : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i] && list[i].type;
    if (t === 1 || t === 2) return t;
  }
  return null;
}

async function scanCursorIde(config, opts, sys) {
  const provider = 'cursor-ide';
  const userDir = cursorUserDir(config);

  if (!(await safeStat(userDir))) {
    return {
      provider,
      ok: false,
      reason: `Cursor desktop not found (${userDir} missing)`,
      agents: [],
    };
  }

  const cursorProcs = sys.procs
    ? sys.procs.filter((p) => CURSOR_CMD_RE.test(p.cmd))
    : null;
  const cursorRunning = cursorProcs === null ? null : cursorProcs.length > 0;
  const dbg = (msg) => opts.debug && log('info', `[cursor-ide debug] ${msg}`);
  dbg(
    `userDir=${userDir} · cursorRunning=${cursorRunning === null ? 'unknown (scan failed)' : cursorRunning}`
  );

  // Collect recent composers across workspaces.
  const composers = []; // { id, name, lastUpdatedAt, folder }
  try {
    const wsRoot = path.join(userDir, 'workspaceStorage');
    const wsEntries = (await listDir(wsRoot)).filter((e) => e.isDirectory());
    dbg(`${wsEntries.length} workspaceStorage dirs`);
    for (const ws of wsEntries) {
      const wsDir = path.join(wsRoot, ws.name);
      const db = path.join(wsDir, 'state.vscdb');
      const stat = await safeStat(db);
      if (!stat || Date.now() - stat.mtimeMs > opts.maxAgeMs) continue;

      let folder = ws.name;
      try {
        const meta = JSON.parse(
          await fs.readFile(path.join(wsDir, 'workspace.json'), 'utf-8')
        );
        if (meta.folder) folder = fileUriToPath(meta.folder);
      } catch {
        /* workspace.json optional */
      }

      let rows;
      try {
        rows = await cursorStore.query(db, cursorStore.WORKSPACE_COMPOSERS_SQL);
      } catch (err) {
        // One unreadable workspace costs its chats, not the whole provider.
        dbg(`${ws.name}: unreadable, skipped (${err.message})`);
        continue;
      }
      if (!rows[0]) {
        dbg(`${ws.name}: no composer.composerData key`);
        continue;
      }
      try {
        const all = JSON.parse(sqliteText(rows[0].value)).allComposers ?? [];
        dbg(`${ws.name} (${folder}): ${all.length} composers in workspace db`);
        for (const c of all) {
          const ts = Number(c.lastUpdatedAt ?? c.createdAt ?? 0);
          if (!ts || Date.now() - ts > opts.maxAgeMs) continue;
          composers.push({
            id: String(c.composerId),
            name: c.name || '',
            lastUpdatedAt: ts,
            folder,
          });
        }
      } catch {
        /* malformed composer blob — skip workspace */
      }
    }
  } catch (err) {
    return {
      provider,
      ok: false,
      failed: true,
      reason: `failed to read Cursor state: ${err.message}`,
      agents: [],
    };
  }

  // Newer Cursor builds register chats only in the global store, not in the
  // workspace ItemTable — read cursorDiskKV directly for anything we missed.
  const globalDb = path.join(userDir, 'globalStorage', 'state.vscdb');
  const hasGlobalDb = Boolean(await safeStat(globalDb));
  let globalError = null;
  try {
    const known = new Set(composers.map((c) => c.id));
    const rows = hasGlobalDb
      ? await cursorStore.query(globalDb, cursorStore.COMPOSER_HEADS_SQL)
      : [];
    dbg(`global store: ${rows.length} composerData entries`);
    let added = 0;
    for (const row of rows) {
      const id = sqliteText(row.key).slice('composerData:'.length);
      if (known.has(id)) continue;
      const head = sqliteText(row.head);
      const ts = Number(
        (head.match(/"lastUpdatedAt"\s*:\s*(\d+)/) || [])[1] ||
          (head.match(/"createdAt"\s*:\s*(\d+)/) || [])[1] ||
          0
      );
      if (!ts || Date.now() - ts > opts.maxAgeMs) continue;
      let name = '';
      const m = head.match(/"name"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (m) {
        try {
          name = JSON.parse(`"${m[1]}"`);
        } catch {
          /* keep empty */
        }
      }
      composers.push({ id, name, lastUpdatedAt: ts, folder: 'Cursor' });
      added++;
    }
    dbg(
      `global store: ${added} recent composers not listed in any workspace db`
    );
  } catch (err) {
    globalError = err;
    dbg(`global store scan failed: ${err.message}`);
  }

  // One lookup in the global conversation store to see who spoke last.
  const lastTypeById = new Map();
  if (composers.length > 0 && hasGlobalDb && !globalError) {
    try {
      const keys = composers.map((c) => `composerData:${c.id}`);
      const rows = await cursorStore.query(
        globalDb,
        cursorStore.composersByKeySql(keys.length),
        keys
      );
      for (const row of rows) {
        try {
          lastTypeById.set(
            sqliteText(row.key).replace('composerData:', ''),
            lastBubbleType(JSON.parse(sqliteText(row.value)))
          );
        } catch {
          /* single bad row — leave unknown */
        }
      }
    } catch (err) {
      globalError = err;
      dbg(`global store lookup failed: ${err.message}`);
    }
  }

  const agents = [];
  for (const c of composers) {
    const ageMs = Date.now() - c.lastUpdatedAt;
    const last = lastTypeById.get(c.id) ?? null;
    let status;
    let detail;
    let verified = false;

    if (cursorRunning === false) {
      status = 'idle';
      detail = 'session closed (Cursor desktop is not running)';
      verified = true;
    } else if (ageMs < opts.activeMs) {
      status = 'working';
      detail = 'Cursor agent active right now';
      verified = cursorRunning === true;
    } else if (last === 2) {
      status = 'awaiting-input';
      detail = 'agent replied in Cursor IDE — unverified';
    } else if (last === 1) {
      status = 'idle';
      detail = 'last message is yours — likely interrupted';
    } else {
      status = 'idle';
      detail = 'inactive Cursor IDE chat';
    }

    agents.push({
      provider,
      id: c.id.slice(0, 8),
      title: c.name ? `${c.folder} — ${c.name}` : c.folder,
      status,
      detail,
      verified,
      lastActivity: toIso(c.lastUpdatedAt),
    });
  }
  if (globalError) {
    // Without the global store some chats are missing and nobody knows who spoke
    // last, so say the provider failed; "0 waiting" would be a guess.
    return {
      provider,
      ok: false,
      failed: true,
      reason: `Cursor's conversation store is unreadable: ${globalError.message}`,
      agents,
    };
  }
  return { provider, ok: true, agents };
}

async function fetchCopilot(config, opts) {
  const provider = 'copilot';
  const token = tokenFrom(config, 'agent-status.githubToken');
  if (!token) {
    return {
      provider,
      ok: false,
      reason: 'githubToken not configured — skipped',
      agents: [],
    };
  }

  // Copilot coding agent works inside draft PRs it authors; a PR leaving
  // draft means the agent is done and waiting for review.
  const base = 'is:pr is:open author:app/copilot-swe-agent';
  const owners = (config['agent-status.githubOwners'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const scopes =
    owners.length > 0
      ? owners.map((o, i) => ({
          query: `user:${o}`,
          // Not the owner itself: it may be a token in the wrong place.
          name: `entry ${i + 1} of githubOwners`,
        }))
      : ['involves:@me', 'review-requested:@me'].map((query) => ({
          query,
          name: `scope "${query}"`,
        }));

  try {
    const byId = new Map();
    for (const { query, name } of scopes) {
      const q = encodeURIComponent(`${base} ${query}`);
      const body = await getJson(
        `https://api.github.com/search/issues?q=${q}&per_page=50`,
        token,
        opts,
        {
          searched: name,
          headers: {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'm-control-agent-status',
          },
        }
      );
      for (const item of entriesOf(body?.items)) {
        byId.set(item.id ?? item, item);
      }
    }

    const agents = [...byId.values()].map((pr) => {
      const repo = (firstText(pr.repository_url) ?? '').replace(
        'https://api.github.com/repos/',
        ''
      );
      const working = pr.draft === true;
      return {
        provider,
        id: `${repo}#${typeof pr.number === 'number' ? pr.number : '?'}`,
        title: firstText(pr.title) ?? 'pull request',
        status: working ? 'working' : 'awaiting-input',
        detail: working
          ? 'Copilot is still working (PR in draft)'
          : 'PR ready for your review',
        lastActivity: firstText(pr.updated_at) ?? null,
        url: firstText(pr.html_url),
      };
    });
    return { provider, ok: true, agents };
  } catch (err) {
    return {
      provider,
      ok: false,
      failed: true,
      reason: `GitHub API error: ${err.message}`,
      agents: [],
    };
  }
}

const PROVIDERS = {
  'claude-code': scanClaudeCode,
  codex: scanCodex,
  cursor: fetchCursor,
  'cursor-ide': scanCursorIde,
  copilot: fetchCopilot,
};

const LOCAL_PROVIDERS = ['claude-code', 'codex', 'cursor-ide'];

// ---------------------------------------------------------------------------
// Isolation: one bad provider must not cost the user the other four
// ---------------------------------------------------------------------------

/**
 * Providers that do synchronous work. A timer cannot interrupt that, so they
 * run in a child process, which can be killed.
 */
const CHILD_PROCESS_PROVIDERS = ['cursor-ide'];
const CHILD_FLAG = '--scan-provider';

const failure = (provider, reason) => ({
  provider,
  ok: false,
  failed: true,
  reason,
  agents: [],
});

/** The config keys a provider reads, and what the value of each must be. */
const PROVIDER_KEYS = {
  'claude-code': { 'agent-status.claudeProjectsDir': 'a path string' },
  codex: { 'agent-status.codexSessionsDir': 'a path string' },
  'cursor-ide': { 'agent-status.cursorIdeDir': 'a path string' },
  cursor: { 'agent-status.cursorApiKey': 'a string' },
  copilot: {
    'agent-status.githubToken': 'a string',
    'agent-status.githubOwners': 'a string such as "org-a,org-b"',
  },
};
const TOKEN_KEYS = ['agent-status.cursorApiKey', 'agent-status.githubToken'];

/** What an HTTP header cannot hold. fetch would refuse it, and quote it. */
const NOT_IN_A_HEADER = /[^\t\x20-\x7e\x80-\xff]/;

/** The tool gets the merged config, so it cannot know which file has the value. */
const FIX_IT =
  'Fix it in ~/.m-control/config.json, or in .m-control/config.json of the ' +
  'folder you run mctl from.';

/** Names a value's type for a message that must not show the value. */
function describeType(value) {
  if (Array.isArray(value)) return 'an array';
  return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}

/**
 * What is wrong with the provider's config, or null. The message never shows
 * the value: it is a token, or can be one in the wrong place.
 */
function configProblem(provider, config) {
  for (const [key, expected] of Object.entries(PROVIDER_KEYS[provider])) {
    const value = config[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string')
      return `tools.${key} must be ${expected}, but it is ${describeType(value)}. ${FIX_IT}`;
    if (TOKEN_KEYS.includes(key) && NOT_IN_A_HEADER.test(value.trim()))
      return (
        `tools.${key} holds a line break or another character that is not ` +
        `allowed in a token. Copy the token again. ${FIX_IT}`
      );
  }
  return null;
}

/** Never rejects and never outlives opts.providerTimeoutMs. */
async function runProvider(provider, config, opts, sys) {
  const problem = configProblem(provider, config);
  if (problem) return failure(provider, problem);

  const scan = CHILD_PROCESS_PROVIDERS.includes(provider)
    ? scanInChild(provider, config, opts, sys)
    : withTimeout(
        provider,
        PROVIDERS[provider](config, opts, sys),
        opts.providerTimeoutMs
      );
  try {
    return await scan;
  } catch (err) {
    return failure(provider, err.message);
  }
}

const timedOut = (provider, ms) =>
  failure(
    provider,
    `timed out after ${ms / 1000} s (raise it with providerTimeoutSeconds=…)`
  );

function withTimeout(provider, promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(timedOut(provider, ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Runs one provider as `node index.js --scan-provider <id>`. The child writes
 * its log events and then one `provider-result` line; log events are passed on
 * as they come, so debug output survives a timeout.
 */
function scanInChild(provider, config, opts, sys) {
  const { spawn } = require('child_process');
  const support = cursorStore.sqliteSupport();
  if (support === 'none') {
    return Promise.resolve({
      provider,
      ok: false,
      reason: 'reading Cursor IDE state needs Node >= 22.5 (node:sqlite)',
      agents: [],
    });
  }

  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        '--no-warnings',
        ...(support === 'flag' ? ['--experimental-sqlite'] : []),
        __filename,
        CHILD_FLAG,
        provider,
      ],
      { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
    );

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve(timedOut(provider, opts.providerTimeoutMs));
    }, opts.providerTimeoutMs);

    let scanned = null;
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += chunk));
    require('readline')
      .createInterface({ input: child.stdout })
      .on('line', (line) => {
        const message = JSON.parse(line);
        if (message.type === 'provider-result') scanned = message.payload;
        else process.stdout.write(line + '\n');
      });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve(failure(provider, `could not start: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const lastLine = stderr.trim().split('\n').pop();
      resolve(
        scanned ??
          failure(provider, `crashed: ${lastLine || `exit code ${code}`}`)
      );
    });

    child.stdin.on('error', () => {
      /* The child died before reading its input; 'close' reports why. */
    });
    child.stdin.end(JSON.stringify({ config, opts, sys }));
  });
}

/** The other end of scanInChild. */
async function childMain(provider) {
  const { config, opts, sys } = await readRequest();
  const problem = configProblem(provider, config);
  emit(
    'provider-result',
    problem
      ? failure(provider, problem)
      : await PROVIDERS[provider](config, opts, sys)
  );
}

// ---------------------------------------------------------------------------
// setup=claude-hooks — install/remove the lifecycle hooks in ~/.claude/settings.json
// ---------------------------------------------------------------------------

const HOOK_EVENTS = [
  'SessionStart',
  'UserPromptSubmit',
  'Stop',
  'Notification',
  'SessionEnd',
];
const HOOK_MARKER = 'claude-session-hook.js';
/** From the root of an installed version, or of a checkout. */
const HOOK_SCRIPT = `tools/agents/agent-status/hooks/${HOOK_MARKER}`;

const describeHookBlock = ({ setting, source }) =>
  `a managed policy may block user hooks in Claude Code (${setting} in ${source})`;

async function setupClaudeHooks(action) {
  const settingsPath = path.join(os.homedir(), '.claude', 'settings.json');
  // Not this file's folder: Claude Code keeps the command, and an update of
  // m-control puts the hook somewhere else. The launcher finds it (ADR-0016).
  const launcher = path.join(os.homedir(), '.m-control', 'app', 'launch.js');
  // --hook: silent and fast when the hook cannot be started.
  const command = `node "${launcher}" --hook ${HOOK_SCRIPT}`;
  if (action === 'install' && !(await safeStat(launcher))) {
    throw Object.assign(
      new Error(
        `The hooks run the installed m-control, and ${launcher} does not exist. ` +
          'Run scripts/install.ps1 (or install.sh) first'
      ),
      { code: 'NOT_INSTALLED' }
    );
  }

  let settings = {};
  const stat = await safeStat(settingsPath);
  if (stat) {
    let text;
    try {
      text = await fs.readFile(settingsPath, 'utf-8');
    } catch (err) {
      throw Object.assign(
        new Error(
          `${settingsPath} exists but cannot be read (${err.code}) — ` +
            'make it a file that you can read, then re-run setup'
        ),
        { code: 'SETTINGS_UNREADABLE' }
      );
    }
    try {
      settings = JSON.parse(text);
    } catch (err) {
      throw Object.assign(
        new Error(
          `${settingsPath} exists but is not valid JSON${jsonErrorPosition(err)} — ` +
            'fix it manually, then re-run setup'
        ),
        { code: 'SETTINGS_UNREADABLE' }
      );
    }
    await fs.copyFile(settingsPath, `${settingsPath}.agent-status.bak`);
    log(
      'info',
      `backed up existing settings to ${settingsPath}.agent-status.bak`
    );
  }

  if (typeof settings.hooks !== 'object' || settings.hooks === null)
    settings.hooks = {};

  for (const event of HOOK_EVENTS) {
    const groups = Array.isArray(settings.hooks[event])
      ? settings.hooks[event]
      : [];
    // Drop any previous install of ours (identified by the script name), then
    // re-add — this makes setup idempotent and repairs an old path.
    const kept = groups.filter(
      (g) =>
        !(
          g &&
          Array.isArray(g.hooks) &&
          g.hooks.some((h) => String(h.command).includes(HOOK_MARKER))
        )
    );
    if (action === 'install') {
      kept.push({ hooks: [{ type: 'command', command }] });
    }
    if (kept.length > 0) settings.hooks[event] = kept;
    else delete settings.hooks[event];
  }
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;

  await fs.mkdir(path.dirname(settingsPath), { recursive: true });
  await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2) + '\n');

  if (action === 'install') {
    log(
      'info',
      `hooks installed in ${settingsPath} (${HOOK_EVENTS.join(', ')})`
    );
    log('info', 'restart any running Claude Code sessions to activate them');
    const { state } = await claudeSessions.listSessionPids(claudeSessionsDir());
    log(
      'info',
      state === 'absent'
        ? 'once the hooks run, agent-status reports verified live status for claude-code'
        : 'agent-status does not need these hooks here: it reads ~/.claude/sessions instead'
    );
    // Not a refusal: a policy that ranks higher can override the one found.
    const block = await findHookBlock();
    if (block)
      log(
        'warn',
        `${describeHookBlock(block)}, so the installed hooks may never run; ` +
          'check /status in Claude Code'
      );
    else
      log(
        'info',
        'no policy that blocks hooks was found on this machine, but one set on the Claude ' +
          'server may not be visible here; if the hooks never run, check /status in Claude Code'
      );
  } else {
    log('info', `agent-status hooks removed from ${settingsPath}`);
  }
  return {
    action,
    settingsPath,
    ...(action === 'install' && { command }),
    events: action === 'install' ? HOOK_EVENTS : [],
  };
}

// ---------------------------------------------------------------------------
// Order and text of the list
// ---------------------------------------------------------------------------

/** For an open session only its status has a known age, not its log. */
const timeOf = (a) => String((a.live ? a.statusSince : a.lastActivity) ?? '');
const byRecency = (a, b) => timeOf(b).localeCompare(timeOf(a));

/**
 * Within idle: open dialogs (one can block a turn), then finished turns, then
 * other open sessions, then closed ones.
 */
function idleRank(a) {
  if (a.status !== 'idle') return 0;
  if (!a.live) return 3;
  if (a.waitingFor === claudeSessions.DIALOG_OPEN) return 0;
  return a.lastTurn === 'finished' ? 1 : 2;
}

function statusText(a) {
  const age = a.live && !a.statusSince ? '' : relTime(timeOf(a));
  if (a.live && a.status === 'idle') {
    if (a.waitingFor === claudeSessions.DIALOG_OPEN)
      return age ? `idle · dialog open · ${age}` : 'idle · dialog open';
    if (a.lastTurn === 'finished') return `idle · finished ${age}`.trimEnd();
    return a.lastTurn === 'none' ? 'idle · no turn yet' : 'idle';
  }
  let label = a.live === false ? 'closed' : a.status;
  if (a.status === 'awaiting-input') {
    label = 'awaiting input';
    if (a.waitingFor) label += `: ${a.waitingFor}`;
    if (a.verified === false) label += ' (unverified)';
  }
  return age ? `${label} · ${age}` : label;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** The longest delay a Node.js timer can hold. A longer one becomes 1 ms. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * An amount of `unitMs` in milliseconds, at most `maxMs`. Never Infinity: that
 * becomes null in the JSON for the child process.
 */
const toMs = (amount, unitMs, maxMs = Number.MAX_SAFE_INTEGER) =>
  Math.min(amount * unitMs, maxMs);

/** 24 without a value. A window of 0 hours would look like "nothing waiting". */
function parseMaxAgeHours(value) {
  if (value === undefined) return 24;
  const hours = typeof value === 'string' ? Number(value) : value;
  if (Number.isFinite(hours) && hours > 0) return hours;
  throw Object.assign(
    new Error('maxAgeHours must be a number above 0, such as maxAgeHours=8'),
    { code: 'BAD_INPUT' }
  );
}

function parseOptions(input) {
  const maxAgeHours = parseMaxAgeHours(input.maxAgeHours);
  const activeSeconds = Number(input.activeSeconds ?? 120);
  const providerTimeout = Number(input.providerTimeoutSeconds);
  const requested = String(input.providers ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const unknown = requested.filter((p) => !ALL_PROVIDERS.includes(p));
  if (unknown.length > 0) {
    throw Object.assign(
      new Error(
        `Unknown provider(s): ${unknown.join(', ')}. Valid: ${ALL_PROVIDERS.join(', ')}`
      ),
      { code: 'BAD_INPUT' }
    );
  }

  const setup = String(input.setup ?? '');
  if (setup && !['claude-hooks', 'remove-claude-hooks'].includes(setup)) {
    throw Object.assign(
      new Error(
        `Unknown setup action: "${setup}". Valid: claude-hooks, remove-claude-hooks`
      ),
      { code: 'BAD_INPUT' }
    );
  }

  return {
    setup: setup || null,
    providers: requested.length > 0 ? requested : ALL_PROVIDERS,
    maxAgeMs: toMs(maxAgeHours, 3_600_000),
    activeMs: toMs(Number.isFinite(activeSeconds) ? activeSeconds : 120, 1_000),
    httpTimeoutMs: 10_000,
    // Has to fit, with the process scan before it, into the runner's 30 s.
    providerTimeoutMs: toMs(
      providerTimeout > 0 ? providerTimeout : 12,
      1_000,
      MAX_TIMER_MS
    ),
    showIdle: String(input.showIdle ?? '') === 'true',
    debug: String(input.debug ?? '') === 'true',
    maxPerProvider: 50,
  };
}

/** Returns the exit code. */
async function main() {
  started();

  let request;
  try {
    request = await readRequest();
  } catch (err) {
    error(err.message, 'INVALID_REQUEST', false);
    return 1;
  }

  const { context, input } = request;
  const config = context.config ?? {};

  let opts;
  try {
    opts = parseOptions(input ?? {});
  } catch (err) {
    error(err.message, err.code ?? 'BAD_INPUT', true);
    return 1;
  }

  if (opts.setup) {
    try {
      const payload = await setupClaudeHooks(
        opts.setup === 'claude-hooks' ? 'install' : 'remove'
      );
      result(payload);
      return 0;
    } catch (err) {
      error(err.message, err.code ?? 'SETUP_FAILED', true);
      return 1;
    }
  }

  // One process-list snapshot shared by the local providers for liveness checks.
  const needsLocal = opts.providers.some((p) => LOCAL_PROVIDERS.includes(p));
  const { pids } = opts.providers.includes('claude-code')
    ? await claudeSessions.listSessionPids(claudeSessionsDir())
    : { pids: [] };
  const sys = { procs: needsLocal ? await listProcesses(pids) : null };
  if (opts.debug && needsLocal) {
    log(
      'info',
      `[debug] process scan: ${sys.procs === null ? 'FAILED — liveness checks degraded' : `${sys.procs.length} processes`}`
    );
  }

  const results = await Promise.all(
    opts.providers.map((p) => runProvider(p, config, opts, sys))
  );

  const providers = [];
  const hints = [];
  let agents = [];
  for (const r of results) {
    hints.push(...(r.hints ?? []));
    providers.push({
      id: r.provider,
      ok: r.ok,
      ...(r.failed ? { failed: true } : {}),
      ...(r.reason ? { reason: r.reason } : {}),
      count: r.agents.length,
    });
    if (!r.ok) {
      if (r.failed) log('warn', `[${r.provider}] failed: ${r.reason}`);
      else log('info', `[${r.provider}] skipped: ${r.reason}`);
    }
    // The limit is for history: an open session is never cut off.
    const live = r.agents.filter((a) => a.live);
    const others = r.agents
      .filter((a) => !a.live)
      .sort(byRecency)
      .slice(0, Math.max(0, opts.maxPerProvider - live.length));
    agents.push(...live, ...others);
  }

  if (!opts.showIdle) {
    agents = agents.filter((a) => a.status !== 'idle' || a.live);
  }

  agents.sort(
    (a, b) =>
      (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
      idleRank(a) - idleRank(b) ||
      byRecency(a, b)
  );

  for (const a of agents) {
    const icon = STATUS_ICONS[a.status] ?? '?';
    const place = claudeSessions.placeName(a.entrypoint);
    log(
      'info',
      `${icon} [${a.provider}] ${a.title} (${a.id}${place ? `, ${place}` : ''}) — ${statusText(a)}`
    );
  }

  const count = (s) => agents.filter((a) => a.status === s).length;
  const summary = {
    total: agents.length,
    awaitingInput: count('awaiting-input'),
    working: count('working'),
    failed: count('failed'),
    unknown: count('unknown'),
  };

  log(
    'info',
    `${summary.awaitingInput} awaiting input, ${summary.working} working, ` +
      `${summary.failed} failed${summary.unknown ? `, ${summary.unknown} unknown` : ''} · providers: ${providers
        .map(
          (p) => `${p.id}(${p.ok ? p.count : p.failed ? 'FAILED' : 'skipped'})`
        )
        .join(', ')}`
  );
  for (const hint of hints) {
    log('info', `tip: ${hint}`);
  }

  result({ generatedAt: new Date().toISOString(), summary, providers, agents });
  return 0;
}

if (process.argv[2] === CHILD_FLAG) {
  childMain(process.argv[3]).catch((err) => {
    process.stderr.write(String(err.message) + '\n');
    process.exitCode = 1;
  });
} else {
  main().then(exitWhenWritten, (err) => {
    error(`Unhandled error: ${err.message}`, 'UNHANDLED_ERROR', false);
    return exitWhenWritten(2);
  });
}
