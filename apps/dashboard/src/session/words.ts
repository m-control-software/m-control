import type {
  AgentSession,
  ConversationCall,
  ConversationNote,
  ConversationResult,
  SessionStatus,
} from '@m-control/contracts';
import { STATUSES, wordsOf } from '@m-control/tokens';
import type { Act, Acted } from '../hub/act-on-session';
import { ANSWER, AGENT, PLACE, type Place } from '../tile/words';
import { timeOf } from '../hub/words';

/**
 * Every sentence that the view of a session says. None says more than is known: a call that was refused was
 * only wanted, and one without a result may still run.
 */

/** How a call stands. `open`: it has no result, and can still get one. `never`: it cannot any more. */
export type Outcome =
  | NonNullable<ConversationResult['outcome']>
  | 'not-known'
  | 'open'
  | 'never';

type Does = ConversationCall['does'];

/** What was done, what is being done, what was wanted, and what was tried and failed. */
interface Verbs {
  did: string;
  does: string;
  wanted: string;
  tried: string;
}
const verbs = (did: string, does: string, infinitive: string): Verbs => ({
  did,
  does,
  wanted: `Wanted to ${infinitive}`,
  tried: `Tried to ${infinitive}`,
});
const VERBS: Record<Does, Verbs> = {
  read: verbs('Read', 'Reading', 'read'),
  edit: verbs('Edited', 'Editing', 'edit'),
  // A command that failed has run.
  run: { ...verbs('Ran', 'Running', 'run'), tried: 'Ran' },
  search: verbs('Searched for', 'Searching for', 'search for'),
  fetch: verbs('Looked up', 'Looking up', 'look up'),
  delegate: {
    ...verbs('Started a helper', 'Started a helper', 'start a helper'),
    tried: 'Started a helper',
  },
  other: verbs('Used', 'Using', 'use'),
  ask: verbs('Asked you', 'Asked you', 'ask you'),
  plan: verbs('Updated its plan', 'Updating its plan', 'update its plan'),
};
/** What a call is about when the log does not say it, for one and for several. */
const THINGS: Partial<Record<Does, readonly [one: string, many: string]>> = {
  read: ['a file', 'files'],
  edit: ['a file', 'files'],
  run: ['a command', 'commands'],
  search: ['something', 'things'],
  fetch: ['a page', 'pages'],
};
/** How many names a step says before it counts. */
const NAMED: Partial<Record<Does, number>> = { edit: 2 };

const ENDS: Record<Outcome, string> = {
  ok: '',
  failed: 'It failed.',
  refused: 'It was not allowed.',
  'not-known': 'How it ended is not known.',
  open: 'No result yet.',
  never: 'It has no result.',
};

const asSentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);
const quoted = (text: string) => `“${text}”`;

/** One step: one call, or some of one kind in a row that all went well. */
export function stepWords(
  calls: readonly ConversationCall[],
  outcome: Outcome
): string {
  const [{ does, tool, whole }] = calls;
  const { did, does: now, wanted, tried } = VERBS[does];
  const verb = { failed: tried, refused: wanted, open: now }[outcome as string];
  const begin = verb ?? did;
  // These two are for the user, and he is the one who did not want them.
  const isForUser = does === 'ask' || (does === 'plan' && whole !== null);
  const end =
    isForUser && outcome === 'refused' ? 'You turned it down.' : ENDS[outcome];
  const say = (what: string) =>
    [asSentence(what), end].filter(Boolean).join(' ');

  if (does === 'plan') return say(whole === null ? begin : 'Showed you a plan');
  if (does === 'ask') {
    const [first] = calls.map(({ about }) => about);
    const more = calls.flatMap(({ questions }) => questions).length - 1;
    const rest = more > 0 ? ` and ${more} more` : '';
    return first === null
      ? say('Asked you a question')
      : say(`Asked you: ${quoted(first)}${rest}`);
  }
  if (does === 'other')
    return say(
      `${begin} ${tool}${calls.length > 1 ? ` ${calls.length} times` : ''}`
    );
  const abouts = calls.flatMap(
    (call) => (does === 'run' ? commandWords(call) : call.about) ?? []
  );
  if (does === 'delegate') {
    const rest = calls.length > 1 ? ` and ${calls.length - 1} more` : '';
    return say(`${begin}${abouts.length > 0 ? `: ${abouts[0]}` : ''}${rest}`);
  }
  return say(`${begin} ${thingsOf(does, calls, abouts)}`);
}

