// One line of the log of a session, as what somebody said or did in it. The shapes are those of
// packages/contracts, and know nothing of Claude Code: what is known of it is here alone.
//
// A log is all that the user and the agent said to each other, and it has a credential field. So every
// field that leaves it is picked by its name in this file, and no error of a parse is passed on: V8 quotes
// the text in its message. What an agent reads and writes is hostile, so every text is cleaned here.

import * as path from 'path';
import type {
  CONVERSATION_LIMITS,
  ConversationCall,
  ConversationEntry,
  ConversationQuestion,
  ConversationResult,
} from '@m-control/contracts';
import { isTime } from './claude-log';

/** The ones of the contract. Another number here does not compile, and importing the value would load zod. */
export const LIMITS: typeof CONVERSATION_LIMITS = {
  entries: 200,
  answer: 1_048_576,
  said: 524_288,
  whole: 65_536,
  about: 300,
  tool: 80,
  questions: 10,
  choices: 10,
  question: 4_000,
  heading: 200,
  label: 500,
  description: 2_000,
};

type Raw = Record<string, unknown>;

/** Where the one thing stands that a call is about. */
type About =
  | { readonly file: string }
  | { readonly line: string }
  /** The whole text is given too, and its first line is what it is about. */
  | { readonly whole: string };

/** What the tools of Claude Code do. Any other one is `other`, with its name and nothing else. */
function jobOf(tool: string | null): {
  readonly does: ConversationCall['does'];
  readonly about?: About;
} {
  switch (tool) {
    case 'Read':
      return { does: 'read', about: { file: 'file_path' } };
    case 'Write':
    case 'Edit':
      return { does: 'edit', about: { file: 'file_path' } };
    case 'NotebookEdit':
      return { does: 'edit', about: { file: 'notebook_path' } };
    case 'Bash':
    case 'PowerShell':
      return { does: 'run', about: { whole: 'command' } };
    case 'Grep':
    case 'Glob':
      return { does: 'search', about: { line: 'pattern' } };
    case 'WebFetch':
      return { does: 'fetch', about: { line: 'url' } };
    case 'WebSearch':
      return { does: 'fetch', about: { line: 'query' } };
    case 'Agent':
    case 'Task':
      return { does: 'delegate', about: { line: 'description' } };
    case 'ExitPlanMode':
      return { does: 'plan', about: { whole: 'plan' } };
    case 'TodoWrite':
      return { does: 'plan' };
    case 'AskUserQuestion':
      return { does: 'ask' };
    default:
      return { does: 'other' };
  }
}

// The patterns are in functions and no constants: a mutant of a constant runs every test there is.

/**
 * What a line of the user begins with when Claude Code wrote it: a notice for the agent, or what a
 * command printed. It counts only where nobody knows who the line is from.
 */
const hasTag = (text: string) =>
  /^\s*<(?:task-notification|system-reminder|local-command-(?:caveat|stdout|stderr)|command-(?:name|message|args)|bash-(?:input|stdout|stderr))>/.test(
    text
  );
const isInterruption = (text: string) =>
  /^\s*\[Request interrupted by user(?: for tool use)?\]\s*$/.test(text);

/** An id of a call that a client can get as it is. */
const isCallId = (id: unknown): id is string =>
  typeof id === 'string' && /^[\w-]{1,100}$/.test(id);

const isRaw = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const textIn = (from: unknown, name: string): string | null => {
  const value = isRaw(from) ? from[name] : undefined;
  return typeof value === 'string' && value.trim() !== '' ? value : null;
};

/**
 * What one line of a log says, in its order. Nothing, when it is no message, or none of this
 * conversation. `place` is where it begins in the log, and names what it says.
 */
export function entriesIn(line: string, place: number): ConversationEntry[] {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return [];
  }
  // Of a helper, or a note of Claude Code itself.
  if (!isRaw(raw) || raw.isSidechain === true || raw.isMeta === true) return [];
  const at = timeOf(raw.timestamp);
  const named = (part: number) => ({ id: `${place}.${part}`, at });
  if (raw.type === 'assistant') return ofAgent(raw, named);
  if (raw.type === 'user') return ofUser(raw, named);
  const added = raw.type === 'attachment' ? raw.attachment : null;
  // A prompt that was typed while a turn ran is no line of the user.
  return textIn(added, 'type') === 'queued_command'
    ? typed(partsOf((added as Raw).prompt), originOf(added as Raw), named)
    : [];
}

type Named = (part: number) => {
  readonly id: string;
  readonly at: string | null;
};

const partsOf = (content: unknown): unknown[] =>
  Array.isArray(content) ? content : [{ type: 'text', text: content }];

const contentOf = (raw: Raw) =>
  partsOf(isRaw(raw.message) ? raw.message.content : null);

/**
 * Who a line of the user is from. null: it does not say so, as in an older version, or a place that is not
 * known here. A prompt that is missing is worse than one line too many, so that one counts as the user.
 */
