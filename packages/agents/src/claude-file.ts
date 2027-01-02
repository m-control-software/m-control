/**
 * One session file of Claude Code, <config folder>/sessions/<pid>.json, as facts. The format is
 * undocumented, so every field is optional, and a word that is not known here stays unknown.
 *
 * These files also hold credentials. So the fields are picked one by one, a word is taken only when
 * it is on a list, and no error of a parse is passed on: V8 quotes the text in its message.
 *
 * Ported from tools/agents/agent-status/lib/claude-sessions.js, which has its own copy until B-213.
 * Its parser is derived from Seshboard, which reports any status that it does not know as "running"
 * and does not notice a reused PID. This one does neither.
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

import { isTime, type LastMessage } from './claude-log';
import type { OpenRequest, Process, Reading, RequestKind, Turn } from './facts';

/** All that is taken from a file. */
export interface SessionFile {
  readonly agentId: string | null;
  readonly startTime: string | null;
  /** `none`: the file has no status yet. */
  readonly status: 'none' | keyof typeof TURN_OF | 'waiting' | 'other';
  /** Says something only while the status is `waiting`. */
  readonly waitingFor: keyof typeof REQUEST_FOR | 'other';
  readonly since: string | null;
  readonly promptedAt: string | null;
  /** When this process took up this chat: `/clear`, `/resume`. */
  readonly chatSince: string | null;
  readonly startedAt: string | null;
  readonly surface: Reading['surface'];
  /** The last part of the folder. Nobody gets the whole one. */
  readonly project: string | null;
  readonly title: string | null;
}

/** Documented statuses: https://code.claude.com/docs/en/agent-view */
const TURN_OF = {
  busy: 'running',
  // A command runs in the background, and no turn does. It can be a server that runs all day.
  shell: 'running',
  idle: 'over',
} as const satisfies Record<string, Turn>;

const REQUEST_FOR = {
  'permission prompt': 'permission',
  'input needed': 'input',
  'dialog open': 'dialog',
} as const satisfies Record<string, RequestKind>;

const MOST_IN_TITLE = 200;

type Raw = Record<string, unknown>;

const text = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null;

const isWordOf = <Words extends object>(
  words: Words,
  value: unknown
): value is keyof Words =>
  typeof value === 'string' && Object.hasOwn(words, value);

/**
 * null: it is no session file, or only a part of one. That is all that is said about it. `homes` are
 * the names of the home folder of the user.
 */
export function parseFile(
  content: string,
  homes: readonly string[]
): SessionFile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    return null;
  const { sessionId, procStart, status, waitingFor, entrypoint, ...more } =
    raw as Raw;
  return {
    agentId: text(sessionId),
    startTime: /^\d{1,20}$/.test(text(procStart) ?? '')
      ? (procStart as string)
      : null,
    status: statusOf(status),
    waitingFor: isWordOf(REQUEST_FOR, waitingFor) ? waitingFor : 'other',
    since: timeOf(more.statusUpdatedAt),
    promptedAt: timeOf(more.promptedAt),
    chatSince: timeOf(more.sessionSince),
    startedAt: timeOf(more.startedAt),
    surface: surfaceOf(entrypoint),
    project: projectOf(text(more.cwd), homes),
    // Any other name was made by a program, and it can be from a prompt.
    title:
      more.nameSource === 'user' ? cut(text(more.name), MOST_IN_TITLE) : null,
  };
}

/**
 * The whole folder of a session, for a request to open it, and whose file it is. Nobody keeps it: it can have the
 * name of the user and of a client. null: the file does not say.
 */
export function folderIn(
  content: string
): { readonly startTime: string | null; readonly folder: string } | null {
  try {
    const { cwd, procStart } = (JSON.parse(content) ?? {}) as Raw;
    const folder = text(cwd);
    return folder === null ? null : { startTime: text(procStart), folder };
  } catch {
    // The error quotes the text.
    return null;
  }
}

function statusOf(value: unknown): SessionFile['status'] {
  if (value === undefined) return 'none';
  return value === 'waiting' || isWordOf(TURN_OF, value) ? value : 'other';
}