/** The letters of a command in a step. The contract has as many for what a call is about. */
const COMMAND = 300;
/** A script can be some thousand lines of comment, and every step is made anew with each new entry. */
const LOOKED_THROUGH = 4000;
/** Its first line that does something, and whether that was all. A comment is no news of what ran. */
function commandWords({ about, whole }: ConversationCall): string | null {
  let first: RegExpExecArray | null = null;
  for (const line of (whole ?? '').matchAll(/[^\n\u2028\u2029]+/g)) {
    if (line.index > LOOKED_THROUGH) break;
    const words = line[0].trimStart();
    if (words === '') continue;
    const isComment = words.startsWith('#');
    if (first === null || !isComment) first = line;
    if (!isComment) break;
  }
  if (whole === null || first === null) return about;
  const words = startOf(first[0].trim(), COMMAND);
  const isAll = whole.slice(first.index + first[0].length).trim() === '';
  return isAll ? words : `${words} (more lines follow)`;
}

/** Not longer than that, and never half of a letter at its end. */
const startOf = (line: string, most: number) =>
  line.length <= most
    ? line
    : `${line
        .slice(0, most - 1)
        .replace(/[\ud800-\udbff]$/, '')
        .trimEnd()}…`;

/** "package.json and 11 more files". A file that was read twice is one file. */
function thingsOf(
  does: Does,
  calls: readonly ConversationCall[],
  abouts: readonly string[]
): string {
  const [one, many] = THINGS[does]!;
  const isFile = does === 'read' || does === 'edit';
  const names = isFile ? [...new Set(abouts)] : abouts;
  const count = names.length + (calls.length - abouts.length);
  if (names.length === 0) return count === 1 ? one : `${count} ${many}`;
  const said = names.slice(0, NAMED[does] ?? 1);
  const rest = count - said.length;
  if (rest === 0) return said.join(' and ');
  return `${said.join(', ')} and ${rest} more ${rest === 1 ? many.slice(0, -1) : many}`;
}

/** The first letters of a prompt, in one line: the whole of it is in the conversation. */
const PROMPT = 200;
export function promptWords(text: string): string {
  const line = text
    .slice(0, PROMPT * 4)
    .replace(/\s+/g, ' ')
    .trim();
  if (line.length <= PROMPT && text.length <= PROMPT * 4)
    return `You asked: ${quoted(line)}`;
  // Never half of a letter.
  const start = line.slice(0, PROMPT - 1).replace(/[\ud800-\udbff]$/, '');
  return `You asked: ${quoted(`${start.trimEnd()}…`)}`;
}

export const NOTES: Record<ConversationNote['is'], string> = {
  interrupted: 'You interrupted.',
  summarised: 'The agent has summarised the conversation here.',
  'too-large': 'A part here is too large to show.',
};

/** An open call, whole: what it is, before its text. */
export function openWords({ does, tool, about, whole }: ConversationCall) {
  const what = {
    read: 'Read',
    edit: 'Edit',
    run: 'Run a command',
    search: 'Search for',
    fetch: 'Look up',
    delegate: 'Start a helper',
    ask: 'Ask you',
    plan: whole === null ? 'Update its plan' : 'Go on with this plan',
    other: `Use ${tool}`,
  }[does];
  return whole === null && about !== null ? `${what}: ${about}` : what;
}

export const MORE = {
  open: 'Open right now:',
  earlier: 'Earlier steps are not shown.',
  begins: 'The conversation begins here.',
  left: 'Without the thinking of the agent, what the tools gave, and the work of helpers.',
  failed: 'The turn ended with an error.',
  noAnswer: 'No answer yet.',
  nothing: 'The newest part of this conversation has nothing to show.',
};

/** What a text lacks at its end. */
export const cutWords = (cut: number) =>
  `The end is missing: ${cut.toLocaleString('en-US')} more ${cut === 1 ? 'character' : 'characters'}.`;

type Runs = Pick<AgentSession, 'surface'>;
const SHOWS: Record<Place, string> = {
  terminal: 'The terminal shows',
  vscode: 'VS Code shows',
  desktop: 'The desktop app shows',
};

/** What the status says, and who shows the rest. Only for a status that needs the user. */
export function waitWords({
  status,
  verified,
  surface,
}: Pick<AgentSession, 'status' | 'verified'> & Runs) {
  const shows = surface ? SHOWS[surface] : 'The place where it runs shows';
  return {
    is: `${wordsOf(status, { inferred: !verified })}.`,
    where:
      status === 'awaiting-permission'
        ? `${shows} for what.`
        : `${shows} the question.`,
  };
}

const IN: Record<Place, string> = {
  terminal: 'in the terminal',
  vscode: 'in VS Code',
  desktop: 'in the desktop app',
};