const originOf = (raw: Raw): 'human' | 'nobody' | null => {
  const kind = textIn(raw.origin, 'kind');
  if (kind === 'task-notification') return 'nobody';
  return kind === 'human' ? kind : null;
};

function ofAgent(raw: Raw, named: Named): ConversationEntry[] {
  return contentOf(raw).flatMap((part, i): ConversationEntry[] => {
    const type = textIn(part, 'type');
    if (type === 'tool_use') return [callOf(part as Raw, raw.cwd, named(i))];
    const text = type === 'text' ? textIn(part, 'text') : null;
    return text === null
      ? []
      : [said('agent', text, raw.isApiErrorMessage === true, named(i))];
  });
}

function ofUser(raw: Raw, named: Named): ConversationEntry[] {
  // The next lines of the log have its words, and nobody said them.
  if (raw.isCompactSummary === true)
    return [{ kind: 'note', ...named(0), is: 'summarised' }];
  const content = contentOf(raw);
  const results = content.flatMap((part, i): ConversationEntry[] => {
    if (textIn(part, 'type') !== 'tool_result') return [];
    const { tool_use_id: of, is_error: isError } = part as Raw;
    return isCallId(of)
      ? [
          {
            kind: 'result',
            ...named(i),
            of,
            outcome: outcomeOf(isError, raw.toolDenialKind),
          },
        ]
      : [];
  });
  return [...results, ...typed(content, originOf(raw), named)];
}

function outcomeOf(
  isError: unknown,
  denial: unknown
): ConversationResult['outcome'] {
  if (typeof denial === 'string' && isError !== false) return 'refused';
  if (isError === true) return 'failed';
  return isError === false || isError === undefined ? 'ok' : null;
}

/** What the user typed: one message, also when it has pictures between its texts. */
function typed(
  content: readonly unknown[],
  origin: ReturnType<typeof originOf>,
  named: Named
): ConversationEntry[] {
  const texts = content.flatMap((part, i) => {
    const whole = textIn(part, 'type') === 'text' ? textIn(part, 'text') : null;
    const text = whole === null ? '' : withoutEditor(whole);
    return text === '' ? [] : [{ text, i }];
  });
  if (texts.length === 0) return [];
  const { i } = texts[0];
  const text = texts.map((part) => part.text).join('\n');
  if (isInterruption(text))
    return [{ kind: 'note', ...named(i), is: 'interrupted' }];
  if (origin === 'nobody' || (origin === null && hasTag(text))) return [];
  return [said('user', commandIn(text) ?? text, false, named(i))];
}

/** What an editor adds stands before the words of the user, in tags of its own: in the same part, or in another. */
function withoutEditor(text: string): string {
  for (let rest = text; ; ) {
    const tag = /^\s*<(ide_[a-z_]{1,40})>/.exec(rest)?.[1];
    const end = tag ? rest.indexOf(`</${tag}>`) : -1;
    if (!tag || end < 0) return rest;
    rest = rest.slice(end + `</${tag}>`.length).trimStart();
  }
}

/** A command of the user as he typed it. null: it is none, or has no name. */
function commandIn(text: string): string | null {
  if (!hasTag(text)) return null;
  const name = inTag(text, 'command-name');
  return name
    ? [name, inTag(text, 'command-args')].filter(Boolean).join(' ')
    : null;
}

function inTag(text: string, tag: string): string | null {
  const from = text.indexOf(`<${tag}>`);
  const to = text.indexOf(`</${tag}>`, from);
  return from < 0 || to < 0
    ? null
    : text.slice(from + tag.length + 2, to).trim();
}

function said(
  by: 'user' | 'agent',
  text: string,
  failed: boolean,
  named: ReturnType<Named>
): ConversationEntry {
  return {
    kind: 'said',
    ...named,
    by,
    ...cutTo(clean(text), LIMITS.said),
    failed,
  };
}

function callOf(
  part: Raw,
  folder: unknown,
  named: ReturnType<Named>
): ConversationEntry {
  const { id, input } = part;
  const name = textIn(part, 'name');
  const { does, about } = jobOf(name);
  const call = {
    kind: 'call' as const,
    ...named,
    id: isCallId(id) ? id : named.id,
    does,
    tool: lineOf(name, LIMITS.tool) ?? '?',
    about: null,
    whole: null,
    cut: 0,
    questions: [],
  };
  if (does === 'ask') {
    const { questions, cut } = questionsIn(input);
    const first = questions.length > 0 ? questions[0].text : null;
    return { ...call, about: lineOf(first, LIMITS.about), questions, cut };
  }
  if (about === undefined) return call;
  if ('file' in about) {
    const file = textIn(input, about.file);
    return {
      ...call,
      about: file && endOf(fileIn(file, folder), LIMITS.about),
    };
  }
  if ('line' in about)
    return { ...call, about: lineOf(textIn(input, about.line), LIMITS.about) };
  const whole = textIn(input, about.whole);
  if (whole === null) return call;
  const { text, cut } = cutTo(clean(whole), LIMITS.whole);
  return { ...call, about: lineOf(whole, LIMITS.about), whole: text, cut };
}

