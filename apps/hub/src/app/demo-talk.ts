/**
 * A made-up conversation of a demo, as the log that Claude Code would have written of it. So it goes through
 * the reader of a real hub, with the same limits and the same cleaning. It exists in memory only.
 */

type Input = Record<string, unknown>;

/** One thing that was said or done. */
export interface Step {
  /** So many seconds before the first frame of the scene, or after it, when it is above zero. */
  readonly at: number;
  readonly lines: (id: string) => object[];
}

export interface Talk {
  /** Names it in its cursors. Letters, digits and dashes, from 8 to 64. */
  readonly id: string;
  /** null: nothing was said yet, so there is no log. */
  readonly steps: readonly Step[] | null;
  /** What each later frame of the scene adds. */
  readonly then?: Readonly<Record<number, readonly Step[]>>;
}

/** Every project of a demo is here. No such folder is ever looked at. */
export const WORK = '/work/demo';

const agent = (content: object, more = {}) => ({
  type: 'assistant',
  message: { role: 'assistant', content: [content] },
  ...more,
});
const user = (content: unknown, more: object) => ({
  type: 'user',
  message: { role: 'user', content },
  ...more,
});

/** What the user typed. */
export const asks = (at: number, text: string): Step => ({
  at,
  lines: () => [user(text, { origin: { kind: 'human' } })],
});

export const says = (at: number, text: string): Step => ({
  at,
  lines: () => [agent({ type: 'text', text })],
});

/** The error that ended a turn. */
export const fails = (at: number, text: string): Step => ({
  at,
  lines: () => [agent({ type: 'text', text }, { isApiErrorMessage: true })],
});

/** A call that has no result yet. */
export const begins = (at: number, name: string, input: Input): Step => ({
  at,
  lines: (id) => [agent({ type: 'tool_use', id, name, input })],
});

/** The end of the call that began as the last one. `of`: of which one, counted back. */
export const ends = (at: number, isError = false, of = 1): Step => ({
  at,
  lines: (id) => [
    user(
      [
        {
          type: 'tool_result',
          tool_use_id: `step-${Number(id.slice('step-'.length)) - of}`,
          is_error: isError,
        },
      ],
      {}
    ),
  ],
});

/** A call, and how it ended: well, or as `how` says. */
export const does = (
  at: number,
  name: string,
  input: Input,
  how?: 'failed' | 'refused'
): Step => ({
  at,
  lines: (id) => [
    agent({ type: 'tool_use', id, name, input }),
    user(
      [{ type: 'tool_result', tool_use_id: id, is_error: how !== undefined }],
      how === 'refused' ? { toolDenialKind: 'user-rejected' } : {}
    ),
  ],
});

export const reads = (at: number, ...files: string[]) =>
  files.map((file) => does(at, 'Read', { file_path: `${WORK}/${file}` }));
export const edits = (at: number, ...files: string[]) =>
  files.map((file) => does(at, 'Edit', { file_path: `${WORK}/${file}` }));
export const runs = (at: number, command: string, how?: 'failed' | 'refused') =>
  does(at, 'Bash', { command }, how);

/** The user stopped the turn. */
export const stops = (at: number): Step => ({
  at,
  lines: () => [
    user([{ type: 'text', text: '[Request interrupted by user]' }], {}),
  ],
});

/**
 * The whole log as it is at one frame. What was there at an earlier frame is the same, to the byte, so
 * a client can go on from a place of then.
 */
export function logOf(
  { steps, then = {} }: Talk,
  frame: number,
  /** When the first frame was shown, in ms since 1970. */
  begin: number
): string | null {
  if (steps === null) return null;
  const all = [...steps];
  for (let n = 1; n <= frame; n++) all.push(...(then[n] ?? []));
  return all
    .flatMap(({ at, lines }, i) =>
      lines(`step-${i}`).map((line) => ({
        ...line,
        timestamp: new Date(begin + at * 1000).toISOString(),
        cwd: WORK,
      }))
    )
    .map((line) => `${JSON.stringify(line)}\n`)
    .join('');
}