/** The right column: where to answer, or where it runs. */
export function placeWords(status: SessionStatus, { surface }: Runs) {
  const only = 'm-control only watches this session';
  if (STATUSES[status].needsYou)
    return {
      is: surface ? ANSWER[surface][0] : 'Answer where it runs',
      more: `${only}, so it cannot answer for you.`,
    };
  if (status === 'ended')
    return {
      is: surface ? `It ran ${IN[surface]}` : 'It has ended',
      more: 'm-control only watched this session.',
    };
  return {
    is: surface ? `Runs ${IN[surface]}` : 'Where it runs is not known',
    more: `${only}.`,
  };
}

const SHOW: Record<Place, string> = {
  terminal: 'Show the terminal',
  vscode: 'Show VS Code',
  desktop: 'Show the Claude app',
};

/** The two buttons: where it runs, and its folder. */
export const actWords = ({ surface }: Runs): Record<Act, string> => ({
  window: surface ? SHOW[surface] : 'Show its window',
  folder: 'Open the folder',
});

/** Where there is room for one word. Each is a part of the whole name, which a screen reader says. */
export const actShortWords = ({ surface }: Runs): Record<Act, string> => ({
  window: surface ? SHORT[surface] : 'Window',
  folder: 'Folder',
});
const SHORT: Record<Place, string> = {
  terminal: 'Terminal',
  vscode: 'VS Code',
  desktop: 'Claude app',
};

export const ACTING: Record<Act, string> = {
  window: 'Looking for the window.',
  folder: 'Opening the folder.',
};

const PROGRAM: Record<NonNullable<Acted['program']>, string> = {
  'windows-terminal': 'Windows Terminal',
  vscode: 'VS Code',
  desktop: 'the Claude app',
  'file-manager': 'Explorer',
  console: 'its window',
  other: 'its window',
};
const asStart = (text: string) => text[0].toUpperCase() + text.slice(1);

/**
 * What came of a tap. Only `shown` says that something is in front, because only then has the system said so. Of a
 * program with tabs or several windows it says what nobody could choose, and what to look for.
 */
export function actedWords(
  { outcome, program }: Acted,
  project: string | null
): string {
  const its = program ? PROGRAM[program] : 'its window';
  switch (outcome) {
    case 'shown': {
      const inFront = `${asStart(its)} is in front`;
      const last = `${inFront}: the window that you used last.`;
      if (program === 'windows-terminal')
        return `${last} m-control cannot choose the tab${project ? `: look for ${project}` : ''}.`;
      if (program === 'vscode')
        return project ? `${last} Look for ${project}.` : last;
      return `${inFront}.`;
    }
    case 'behind':
      return `Windows kept ${its} behind. Its button in the taskbar flashes.`;
    case 'asked':
      return `m-control asked Windows for ${its}, and cannot tell whether it came.`;
    case 'not-found':
      return 'm-control found no window for this session. Open Windows Terminal first, and start Claude in it. In WSL and over SSH it finds none.';
    case 'no-folder':
      return 'm-control does not know the folder of this session, or it is not there any more.';
    case 'not-local':
      return 'The folder is not on a disk of this computer. m-control opens only those.';
    case 'ended':
      return 'This session has ended.';
    case 'not-here':
      return 'm-control can do this on Windows only.';
    case 'demo':
      return 'A demo starts nothing.';
    case 'busy':
      return 'Something else is being opened. Try again in a moment.';
    case 'late':
      return 'No answer came in time. It may have come to the front all the same: look at your windows.';
    case 'failed':
    case 'fault':
      return 'It did not work. The log of the hub says more.';
    case 'unknown':
      return 'Nobody knows whether it was done: the hub did not answer. Look at your windows first.';
    case 'not-allowed':
      return 'This screen may not do that.';
  }
}

/** "Claude · work · Terminal". */
export const fromWords = ({
  agent,
  profile,
  surface,
}: Pick<AgentSession, 'agent' | 'profile'> & Runs) =>
  [AGENT[agent], profile, surface && PLACE[surface]]
    .filter(Boolean)
    .join(' · ');

/** Why there is no conversation to show. */
export type Why =
  | 'reading'
  | 'no-conversation'
  | 'not-yet'
  | 'not-now'
  | 'fault'
  | 'not-allowed'
  | 'silent'
  | 'gone';
export const WHY: Record<Why, string> = {
  reading: 'Reading the conversation.',
  'no-conversation': 'm-control cannot read the conversation of this session.',
  'not-yet': 'This session has no conversation yet.',
  'not-now': 'The conversation could not be read now. m-control tries again.',
  fault: 'The hub had a fault. Its log says where.',
  'not-allowed': 'This screen may not show conversations.',
  silent: 'The conversation can be read when the hub answers again.',
  gone: 'This session is gone.',
};

/** For the head, while the hub does not answer. */
export const silentWords = (heard: number | null, now: number) =>
  heard === null
    ? 'The hub does not answer.'
    : `The hub has not answered since ${timeOf(new Date(heard), new Date(now))}.`;