function timeOf(value: unknown): string | null {
  return isTime(value) ? new Date(value).toISOString() : null;
}

function surfaceOf(value: unknown): Reading['surface'] {
  if (value === 'cli') return 'terminal';
  if (value === 'claude-vscode') return 'vscode';
  return text(value)?.startsWith('claude-desktop') ? 'desktop' : null;
}

/** By characters, so that none is cut into two halves. */
const cut = (value: string | null, most: number) =>
  value === null ? null : [...value].slice(0, most).join('');

/** The parts of a path, of any system. */
const partsOf = (folder: string) => folder.split(/[\\/]+/).filter(Boolean);

/** Windows does not tell large letters from small ones, and VS Code writes the drive as a small one. */
const nameOf = (folder: string) => partsOf(folder).join('/').toLowerCase();

function projectOf(
  folder: string | null,
  homes: readonly string[]
): string | null {
  if (folder === null) return null;
  // Its last part is the name of the user.
  if (homes.some((home) => nameOf(home) === nameOf(folder))) return '~';
  return partsOf(folder).at(-1) ?? null;
}

/** How the last turn ended, by the log of the session. */
export interface TurnEnd extends LastMessage {
  /** false: it was so before anybody looked, so it is nothing that the user has to be told. */
  readonly isNew: boolean;
}

/** Something is open that can be a question of the agent or a menu of the user. */
export const isDialog = ({ status, waitingFor }: SessionFile): boolean =>
  status === 'waiting' && waitingFor === 'dialog open';

/** Whether the file says that no turn runs, or leaves it open. Only then the log is asked. */
export const isAtRest = (file: SessionFile): boolean =>
  file.status === 'idle' || file.status === 'shell' || isDialog(file);

/**
 * What the file of this process says, what is known of the process, and how the last turn ended.
 * `end` is null when no log says so.
 */
export function readingOf(
  pid: number,
  process: Process,
  file: SessionFile,
  end: TurnEnd | null = null
): Reading {
  const { agentId, startTime, since, surface, project, title } = file;
  return {
    pid,
    startTime,
    agentId,
    process,
    ended: false,
    ...workOf(file),
    // No session file says how a turn ended, or which branch it is on.
    finished: null,
    branch: null,
    since,
    verified: file.status !== 'shell',
    surface,
    project,
    title,
    ...(end && isAtRest(file) && workAfter(end, file)),
  };
}

/** What the log says in place of the file, which says only that no turn runs. */
function workAfter(
  { is, at, isNew }: TurnEnd,
  file: SessionFile
): Partial<Reading> {
  if (is === 'finished' || is === 'failed')
    return {
      turn: is === 'failed' ? 'failed' : 'over',
      // So a dialog is a menu of the user, and changes nothing.
      requests: [],
      finished: is === 'finished' && isNew ? true : null,
      // Not of the file: a menu moves its time, and a result would be new again.
      since: new Date(at).toISOString(),
      verified: true,
    };
  if (isDialog(file))
    // The call cannot go on without the user. Else the model decides by the reading before.
    return is === 'called'
      ? { turn: 'running', requests: [requestOf('unknown', file)] }
      : {};
  // Also for `shell`: a command runs on, and the turn that started it is over.
  return { turn: 'over', verified: true };
}

/** With the time in its key, so that two in a row are two. */
const requestOf = (kind: RequestKind, { since }: SessionFile): OpenRequest => ({
  key: `${kind} ${since}`,
  kind,
  since,
});

function workOf(file: SessionFile): Pick<Reading, 'turn' | 'requests'> {
  const { status, waitingFor } = file;
  if (status === 'other') return { turn: null, requests: null };
  if (status === 'none') return { turn: 'starting', requests: [] };
  if (status !== 'waiting') return { turn: TURN_OF[status], requests: [] };
  const kind = waitingFor === 'other' ? 'unknown' : REQUEST_FOR[waitingFor];
  return {
    // Whether a dialog stopped a turn is for the model to say, which knows the reading before. A turn
    // here would make a question of every menu that is open for longer than one read.
    turn: kind === 'dialog' ? null : 'running',
    requests: [requestOf(kind, file)],
  };
}