function questionsIn(input: unknown): {
  questions: ConversationQuestion[];
  cut: number;
} {
  let cut = 0;
  const take = (text: string | null, most: number) => {
    if (text === null) return null;
    const taken = cutTo(clean(text), most);
    cut += taken.cut;
    return taken.text;
  };
  const listIn = (from: unknown, name: string): unknown[] => {
    const list = isRaw(from) ? from[name] : null;
    return Array.isArray(list) ? list : [];
  };
  /** The first ones. What they all say together is missing of the others. */
  const firstOf = <T>(list: T[], most: number) => {
    for (const left of list.slice(most))
      cut += clean(
        Object.values(left as object)
          .flat()
          .join('')
      ).length;
    return list.slice(0, most);
  };
  const all = listIn(input, 'questions').flatMap((asked) => {
    const text = textIn(asked, 'question');
    return text === null ? [] : [{ text, asked }];
  });
  const questions = all.slice(0, LIMITS.questions).map(({ text, asked }) => ({
    text: take(text, LIMITS.question)!,
    heading: take(textIn(asked, 'header'), LIMITS.heading),
    choices: firstOf(
      listIn(asked, 'options').flatMap((option) => {
        const label = textIn(option, 'label');
        const description = textIn(option, 'description');
        return label === null ? [] : [{ label, description }];
      }),
      LIMITS.choices
    ).map(({ label, description }) => ({
      label: take(label, LIMITS.label)!,
      description: take(description, LIMITS.description),
    })),
  }));
  for (const { text } of all.slice(LIMITS.questions)) cut += clean(text).length;
  return { questions, cut };
}

function timeOf(value: unknown): string | null {
  const at = typeof value === 'string' ? Date.parse(value) : null;
  return isTime(at) ? new Date(at).toISOString() : null;
}

const isOfWindows = (file: string) => /^(?:[a-z]:|[\\/]{2})/i.test(file);

/** The file from the folder of the session, or its name alone when it is not in there. */
function fileIn(file: string, folder: unknown): string {
  const base = typeof folder === 'string' ? folder : '';
  const isWindows = isOfWindows(file) || isOfWindows(base);
  /** Without its `..`, or a path could begin with the folder and lead out of it. */
  const split = (one: string) =>
    path.posix
      .normalize(isWindows ? one.replaceAll('\\', '/') : one)
      .split('/')
      .filter((part, i) => part !== '' || i === 0);
  const same = (a: string, b: string | undefined) =>
    isWindows ? a.toLowerCase() === b?.toLowerCase() : a === b;
  const parts = split(file);
  const above = split(base);
  const isAbsolute = parts[0] === '' || isOfWindows(file);
  if (!isAbsolute && parts[0] !== '..') return parts.join('/');
  const isInside =
    base !== '' &&
    parts.length > above.length &&
    above.every((part, i) => same(part, parts[i]));
  if (isInside) return parts.slice(above.length).join('/');
  // The root has no name.
  return parts.at(-1) || '/';
}

/** Each control character but a line break and a tab, and each one that turns the direction of text. */
const clean = (text: string) =>
  text.replaceAll('\r\n', '\n').replace(
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
    '\ufffd'
  );

/** Where to cut, so that no character is left with its first half. */
const placeBefore = (text: string, at: number) =>
  /[\ud800-\udbff]/.test(text.charAt(at - 1)) ? at - 1 : at;

function cutTo(text: string, most: number): { text: string; cut: number } {
  const end = text.length > most ? placeBefore(text, most) : text.length;
  return { text: text.slice(0, end), cut: text.length - end };
}

/** The first line that says something. One that is too long ends with three dots. */
function lineOf(text: string | null, most: number): string | null {
  // No more of it than can matter: it can be a file of some megabytes.
  const start = clean((text ?? '').trimStart().slice(0, 4000));
  const whole = /[^\n\u2028\u2029]+/.exec(start)?.[0].trim();
  if (!whole) return null;
  return whole.length > most
    ? `${whole.slice(0, placeBefore(whole, most - 1))}…`
    : whole;
}

/** The end of a path says more than its beginning. */
function endOf(file: string, most: number): string {
  const whole = clean(file).replace(/[\n\u2028\u2029]/g, '\ufffd');
  return whole.length > most ? `…${whole.slice(1 - most)}` : whole;
}

/** How much text an entry has, as the limit of an answer counts it. */
export function textOf(entry: ConversationEntry): number {
  if (entry.kind === 'said') return entry.text.length;
  if (entry.kind !== 'call') return 0;
  const texts = entry.questions.flatMap(({ text, heading, choices }) => [
    text,
    heading,
    ...choices.flatMap(({ label, description }) => [label, description]),
  ]);
  return [entry.about, entry.whole, ...texts].reduce(
    (sum, text) => sum + (text?.length ?? 0),
    0
  );
}
