/**
 * Reads the session files Claude Code keeps for its running sessions:
 * ~/.claude/sessions/<pid>.json. They need no hooks and cover the terminal, the
 * VS Code extension and the desktop app. The format is undocumented, so every
 * field is optional and an unknown value stays unknown.
 *
 * These files also hold credentials. Fields are therefore picked one by one,
 * and no parse error is ever passed on: V8 quotes the input in its message.
 *
 * The parser is derived from Seshboard, which reports any status it does not
 * know as "running" and does not notice a reused PID; this one does neither.
 *
 *   https://github.com/estruyf/seshboard
 *   packages/engine/src/claude/liveRegistry.ts and origin.ts
 *   commit 65fe01d898951ecbbb06f845d109db1fc57ea179
 *
 * MIT License
 *
 * Copyright (c) 2026 Elio Struyf
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

'use strict';

const fs = require('fs/promises');
const path = require('path');

const SESSION_FILE_RE = /^([1-9]\d{0,9})\.json$/;

/** Claude Code may be writing the file right now; give it a moment to finish. */
const READ_ATTEMPTS = 1;
const RETRY_DELAY_MS = 50;

const MAX_DATE_MS = 8.64e15;

const text = (v) => (typeof v === 'string' && v ? v : undefined);
const isoTime = (v) =>
  typeof v === 'number' && v > 0 && v <= MAX_DATE_MS
    ? new Date(v).toISOString()
    : undefined;

/**
 * One session file as an entry holding only the fields listed here.
 * `readable: false` means the content is not usable, and says nothing about why.
 */
function parseEntry(pid, content) {
  let raw;
  try {
    raw = JSON.parse(content);
  } catch {
    return { pid, readable: false };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return { pid, readable: false };

  const fields = {
    sessionId: text(raw.sessionId),
    cwd: text(raw.cwd),
    status: text(raw.status),
    waitingFor: text(raw.waitingFor),
    entrypoint: text(raw.entrypoint),
    // A FILETIME is larger than 2^53: as a JSON number it is already rounded.
    procStart: text(raw.procStart),
    statusSince: isoTime(raw.statusUpdatedAt),
  };
  const entry = { pid, readable: true };
  for (const [key, value] of Object.entries(fields))
    if (value !== undefined) entry[key] = value;
  return entry;
}

/** null when the file is gone: the session ended after the folder was listed. */
async function readEntry(dir, pid) {
  let entry = { pid, readable: false };
  for (let attempt = 1; attempt <= READ_ATTEMPTS; attempt++) {
    if (attempt > 1)
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    try {
      entry = parseEntry(
        pid,
        await fs.readFile(path.join(dir, `${pid}.json`), 'utf-8')
      );
    } catch (err) {
      if (err.code === 'ENOENT') return null;
    }
    if (entry.readable) break;
  }
  return entry;
}

/** { state: 'ok', pids } | { state: 'absent' } | { state: 'failed', code } */
async function listSessionPids(dir) {
  let names;
  try {
    names = await fs.readdir(dir);
  } catch (err) {
    // Only a path that holds nothing is absent (a broken link also gives ENOENT).
    const absent =
      err.code === 'ENOENT' &&
      (await fs.lstat(dir).then(
        () => false,
        (e) => e.code === 'ENOENT'
      ));
    return absent
      ? { state: 'absent', pids: [] }
      : { state: 'failed', code: err.code, pids: [] };
  }
  const pids = names
    .map((name) => name.match(SESSION_FILE_RE))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  return { state: 'ok', pids };
}

async function readSessions(dir) {
  const { state, code, pids } = await listSessionPids(dir);
  const entries = await Promise.all(pids.map((pid) => readEntry(dir, pid)));
  return { state, code, entries: entries.filter(Boolean) };
}

/** The years 2000 to 2100 as Windows FILETIMEs (100 ns units since 1601). */
const FILETIME_2000 = 125_911_584_000_000_000n;
const FILETIME_2100 = 157_469_184_000_000_000n;

/**
 * `value` as a FILETIME, or null when it cannot be one. Unix ms, .NET ticks and
 * Linux clock ticks are all digits too, but far outside this range.
 */
function parseFileTime(value) {
  if (!/^\d{1,20}$/.test(value ?? '')) return null;
  const time = BigInt(value);
  return time >= FILETIME_2000 && time < FILETIME_2100 ? time : null;
}

/**
 * Is the process that wrote the file still running? A PID alone does not tell,
 * because the system reuses it, so the start time has to match too.
 *
 * `facts.startTime` is a Windows FILETIME string, or null when it could not be
 * read. That, or a procStart in another format, means "not verified", never
 * "gone".
 */
function processState(entry, facts) {
  if (!facts.isRunning(entry.pid)) return 'gone';
  const actual = parseFileTime(facts.startTime(entry.pid));
  const recorded = parseFileTime(entry.procStart);
  if (actual === null || recorded === null) return 'unverified';
  return actual === recorded ? 'verified' : 'reused';
}

/** A wait reason that can be a prompt from the agent or a menu the user opened. */
const DIALOG_OPEN = 'dialog open';

/** Documented statuses: https://code.claude.com/docs/en/agent-view */
function mapStatus(entry) {
  switch (entry.status) {
    case 'busy':
      return { status: 'working', detail: 'agent is working' };
    case 'waiting':
      // Nothing here tells the two apart, so it must not look like a request.
      if (entry.waitingFor === DIALOG_OPEN)
        return { status: 'idle', detail: 'a dialog is open in the session' };
      return {
        status: 'awaiting-input',
        detail: `waiting for you: ${entry.waitingFor ?? 'no reason given'}`,
      };
    case 'idle':
      return { status: 'idle', detail: 'session is open, no turn is running' };
    default:
      return {
        status: 'unknown',
        detail: !entry.readable
          ? 'session is open, but its session file cannot be read'
          : entry.status
            ? `Claude Code reports a status this tool does not know: ${entry.status}`
            : 'the session file has no status',
      };
  }
}

/** Where the session runs, for people. An unknown value is shown as it is. */
function placeName(entrypoint) {
  if (entrypoint === 'cli') return 'terminal';
  if (entrypoint === 'claude-vscode') return 'VS Code';
  if (entrypoint?.startsWith('claude-desktop')) return 'desktop app';
  return entrypoint;
}

module.exports = {
  DIALOG_OPEN,
  listSessionPids,
  mapStatus,
  parseEntry,
  placeName,
  processState,
  readSessions,
};
