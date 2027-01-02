import { isDeepStrictEqual } from 'util';
import { CLAUDE_EVENTS } from './claude-events';

// The text of a settings file of Claude Code in, and the new text out. It opens no file: `mctl` does. The file can
// hold tokens and the hooks of other tools, so whatever could not be written back exactly is refused, and no
// answer has a word of it.

/** What an agent runs, in a version and in a checkout. */
export const HOOK_PROGRAM = 'apps/hook/report.js';

/** Why a text is left alone. Never more than that: a message of JSON.parse quotes the text. */
export type NotUnderstood = 'not-json' | 'no-object' | 'hooks' | 'not-exact';

/** Numbers of handlers. */
export interface HooksChange {
  /** The new text. null: there is nothing to change. */
  readonly text: string | null;
  /** Of m-control, before the change. */
  readonly found: number;
  /** For an event that had none. */
  readonly added: number;
  /** Of m-control, taken out. By `install` only those that are not as it writes them. */
  readonly taken: number;
  /** Of `agent-status`, taken out. */
  readonly old: number;
  /** The file itself says that Claude Code runs no hooks. */
  readonly isOff: boolean;
}

/** One hook as it is written. `args`: of Node, and the first one is the launcher. A version manager can move Node, so it has no path. */
export const claudeHook = (args: readonly string[]) => ({
  type: 'command',
  command: 'node',
  args,
  timeout: 5,
});

type Raw = Readonly<Record<string, unknown>>;
type Hooks = Readonly<Record<string, readonly unknown[]>>;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What `install` or `remove` makes of a settings file. `args`: of Node, as they are written. null: there is no file. */
export function changeHooks(
  text: string | null,
  args: readonly string[],
  action: 'install' | 'remove'
): HooksChange | NotUnderstood {
  const settings = parsed(text ?? '{}');
  if (typeof settings === 'string') return settings;
  const { hooks: before = {}, ...others } = settings;
  if (!isHooks(before)) return 'hooks';

  const { hooks, ...counted } = changed(
    before,
    action === 'install' ? claudeHook(args) : null
  );
  const isChanged = counted.added + counted.taken + counted.old > 0;
  const isEmpty = Object.keys(hooks).length === 0;
  // A spread keeps the place of "hooks" among the keys.
  const after = isEmpty ? others : { ...settings, hooks };
  return {
    text: isChanged ? written(after, text) : null,
    ...counted,
    isOff: settings['disableAllHooks'] === true,
  };
}

function parsed(text: string): Raw | NotUnderstood {
  const json = text.replace(/^\uFEFF/, '');
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return 'not-json';
  }
  if (!isObject(value)) return 'no-object';
  return isExact(json, value) ? value : 'not-exact';
}

/**
 * Whether the value has all that the text has, in its order. JSON.parse drops a name that is there twice, rounds a
 * long number and sorts names that are numbers. A text that is only written in another way is the same.
 */
function isExact(json: string, value: unknown): boolean {
  const shortest = json.replace(/"(?:[^"\\]+|\\.)*"|\s+/g, (part) =>
    part.startsWith('"') ? JSON.stringify(JSON.parse(part)) : ''
  );
  try {
    return JSON.stringify(value) === shortest;
  } catch {
    // Nested too deep to be written.
    return false;
  }
}

const isHooks = (value: unknown): value is Hooks =>
  isObject(value) && Object.values(value).every(Array.isArray);

/** As the file was: its indent, its line ends, its last line and the mark at its start. */
function written(settings: Raw, before: string | null): string {
  const was = before ?? '\n';
  const [, lineEnd = '\n', indent] = /(\r?\n)([ \t]+)?/.exec(was) ?? [];
  const text = JSON.stringify(settings, null, indent ?? 2);
  const all = `${text}${/\n\s*$/.test(was) ? '\n' : ''}`;
  return (
    (was.startsWith('\uFEFF') ? '\uFEFF' : '') + all.replaceAll('\n', lineEnd)
  );
}

/** `handler`: what `install` writes. null: take all of them out. */
function changed(before: Hooks, handler: Raw | null) {
  const count = { found: 0, added: 0, taken: 0, old: 0 };
  const events = new Map(Object.entries(before));
  if (handler)
    for (const event of CLAUDE_EVENTS)
      if (!events.has(event)) events.set(event, []);

  const hooks = [...events].flatMap(([event, groups]) => {
    const wanted = handler && CLAUDE_EVENTS.includes(event) ? handler : null;
    let [hasOne, isRight] = [false, false];
    const kept = groups.flatMap((group) => {
      if (!isObject(group) || !Array.isArray(group['hooks'])) return [group];
      const own: readonly unknown[] = group['hooks'];
      const left = own.filter((one) => {
        const whose = whoseIs(one);
        if (whose === 'other') return true;
        if (whose === 'old') {
          count.old++;
          return false;
        }
        count.found++;
        hasOne = true;
        // A matcher decides which events come, so a group with one is not as it was written.
        if (
          !isRight &&
          Object.keys(group).length === 1 &&
          isDeepStrictEqual(one, wanted)
        )
          return (isRight = true);
        count.taken++;
        return false;
      });
      if (left.length === own.length) return [group];
      return left.length > 0 ? [{ ...group, hooks: left }] : [];
    });
    if (wanted && !isRight) {
      kept.push({ hooks: [wanted] });
      if (!hasOne) count.added++;
    }
    // An empty list that was there before is not ours.
    return kept.length > 0 || groups.length === 0 ? [[event, kept]] : [];
  });
  return { hooks: Object.fromEntries(hooks) as Hooks, ...count };
}

/** One command, without anything else that a shell would run: a path in quotes can have any sign. */
const ONE_COMMAND = /^(?:"[^"\n]*"|[^"\n&|;<>`])*$/;
/** From a checkout, as before ADR-0016, and through the launcher. */
const OF_AGENT_STATUS =
  /(?:^|[\\/"\s])agent-status[\\/]hooks[\\/]claude-session-hook\.js"?\s*$/;

/** By what it starts, and by nothing else: everything else in it can have been edited. */
function whoseIs(handler: unknown): 'ours' | 'old' | 'other' {
  if (!isObject(handler)) return 'other';
  const { command, args } = handler;
  if (Array.isArray(args)) {
    const at = args.indexOf('--hook');
    return /(?:^|[\\/])launch\.js$/.test(String(args[at - 1])) &&
      args[at + 1] === HOOK_PROGRAM
      ? 'ours'
      : 'other';
  }
  return typeof command === 'string' &&
    ONE_COMMAND.test(command) &&
    OF_AGENT_STATUS.test(command)
    ? 'old'
    : 'other';
}
