import * as fs from 'fs';
import * as path from 'path';
import { MadeUp } from './made-up-files';
import { EIGHT } from './readings';

/** One line of a log as the recorder left it: without its content. */
interface Shape {
  type: string;
  timestamp?: number;
  stop_reason?: string;
  content?: string | string[];
  [more: string]: unknown;
}

/** What the recorder wrote, as far as a reader of session files needs it. */
interface Line {
  at: number;
  log?: string;
  lines?: Shape[];
  mark?: 'begin' | 'end' | 'redo' | 'skipped';
  situation?: string;
  file?: string;
  seen?: string;
  fields?: Record<string, unknown>;
  process?: string;
  alive?: boolean;
  start?: string | null;
  hook?: string;
  session?: string;
  type?: string;
}

/** A FILETIME of eight o'clock, when every recording begins here. */
const BEGIN = BigInt(EIGHT) * 10_000n + 116_444_736_000_000_000n;
const CWD: Record<string, string> = { D1: 'D:\\work\\play' };

/** The stand-ins of a recording, as what a machine has: P3 is the process 1003. */
export const pidOf = (name: string) => 1000 + Number(name.slice(1));
/** On Linux a start time is no time of the day, so the recording has only which one it is: `T1`. */
const filetimeOf = (start: string) =>
  start.startsWith('T')
    ? `77000${start.slice(1)}`
    : String(BEGIN + BigInt(start));
/** The recorded ids are too short to be looked for. */
const sessionIdOf = (name: unknown) => `${name}-recorded`;
const contentOf = (fields: Record<string, unknown>) => ({
  ...fields,
  sessionId: sessionIdOf(fields.sessionId),
  pid: pidOf(fields.pid as string),
  cwd: CWD[fields.cwd as string],
  procStart: filetimeOf(fields.procStart as string),
  ...Object.fromEntries(
    ['statusUpdatedAt', 'updatedAt', 'startedAt', 'promptedAt', 'sessionSince']
      .filter((name) => fields[name] !== undefined)
      .map((name) => [name, EIGHT + (fields[name] as number)])
  ),
});

/** In every made-up text of a log. Nothing may pass it on. */
export const MARK = 'zebra';

/** A recorded line as Claude Code writes it, with a made-up text where the content was. */
export function lineOf({ timestamp, stop_reason, content, ...top }: Shape) {
  const role = top.type;
  const isMessage = role === 'user' || role === 'assistant';
  return JSON.stringify({
    ...top,
    ...(timestamp !== undefined && {
      timestamp: new Date(EIGHT + timestamp).toISOString(),
    }),
    sessionId: MARK,
    credential: MARK,
    ...(isMessage && {
      message: {
        role,
        ...(stop_reason !== undefined && { stop_reason }),
        content: Array.isArray(content)
          ? content.map((type) => ({ type, text: MARK, input: { a: MARK } }))
          : MARK,
      },
    }),
  });
}

/** One recording: the session files and the processes at any time of it. */
export class Recording {
  readonly lines: Line[];
  /** When a file or a process was seen to change. */
  readonly changes: number[];
  private readonly written: { at: number; id: string; text: string }[];
  /** What the hooks said, as the program for hooks sends it. */
  readonly hooks: {
    at: number;
    event: string;
    sessionId: string;
    kind: string | null;
  }[];
  readonly situations: { name: string; from: number; to: number }[];

  constructor(name: string) {
    const file = path.join(__dirname, 'fixtures/golden', `${name}.jsonl`);
    this.lines = fs
      .readFileSync(file, 'utf-8')
      .trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line) as Line);
    this.changes = this.lines.flatMap((l) =>
      l.file !== undefined || l.process !== undefined ? l.at : []
    );
    this.written = this.lines.flatMap(({ at, log, lines }) =>
      log === undefined
        ? []
        : {
            at,
            id: sessionIdOf(log),
            text: lines!.map((line) => `${lineOf(line)}\n`).join(''),
          }
    );
    this.hooks = this.lines.flatMap(({ at, hook, session, type }) =>
      hook === undefined
        ? []
        : {
            at,
            event: hook,
            sessionId: sessionIdOf(session),
            kind: type ?? null,
          }
    );
    const ends = this.lines.filter((l) => l.mark === 'end');
    this.situations = ends.map(({ situation, at: to }) => ({
      name: situation as string,
      from: this.lines
        .filter((l) => l.mark === 'begin' && l.situation === situation)
        .at(-1)!.at,
      to,
    }));
  }

  at(time: number) {
    const folder: Record<string, unknown> = {};
    const running: Record<number, string> = {};
    for (const line of this.lines.filter((l) => l.at <= time)) {
      if (line.file !== undefined) {
        const pid = pidOf(line.file.slice(0, -'.json'.length));
        delete folder[`${pid}.json`];
        if (!line.fields) continue;
        const content = contentOf(line.fields);
        folder[`${pid}.json`] = content;
        // The recorder looked at the process some ms later, and the file is from it.
        running[pid] ??= content.procStart;
      } else if (line.process !== undefined) {
        const pid = pidOf(line.process);
        if (line.alive && line.start) running[pid] = filetimeOf(line.start);
        // A recorder on Linux does not ask for it, and the file has it.
        else if (line.alive) running[pid] ??= 'not known';
        else delete running[pid];
      }
    }
    return { folder, running };
  }

  /** The log of each session, by its id. The logs of helpers are at a path of their own. */
  logsAt(time: number): Record<string, string> {
    const logs: Record<string, string> = {};
    for (const { at, id, text } of this.written)
      if (at <= time) logs[id] = (logs[id] ?? '') + text;
    return logs;
  }
}

/** The machine of a recording, whose clock begins `offset` ms after it. */
export class Played extends MadeUp {
  private readonly begin: number;

  constructor(
    readonly recording: Recording,
    offset: number,
    /** By so much every line of a log is later than it was. */
    readonly lag = 0
  ) {
    super();
    this.clock.set(offset);
    this.begin = this.clock.elapsed() - offset;
    const at = (time: number) => ({
      time,
      ...recording.at(time),
      logs: recording.logsAt(time - lag),
    });
    let last = at(-1);
    const now = () => {
      if (last.time !== this.time) last = at(this.time);
      return last;
    };
    Object.defineProperties(this, {
      folder: { get: () => now().folder },
      running: { get: () => now().running },
      logs: { get: () => now().logs },
    });
  }

  /** In the time of the recording. */
  get time(): number {
    return this.clock.elapsed() - this.begin;
  }
}
