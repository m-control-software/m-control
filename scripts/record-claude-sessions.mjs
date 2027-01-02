// Records what Claude Code writes about its sessions, for the tests of B-109 and B-203.
// The owner runs it by hand, on a computer of his own, and a guide on the screen says what
// to do:
//
//   node scripts/record-claude-sessions.mjs                 the terminal, 19 situations
//   node scripts/record-claude-sessions.mjs --part=apps     the desktop app and VS Code
//   node scripts/record-claude-sessions.mjs --part=short    the nine that B-109 needs
//   node scripts/record-claude-sessions.mjs --part=hooks    what its hooks say, for B-202
//   node scripts/record-claude-sessions.mjs --only=<name>[,<name> ...]
//
// For the hooks, Claude Code gets a config folder of its own, `config-<n>` next to `play-<n>`, with this
// script as its hook. So the settings of the user stay as they are, and no session of his is in it. A hook
// hands over three words and the names of the fields of its payload, in memory: `tellHook`.
//
// It needs Node 20 or newer and only this one file. It writes
// ~/m-control-recording/claude-code-sessions-<n>.jsonl and makes the empty folder
// play-<n> next to it. It changes no setting.
//
// The files that it reads hold a credential, folders, names and prompts, and a recording
// is made for a public repository. So:
//
//   1. Nothing about a session outside of `play` leaves the memory: `Gate`, in one place.
//      The guide sees only the lines that were written, so neither does the screen.
//   2. Nothing is copied and cleaned. `Maker` makes each value new, from the lists below.
//   3. Every line is compared with `problemsOf` before it is written. `pnpm leaks` uses the
//      same rules on a recording in the repository.
//   4. A `.key` file is never opened: the name of a file to read is made from a number.
//   5. What is printed holds no folder of the user and no message of an error. Both can
//      quote what was read.
//
// Why it is like this: the design of the change b-133-record-claude-sessions in openspec/.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const LOOK_MS = 250;
const PROCESS_MS = 1000;
const DAY_MS = 86_400_000;
/** 100 ns units between 1601, where a FILETIME starts, and 1970. */
const FILETIME_1970 = 116_444_736_000_000_000n;
const FILETIME_2000 = 125_911_584_000_000_000n;
const FILETIME_2100 = 157_469_184_000_000_000n;
const DAY_100NS = 864_000_000_000n;

/** How far the clock of a disk can be behind the one of a program. */
const CLOCK_MS = 100;

const MAX_SESSION_FILE = 64 * 1024;
const MAX_LOG_READ = 4 * 1024 * 1024;
const MAX_LOG_LINES = 5000;
const MAX_HELD = 2000;
const MAX_OTHER = 40;
const MAX_FAULTS = 20;
const MAX_NAMES = 900;
const MAX_QUESTIONS = 100;

// ----- The lists --------------------------------------------------------------
// Seen on Linux with Claude Code 2.1.358, or in its public documentation and that of the
// API. A word that is not here becomes `other-1`, and the owner is asked at the end.

export const WORDS = {
  status: ['busy', 'waiting', 'idle', 'shell'],
  waitingFor: [
    'permission prompt',
    'input needed',
    'sandbox request',
    'worker request',
    'dialog open',
  ],
  entrypoint: ['cli', 'claude-vscode', 'claude-desktop'],
  kind: ['interactive', 'background'],
  /** The events for which a recording of hooks has an entry in the settings. */
  hook: [
    'PermissionRequest',
    'PermissionDenied',
    'Notification',
    'PostToolUse',
    'Stop',
    'StopFailure',
    'Interrupt',
  ],
  notification: [
    'permission_prompt',
    'idle_prompt',
    'auth_success',
    'auth_storage_failure',
    'elicitation_dialog',
    'elicitation_url_dialog',
    'elicitation_complete',
    'elicitation_response',
    'agent_needs_input',
    'agent_completed',
    'quota_auto_resume_fired',
    'quota_auto_resume_stale',
    'quota_auto_resume_disabled',
    'plugin_notification',
  ],
  type: [
    'user',
    'assistant',
    'system',
    'mode',
    'permission-mode',
    'atis-latch',
    'api-request',
    'api-request-blob',
    'api-request-route',
    'api-request-shape',
    'attachment',
    'call-started',
    'cost-state',
    'declined-call',
    'file-history-delta',
    'file-history-snapshot',
    'last-prompt',
    'pr-link',
    'queue-operation',
    'tools-used',
  ],
  subtype: ['local_command', 'model_fallback', 'turn_duration'],
  stop_reason: [
    'end_turn',
    'tool_use',
    'stop_sequence',
    'max_tokens',
    'pause_turn',
    'refusal',
  ],
  content: [
    'text',
    'tool_use',
    'tool_result',
    'thinking',
    'redacted_thinking',
    'image',
    'document',
  ],
  // `mcp` stands for every tool of a server that the user added: its name is his.
  tools: [
    'Agent',
    'AskUserQuestion',
    'Bash',
    'BashOutput',
    'Edit',
    'ExitPlanMode',
    'Glob',
    'Grep',
    'KillShell',
    'ListAgents',
    'NotebookEdit',
    'PowerShell',
    'Read',
    'ReportFindings',
    'ScheduleWakeup',
    'Skill',
    'Task',
    'TaskOutput',
    'TaskStop',
    'TodoWrite',
    'ToolSearch',
    'WebFetch',
    'WebSearch',
    'Workflow',
    'Write',
    'mcp',
  ],
  permissionMode: [
    'default',
    'acceptEdits',
    'plan',
    'auto',
    'dontAsk',
    'bypassPermissions',
  ],
  permissionDecision: ['accept', 'reject'],
  permissionSource: ['config', 'user_temporary'],
  permissionScope: ['once'],
  toolDenialKind: ['user-rejected'],
  apiErrorType: [
    'invalid_request_error',
    'authentication_error',
    'billing_error',
    'permission_error',
    'not_found_error',
    'request_too_large',
    'rate_limit_error',
    'api_error',
    'timeout_error',
    'overloaded_error',
  ],
  /** The whole text of a message, when it is short and in square brackets. */
  bracket: [
    '[Request interrupted by user]',
    '[Request interrupted by user for tool use]',
  ],
};

/** The model that Claude Code names for a line that it wrote itself. */
const OWN_MODEL = '<synthetic>';

/** The names of the fields in the payload of a hook. A line has those that were there, and no value of one. */
const HOOK_FIELDS =
  'agent_id agent_type background_tasks context_window cwd duration_ms effort error error_details hook_event_name last_assistant_message mcp_server message model notification_type permission_mode permission_suggestions prompt_id reason scratchpad_dir session_crons session_id source stop_hook_active title tool_input tool_name tool_response tool_use_id transcript_path via'.split(
    ' '
  );

/**
 * Names of fields that are known and dropped: the last line of a recording lists them
 * without a question. These must never become fields that are kept:
 *   - `pidDomain`: on Linux it holds an id of the machine;
 *   - `messagingSocketPath`: a path;
 *   - `name`: made from the name of the folder;
 *   - `credential`, and whatever the credential field of a session file is called.
 */
export const DROPPED = {
  file: 'asksForConvertedSkills messagingSocketPath name nameSince nameSource peerFeatures peerProtocol pidDomain'.split(
    ' '
  ),
  log: 'agentId apiBlockIndex apiErrorStatus atis attachment attributionAgent backup base brief cacheControl call commandRun content credential cwd durationMs echoWireToolInputs effort entrypoint error explicit failedResponseHadNoToolCall fallbackModel gitBranch hasUnknownModelCost hash id input isSnapshotUpdate keep lastPrompt lastRowUuid leafUuid level madeBy messageCount messageId mode modelUsage name operation origin originalModel params parentUuid perTurnEffort promptCacheRequested promptId promptSource promptUuid provider querySource queueSkipAttachments rendered renderedBesideToolResult renderedRole requestDigest requestRef requestedModel rowSource sandboxed sentAtMs sessionId session_id shape shapeHash snapshot snapshotMessageId sourceToolAssistantUUID startTime tail thread toolCallEnded toolDenialBeforeRun toolInputStreamMs toolLimits toolResultParts toolResultScreened toolResultWriteKind toolUseId tools totalAPIDuration totalAPIDurationWithoutRetries totalCostUSD totalDuration totalLinesAdded totalLinesRemoved totalToolDuration trackingPath trigger turnOrigin turnPosition turnPromptId userType uuid version'.split(
    ' '
  ),
  message:
    'container context_management diagnostics id output_config role stop_details stop_sequence type usage'.split(
      ' '
    ),
  /** None: each name is in the line of its event, or nobody has seen it yet. */
  hook: [],
};

/**
 * The shapes of tokens and keys. `pnpm leaks` looks for them in every file, and shows only
 * what is before the group.
 */
export const TOKENS = [
  /(?<![A-Za-z0-9])(?:sk-ant-|sk-(?:proj-|svcacct-)?(?=[\w-]*\d)|gh[pousr]_|github_pat_|glpat-|npm_|xox[abeoprs]-)([\w-]{16,})/g,
  /(?<![A-Za-z0-9])(?:AKIA|ASIA|AIza)((?<=AIza)[\w-]{30,}|(?<=A[KS]IA)[A-Z0-9]{16}(?![A-Za-z0-9]))/g,
  /(?<![\w-])eyJ([\w-]{8,}[.][\w-]{8,}[.][\w-]{8,})/g,
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----()/g,
  /(?<![\w-])(?:Bearer|Basic) ((?=[^\s]*\d)[\w+/=.~-]{20,})/g,
];

// ----- What a recording may hold ------------------------------------------------
// A rule for each field, for the recorder before it writes and for `pnpm leaks`.

const NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const WORD = /^[A-Za-z0-9 _.:<>[\]-]{1,60}$/;
const OTHER = /^other-(?:[1-9]\d?|more)$/;
const FAR = 'far';
const KINDS = ['string', 'number', 'boolean', 'null', 'array', 'object', FAR];
const SEEN = [
  'appeared',
  'changed',
  'missing',
  'empty',
  'not-json',
  'not-an-object',
  'locked',
  'too-long',
];
const SAW = [
  ...WORDS.status,
  'new-file',
  'new-session',
  'file-gone',
  'process-gone',
  'failed',
];

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const whole = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
const like = (pattern) => (v) => typeof v === 'string' && pattern.test(v);
const among = (list) => (v) => list.includes(v);
const listOf = (rule, max) => (v) =>
  Array.isArray(v) && v.length <= max && v.every(rule);
const flag = (v) => typeof v === 'boolean';
const isTrue = (v) => v === true;
const word = (field) => (v) => WORDS[field].includes(v) || like(OTHER)(v);
const at = whole(0, DAY_MS);
const time = whole(-DAY_MS, DAY_MS);
const start = (v) =>
  like(/^T[1-9]\d{0,2}$/)(v) ||
  (like(/^(?:0|-?[1-9]\d{0,11})$/)(v) &&
    BigInt(v) <= DAY_100NS &&
    BigInt(v) >= -DAY_100NS);
/** Or only of which kind it is, when that is not the expected one. */
const orKind = (rule) => (v) =>
  isPlain(v)
    ? Object.keys(v).join() === 'wrongKind' && KINDS.includes(v.wrongKind)
    : rule(v);
const P = '[1-9]\\d{0,3}';

/** The fields of a session file that are kept. */
const FILE_RULES = {
  pid: orKind(like(new RegExp(`^P${P}$`))),
  sessionId: orKind(like(new RegExp(`^S${P}$`))),
  cwd: orKind(among(['D1', 'D1/…'])),
  version: orKind(like(/^\d{1,3}\.\d{1,3}\.\d{1,5}$/)),
  kind: orKind(word('kind')),
  entrypoint: orKind(word('entrypoint')),
  status: orKind(word('status')),
  waitingFor: orKind(word('waitingFor')),
  statusUpdatedAt: orKind(time),
  updatedAt: orKind(time),
  startedAt: orKind(time),
  promptedAt: orKind(time),
  sessionSince: orKind(time),
  procStart: orKind(start),
};

/** What is kept of a line of a log. */
const LOG_RULES = {
  type: orKind(word('type')),
  subtype: orKind(word('subtype')),
  stop_reason: orKind(word('stop_reason')),
  /** `text` alone is a message that is one text and no list. */
  content: orKind((v) => v === 'text' || listOf(word('content'), 20)(v)),
  tools: listOf(word('tools'), 20),
  bracket: word('bracket'),
  ownModel: isTrue,
  permissionMode: orKind(word('permissionMode')),
  permissionDecision: orKind(word('permissionDecision')),
  permissionSource: orKind(word('permissionSource')),
  permissionScope: orKind(word('permissionScope')),
  toolDenialKind: orKind(word('toolDenialKind')),
  toolDenialByPerson: orKind(flag),
  apiErrorType: orKind(word('apiErrorType')),
  isSidechain: orKind(flag),
  isMeta: orKind(flag),
  isApiErrorMessage: orKind(flag),
  isAbortedMidStream: orKind(flag),
  pendingBackgroundAgentCount: orKind(whole(0, 1000)),
  interruptedMessageId: isTrue,
  interrupted: orKind(flag),
  timestamp: orKind(time),
  notJson: isTrue,
  notAnObject: isTrue,
  tooLong: isTrue,
};

const situation = (v) => SITUATIONS.some((s) => s.name === v);
const LOG_NAME = new RegExp(`^S${P}(?:/A${P})?$`);

/** The kinds of lines: the field that tells one, what it needs, what it can have. */
const LINES = {
  recording: {
    needs: {
      recording: among(['claude-code-sessions']),
      format: among([1]),
      os: among(['windows', 'linux', 'macos']),
      everyMs: whole(1, 60_000),
      part: among(['terminal', 'apps', 'short', 'hooks', 'only']),
      startTimes: flag,
      madeUp: listOf(like(/^[\x20-\x7e]{1,200}$/), 20),
    },
  },
  mark: {
    needs: {
      at,
      mark: among(['begin', 'end', 'redo', 'skipped']),
      situation,
      try: whole(1, 99),
    },
    can: { saw: listOf(among(SAW), 60), missed: listOf(among(SAW), 10) },
  },
  folder: {
    needs: {
      at,
      folder: among(['rename', 'change']),
      name: like(new RegExp(`^P${P}(?:[._-](?:json|key|tmp|lock|x)?){0,12}$`)),
    },
  },
  file: {
    needs: {
      at,
      file: like(new RegExp(`^P${P}\\.json$`)),
      by: among(['timer', 'folder']),
      seen: among(SEEN),
    },
    can: { fields: FILE_RULES },
  },
  process: {
    needs: {
      at,
      process: like(new RegExp(`^P${P}$`)),
      alive: flag,
      start: (v) => v === null || start(v),
    },
  },
  log: {
    needs: { at, log: like(LOG_NAME) },
    can: {
      lines: LOG_RULES,
      fromEnd: isTrue,
      shorter: isTrue,
      stopped: isTrue,
    },
  },
  hook: {
    needs: {
      at,
      hook: word('hook'),
      session: like(new RegExp(`^S${P}$`)),
      payload: listOf(among(HOOK_FIELDS), 60),
    },
    can: { type: word('notification') },
  },
  notKept: { needs: { at, notKept: whole(1, 1_000_000) } },
  fault: {
    needs: { at, fault: like(/^[A-Z][A-Z0-9_]{1,40}$/) },
    can: { line: whole(1, 100_000) },
  },
  refused: { needs: { at, refused: like(/^[A-Za-z_.]{1,60}$/) } },
  end: {
    needs: {
      end: isTrue,
      words: (v) =>
        isPlain(v) &&
        Object.entries(v).every(([k, w]) => like(OTHER)(k) && like(WORD)(w)),
      names: listOf(like(NAME), 500),
      dropped: (v) =>
        isPlain(v) &&
        // The recordings from before B-202 have no hooks.
        /^file,log,message(,hook)?$/.test(Object.keys(v).join()) &&
        Object.values(v).every(listOf(like(NAME), 1000)),
      droppedOther: whole(0, 1_000_000),
    },
  },
};
/** Where a rule is one for each field, and what is in it. */
const NESTED = new Set([FILE_RULES, LOG_RULES]);

function problemsIn(value, rules, where) {
  if (!isPlain(value)) return [`${where} is no object`];
  const problems = [];
  for (const [key, inside] of Object.entries(value)) {
    // Never the key itself: it can be what must not be there.
    if (!Object.hasOwn(rules, key)) problems.push(`${where}.unknown`);
    else if (!NESTED.has(rules[key])) {
      if (!rules[key](inside)) problems.push(`${where}.${key}`);
    } else if (key === 'lines' && Array.isArray(inside)) {
      for (const l of inside)
        problems.push(...problemsIn(l, rules[key], `${where}.${key}`));
    } else problems.push(...problemsIn(inside, rules[key], `${where}.${key}`));
  }
  return problems;
}

/** What a line has that no rule allows, as names of fields and never as values. */
export function problemsOf(line) {
  if (!isPlain(line)) return ['line'];
  // `mark` and not `log`, for example: the first of these names that the line has.
  const kind = Object.keys(LINES).find((k) => Object.hasOwn(line, k));
  if (!kind) return ['line.unknown'];
  const { needs, can = {} } = LINES[kind];
  return [
    ...Object.keys(needs)
      .filter((key) => !Object.hasOwn(line, key))
      .map((key) => `${kind}.${key}.missing`),
    ...problemsIn(line, { ...needs, ...can }, kind),
  ];
}

/** Every `other-1` that is in a value. */
function othersIn(value) {
  if (typeof value === 'string') return OTHER.test(value) ? [value] : [];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(othersIn);
}

/** What is wrong with a whole recording: `{ line, what }`, and never a value. */
export function problemsOfRecording(text, fileName) {
  const found = [];
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const parsed = lines.map((l, i) => {
    let line;
    try {
      line = JSON.parse(l);
    } catch {
      found.push({ line: i + 1, what: 'this line is no JSON' });
      return {};
    }
    for (const what of problemsOf(line))
      found.push({ line: i + 1, what: `no rule allows what is in ${what}` });
    return isPlain(line) ? line : {};
  });
  const first = parsed[0] ?? {};
  const last = parsed.at(-1) ?? {};
  const say = (line, what) => found.push({ line, what });
  if (first.recording === undefined)
    say(1, 'the first line has to say what this recording is');
  if (last.end !== true)
    say(lines.length, 'the last line is missing: the run was cut off');
  parsed.forEach((line, i) => {
    if (i > 0 && line.recording !== undefined)
      say(i + 1, 'a second first line');
    if (i < parsed.length - 1 && line.end !== undefined)
      say(i + 1, 'a last line that is not the last');
  });
  if (last.end === true && isPlain(last.dropped)) {
    const names = Array.isArray(last.names) ? last.names : [];
    for (const [place, all] of Object.entries(last.dropped))
      for (const name of Array.isArray(all) ? all : [])
        if (!DROPPED[place]?.includes(name) && !names.includes(name))
          say(
            lines.length,
            `a name in dropped.${place} is neither on the list nor in names`
          );
    const used = new Set(parsed.slice(0, -1).flatMap(othersIn));
    for (const other of Object.keys(last.words ?? {}))
      if (!used.has(other)) say(lines.length, 'a word that no line uses');
  }
  const madeUp = Array.isArray(first.madeUp) && first.madeUp.length > 0;
  if (madeUp !== /\.made-up\.jsonl$/.test(fileName))
    say(
      1,
      'a recording that was changed by hand is named ….made-up.jsonl and says in madeUp what was changed, and no other one does'
    );
  return found;
}

// ----- New values -----------------------------------------------------------------

const kindOf = (v) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const wrongKind = (v) => ({ wrongKind: kindOf(v) });

/** The same number for the same value, in the order in which they came. */
function standIns(letter) {
  const known = new Map();
  return (value) => {
    if (!known.has(value)) known.set(value, `${letter}${known.size + 1}`);
    return known.get(value);
  };
}

/**
 * Makes what a recording holds. What goes in is raw, and what comes out is a stand-in, a
 * distance in time, a yes or no, a small number or a word of the lists. The raw values
 * that it has to remember are private.
 */
class Maker {
  #startedAt;
  #isPlay;
  #processes = standIns('P');
  #sessions = standIns('S');
  #helpers = standIns('A');
  #starts = standIns('T');
  /** Raw word -> `{ as, field }`. */
  #others = new Map();
  #dropped = {
    file: new Set(),
    log: new Set(),
    message: new Set(),
    hook: new Set(),
  };

  constructor(startedAt, isPlay) {
    this.#startedAt = startedAt;
    this.#isPlay = isPlay;
  }

  process = (v) => (Number.isInteger(v) ? this.#processes(v) : wrongKind(v));
  session = (v) => (typeof v === 'string' ? this.#sessions(v) : wrongKind(v));
  helper = (v) => this.#helpers(v);
  folder = (v) =>
    typeof v === 'string' ? (this.#isPlay(v) ? 'D1' : 'D1/…') : wrongKind(v);
  flag = (v) => (typeof v === 'boolean' ? v : wrongKind(v));
  count = (v) =>
    whole(0, 1000)(v)
      ? v
      : { wrongKind: typeof v === 'number' ? FAR : kindOf(v) };
  version = (v) =>
    FILE_RULES.version(v) && typeof v === 'string' ? v : wrongKind(v);

  time = (v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return wrongKind(v);
    const distance = Math.round(v - this.#startedAt);
    return time(distance) ? distance : { wrongKind: FAR };
  };

  timeOfText = (v) => {
    const ms = typeof v === 'string' ? Date.parse(v) : NaN;
    return Number.isNaN(ms) ? wrongKind(v) : this.time(ms);
  };

  /** A FILETIME has more digits than a number holds, so it is a text here and there. */
  start = (v) => {
    if (typeof v !== 'string') return wrongKind(v);
    const n = /^\d{1,20}$/.test(v) ? BigInt(v) : 0n;
    if (n < FILETIME_2000 || n >= FILETIME_2100) return this.#starts(v);
    const distance = n - (BigInt(this.#startedAt) * 10_000n + FILETIME_1970);
    return start(String(distance)) ? String(distance) : { wrongKind: FAR };
  };

  word = (field, v) => {
    if (typeof v !== 'string') return wrongKind(v);
    if (WORDS[field].includes(v)) return v;
    const known = this.#others.get(v);
    if (known) return known.as;
    if (this.#others.size >= MAX_OTHER) return 'other-more';
    const as = `other-${this.#others.size + 1}`;
    this.#others.set(v, { as, field });
    return as;
  };

  /** Remembers the names of fields that are not kept. Their values are not looked at. */
  drop(place, names) {
    for (const name of names)
      if (this.#dropped[place].size < MAX_NAMES) this.#dropped[place].add(name);
  }

  /**
   * What the owner decides at the end: `{ text, field, keep() }`, the longest first. The
   * second answer is how many he is not asked about, because they do not look like a word
   * or a name of a program, or have a name of this computer or a token in them.
   */
  questions(namesOfThisComputer) {
    const known = (text) =>
      TOKENS.some((shape) => text.search(shape) >= 0) ||
      namesOfThisComputer.some(
        (n) => n.length > 2 && text.toLowerCase().includes(n.toLowerCase())
      );
    const words = [...this.#others].map(([text, entry]) => ({
      text,
      about: `a word in the field ${entry.field}`,
      ok: WORD.test(text) && !known(text),
      keep: () => (entry.kept = true),
    }));
    const names = new Map();
    for (const place of Object.keys(this.#dropped))
      for (const text of this.#dropped[place])
        if (!DROPPED[place].includes(text)) names.set(text, false);
    this.#names = names;
    const all = [
      ...words,
      ...[...names.keys()].map((text) => ({
        text,
        about: 'the name of a field',
        ok: NAME.test(text) && !known(text),
        keep: () => names.set(text, true),
      })),
    ];
    const ask = all.filter((q) => q.ok).slice(0, MAX_QUESTIONS);
    return {
      ask: ask.sort(
        (a, b) => b.text.length - a.text.length || (a.text < b.text ? -1 : 1)
      ),
      notAsked: all.length - ask.length,
    };
  }
  #names = new Map();

  /** The last line. Without `questions` before it, nothing new is kept. */
  lastLine() {
    if (this.#names.size === 0) this.questions([]);
    const kept = (place) =>
      [...this.#dropped[place]]
        .filter((n) => DROPPED[place].includes(n) || this.#names.get(n))
        .sort();
    const names = [...this.#names];
    return {
      end: true,
      words: Object.fromEntries(
        [...this.#others]
          .filter(([, entry]) => entry.kept)
          .map(([text, entry]) => [entry.as, text])
      ),
      names: names
        .filter(([, keep]) => keep)
        .map(([name]) => name)
        .sort(),
      dropped: {
        file: kept('file'),
        log: kept('log'),
        message: kept('message'),
        ...(kept('hook').length > 0 && { hook: kept('hook') }),
      },
      droppedOther: names.filter(([, keep]) => !keep).length,
    };
  }
}

/** The fields of a session file, made new. */
function shapeOfSession(raw, make) {
  const how = {
    pid: make.process,
    sessionId: make.session,
    cwd: make.folder,
    version: make.version,
    kind: (v) => make.word('kind', v),
    entrypoint: (v) => make.word('entrypoint', v),
    status: (v) => make.word('status', v),
    waitingFor: (v) => make.word('waitingFor', v),
    statusUpdatedAt: make.time,
    updatedAt: make.time,
    startedAt: make.time,
    promptedAt: make.time,
    sessionSince: make.time,
    procStart: make.start,
  };
  make.drop(
    'file',
    Object.keys(raw).filter((k) => !Object.hasOwn(how, k))
  );
  const fields = {};
  for (const key of Object.keys(how))
    if (Object.hasOwn(raw, key)) fields[key] = how[key](raw[key]);
  return fields;
}

/** What one line of a log is like. No text of it, and nothing that has no name here. */
function shapeOfLogLine(text, make) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { notJson: true };
  }
  if (!isPlain(raw)) return { notAnObject: true };
  const how = {
    type: (v) => make.word('type', v),
    subtype: (v) => make.word('subtype', v),
    permissionMode: (v) => make.word('permissionMode', v),
    toolDenialKind: (v) => make.word('toolDenialKind', v),
    toolDenialByPerson: make.flag,
    apiErrorType: (v) => make.word('apiErrorType', v),
    isSidechain: make.flag,
    isMeta: make.flag,
    isApiErrorMessage: make.flag,
    isAbortedMidStream: make.flag,
    pendingBackgroundAgentCount: make.count,
    timestamp: make.timeOfText,
  };
  /** Looked into below, each for a few things with a name. */
  const inside = [
    'message',
    'permissionDecision',
    'toolUseResult',
    'interruptedMessageId',
  ];
  make.drop(
    'log',
    Object.keys(raw).filter(
      (k) => !Object.hasOwn(how, k) && !inside.includes(k)
    )
  );
  const line = {};
  for (const key of Object.keys(how))
    if (Object.hasOwn(raw, key)) line[key] = how[key](raw[key]);

  if (Object.hasOwn(raw, 'interruptedMessageId'))
    line.interruptedMessageId = true;
  const decision = raw.permissionDecision;
  if (isPlain(decision)) {
    for (const [from, to] of [
      ['decision', 'permissionDecision'],
      ['source', 'permissionSource'],
      ['grantScope', 'permissionScope'],
    ])
      if (Object.hasOwn(decision, from))
        line[to] = make.word(to, decision[from]);
  } else if (decision !== undefined) {
    line.permissionDecision = make.word('permissionDecision', decision);
  }
  if (
    isPlain(raw.toolUseResult) &&
    Object.hasOwn(raw.toolUseResult, 'interrupted')
  )
    line.interrupted = make.flag(raw.toolUseResult.interrupted);
  if (isPlain(raw.message)) addMessage(line, raw.message, make);
  return line;
}

function addMessage(line, message, make) {
  const { content, model, stop_reason: stop } = message;
  make.drop(
    'message',
    Object.keys(message).filter(
      (k) => !['content', 'model', 'stop_reason'].includes(k)
    )
  );
  if (model === OWN_MODEL) line.ownModel = true;
  if (stop !== undefined && stop !== null)
    line.stop_reason = make.word('stop_reason', stop);
  if (content === undefined) return;
  const parts = Array.isArray(content) ? content.filter(isPlain) : [];
  if (Array.isArray(content)) {
    line.content = parts.slice(0, 20).map((c) =>
      // A part without a kind is a kind of its own, and no error.
      make.word('content', typeof c.type === 'string' ? c.type : '')
    );
    const tools = parts.filter(
      (c) => c.type === 'tool_use' && typeof c.name === 'string'
    );
    if (tools.length > 0)
      line.tools = tools
        .slice(0, 20)
        .map(({ name }) =>
          make.word('tools', name.startsWith('mcp__') ? 'mcp' : name)
        );
  } else {
    line.content = typeof content === 'string' ? 'text' : wrongKind(content);
  }
  // The only look at a text: whether it is one of the short ones that Claude Code writes.
  const only =
    typeof content === 'string'
      ? content
      : parts.length === 1 && parts[0].type === 'text'
        ? parts[0].text
        : undefined;
  if (typeof only === 'string' && /^\[[^\n]{1,58}\]$/.test(only))
    line.bracket = make.word('bracket', only);
}

// ----- Only the sessions of the empty folder ------------------------------------------

/**
 * The one rule: nothing about a PID gets out before a session file of that PID was read
 * whose folder is `play`. Until then it is held here, as a function that would make the
 * line, so that not even a stand-in is given to a session elsewhere.
 */
class Gate {
  #out;
  /** PID -> `{ ours: true | false | undefined, held: [], notKept }` */
  #known = new Map();

  constructor(out) {
    this.#out = out;
  }

  tell(pid, makeLine) {
    if (!this.#known.has(pid)) this.#known.set(pid, { held: [], notKept: 0 });
    const it = this.#known.get(pid);
    if (it.ours) this.#out(makeLine());
    else if (it.ours === undefined) {
      if (it.held.length < MAX_HELD) it.held.push(makeLine);
      else it.notKept++;
    }
  }

  decide(pid, ours) {
    const { held = [], notKept = 0 } = this.#known.get(pid) ?? {};
    this.#known.set(pid, { ours, held: [], notKept: 0 });
    if (!ours) return;
    for (const makeLine of held) this.#out(makeLine());
    if (notKept > 0) this.#out({ at: 0, notKept });
  }

  isOurs(pid) {
    return this.#known.get(pid)?.ours === true;
  }

  isElsewhere(pid) {
    return this.#known.get(pid)?.ours === false;
  }

  /** The PID is free again: whoever has it next has to be looked at first. */
  forget(pid) {
    this.#known.delete(pid);
  }

  get pids() {
    return [...this.#known.keys()];
  }
}

/**
 * Whether a folder is `play` or below it. Links are followed only when a part of the path
 * has the name of `play`: the folder of another session can be on a drive of the network,
 * and asking about it could take long.
 */
export function placeOf(play, { platform = process.platform, realpath } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const same = (s) => (platform === 'win32' ? s.toLowerCase() : s);
  const follow =
    realpath ??
    ((s) => {
      try {
        return fs.realpathSync.native(s);
      } catch {
        return s;
      }
    });
  const ours = [...new Set([p.resolve(play), p.resolve(follow(play))])].map(
    same
  );
  const name = same(p.basename(play));
  const compare = (folder) => {
    const it = same(folder);
    if (ours.includes(it)) return 'play';
    return ours.some((o) => it.startsWith(o + p.sep)) ? 'below' : undefined;
  };
  return (cwd) => {
    if (typeof cwd !== 'string' || !p.isAbsolute(cwd)) return undefined;
    const direct = compare(p.resolve(cwd));
    if (direct || !same(cwd).split(/[\\/]/).includes(name)) return direct;
    return compare(p.resolve(follow(cwd)));
  };
}

// ----- Reading ------------------------------------------------------------------------

const JSON_NAME = /^([1-9]\d{0,9})\.json$/;
const PID_NAME = /^([1-9]\d{0,9})(?=\.|$)/;

/** The name of a file in the registry without what is special in it: `P1.x.key.tmp.x`. */
function shapeOfName(name, stand) {
  const rest = name
    .slice(PID_NAME.exec(name)[1].length)
    .replace(/[A-Za-z0-9]+/g, (run) =>
      /^(?:json|key|tmp|lock)$/.test(run) ? run : 'x'
    )
    .replace(/[^A-Za-z.-]/g, '_')
    .split(/(?=[._-])/)
    .slice(0, 12)
    .join('');
  return stand + rest;
}

const isLocked = (code) => ['EBUSY', 'EPERM', 'EACCES'].includes(code);

/** One session file. `raw` is there only when it is an object. */
function readSession(registry, pid) {
  // Made from a number, so it can never be a `.key` file.
  const file = path.join(registry, `${Number(pid)}.json`);
  let text;
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    if (fs.fstatSync(fd).size > MAX_SESSION_FILE) return { seen: 'too-long' };
    text = fs.readFileSync(fd, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return { seen: 'missing' };
    if (isLocked(err.code)) return { seen: 'locked' };
    throw err;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  if (text === '') return { seen: 'empty' };
  const digest = createHash('sha256').update(text).digest('hex');
  try {
    const raw = JSON.parse(text);
    return isPlain(raw)
      ? { seen: 'object', digest, raw }
      : { seen: 'not-an-object', digest };
  } catch {
    return { seen: 'not-json', digest };
  }
}

/** The part of a file from `offset` on, at most `max` bytes, and its size. */
function readFrom(file, offset, max) {
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const bytes = Buffer.alloc(Math.max(0, Math.min(size - offset, max)));
    const got = bytes.length
      ? fs.readSync(fd, bytes, 0, bytes.length, offset)
      : 0;
    return { size, bytes: bytes.subarray(0, got) };
  } finally {
    fs.closeSync(fd);
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** Of an error only what cannot quote anything: its code, and the line of this script. */
export function describeError(err) {
  const code = /^[A-Z][A-Z0-9_]{1,40}$/.test(err?.code) ? err.code : 'UNKNOWN';
  const line = /record-claude-sessions[^\n]*?\.mjs[^\n:]*:(\d+):\d+/.exec(
    String(err?.stack ?? '')
      .split('\n')
      .filter((l) => /^\s+at /.test(l))
      .join('\n')
  )?.[1];
  return { code, ...(line && { line: Number(line) }) };
}

/**
 * Looks, and writes what it saw. It has no timer of its own: `look()` and `folder()` are
 * called from outside, so that a test decides what happens when.
 */
export class Recorder {
  #registry;
  #projects;
  #place;
  #now;
  #write;
  #alive;
  #startOf;
  #bornAt;
  #onLine;
  #make;
  #gate;
  #startedAt;
  /** PID -> what was last seen of its file. */
  #files = new Map();
  /** PID -> `{ since, start, asked, askedAt }`, only for sessions of ours that are alive. */
  #processes = new Map();
  /** Id of a session that is in `play` now -> its log. */
  #logs = new Map();
  /** Events of hooks whose session is not known to be ours. Nothing of them is told. */
  #heard = [];
  #logLines = 0;
  #lastSearch = -Infinity;
  /** PID, or nothing -> the faults that were told. */
  #faults = new Map();

  /**
   * `write(text)` appends to the recording, `onLine(line)` hears of each line that was
   * written, and `startOf(pid)` promises a FILETIME as text, or null. Without it no start
   * times are asked for.
   */
  constructor({
    config,
    play,
    write,
    onLine = () => {},
    now = Date.now,
    alive = isAlive,
    startOf,
    bornAt = (file) => fs.statSync(file).birthtimeMs,
    platform,
  }) {
    this.#registry = path.join(config, 'sessions');
    this.#projects = path.join(config, 'projects');
    this.#place = placeOf(play, { platform });
    this.#now = now;
    this.#write = write;
    this.#onLine = onLine;
    this.#alive = alive;
    this.#startOf = startOf;
    this.#bornAt = bornAt;
    this.#startedAt = now();
    this.#make = new Maker(
      this.#startedAt,
      (cwd) => this.#place(cwd) === 'play'
    );
    this.#gate = new Gate((line) => this.#out(line));
  }

  get #at() {
    return Math.max(0, this.#now() - this.#startedAt);
  }

  /** The only way into the file. */
  #out(line) {
    const [problem] = problemsOf(line);
    const written = problem
      ? {
          at: Math.min(this.#at, DAY_MS),
          refused: problem.replace(/[^A-Za-z_.]/g, '_').slice(0, 60),
        }
      : line;
    this.#write(`${JSON.stringify(written)}\n`);
    this.#onLine(written);
  }

  /** `about` is a PID when the fault is about one: then it is held as everything else. */
  #guarded(about, act) {
    try {
      act();
    } catch (err) {
      // A disk that is full is for the guide, and not one more line.
      if (err?.isWrite) throw err;
      const { code, line } = describeError(err);
      const makeLine = () => ({ at, fault: code, ...(line && { line }) });
      const at = this.#at;
      // Counted for each PID, so that one elsewhere takes nothing away from ours.
      if (!this.#faults.has(about)) this.#faults.set(about, new Set());
      const told = this.#faults.get(about);
      if (told.has(`${code} ${line}`) || told.size >= MAX_FAULTS) return;
      told.add(`${code} ${line}`);
      if (about === undefined) this.#out(makeLine());
      else this.#gate.tell(about, makeLine);
    }
  }

  begin(part, everyMs) {
    const names = { win32: 'windows', darwin: 'macos' };
    this.#out({
      recording: 'claude-code-sessions',
      format: 1,
      os: names[process.platform] ?? 'linux',
      everyMs,
      part,
      startTimes: this.#startOf !== undefined,
      madeUp: [],
    });
  }

  mark(mark, name, attempt, more = {}) {
    this.#out({ at: this.#at, mark, situation: name, try: attempt, ...more });
  }

  questions(namesOfThisComputer) {
    return this.#make.questions(namesOfThisComputer);
  }

  end() {
    this.#out(this.#make.lastLine());
  }

  /** The PIDs of the sessions of ours that run, the newest last. */
  get running() {
    return [...this.#processes.keys()];
  }

  /** The folder of Claude Code reports that something happened to a file. */
  folder(event, name) {
    const pid = Number(PID_NAME.exec(String(name ?? ''))?.[1]);
    // A name without a PID: nobody can say whose it is.
    if (!pid) return;
    const at = this.#at;
    this.#guarded(pid, () => {
      this.#gate.tell(pid, () => ({
        at,
        folder: event,
        name: shapeOfName(name, this.#make.process(pid)),
      }));
      if (JSON_NAME.test(name)) this.#look(pid, 'folder');
    });
  }

  /** What `tellHook` has handed over: three words, and the names of the fields. */
  hook({ event, session, kind, names }) {
    const heard = { at: this.#at, event, session, kind, names };
    // The file of its session first, as it is at this moment.
    this.look();
    this.#heard.push(heard);
    if (this.#heard.length > MAX_OTHER) this.#heard.shift();
    this.#tellHooks();
  }

  #tellHooks() {
    this.#heard = this.#heard.filter(({ at, event, session, kind, names }) => {
      if (!this.#logs.has(session)) return true;
      const isKnown = (name) => HOOK_FIELDS.includes(name);
      this.#make.drop(
        'hook',
        names.filter((name) => !isKnown(name))
      );
      this.#out({
        at,
        hook: this.#make.word('hook', event),
        session: this.#make.session(session),
        ...(kind !== null && { type: this.#make.word('notification', kind) }),
        payload: names.filter(isKnown).sort(),
      });
      return false;
    });
  }

  look() {
    let names = [];
    this.#guarded(undefined, () => {
      try {
        names = fs.readdirSync(this.#registry);
      } catch (err) {
        // Not there before the first session on a new computer.
        if (err.code !== 'ENOENT') throw err;
      }
    });
    const pids = new Set(this.#files.keys());
    for (const name of names) {
      const pid = Number(JSON_NAME.exec(name)?.[1]);
      if (pid) pids.add(pid);
    }
    for (const pid of pids) this.#guarded(pid, () => this.#look(pid, 'timer'));
    this.#lookAtLogs();
    this.#lookAtProcesses();
    this.#tellHooks();
  }

  #look(pid, by) {
    const { seen, digest, raw } = readSession(this.#registry, pid);
    const before = this.#files.get(pid);
    if (
      before
        ? before.seen === seen && before.digest === digest
        : seen === 'missing'
    )
      return;
    if (seen === 'missing') this.#files.delete(pid);
    else this.#files.set(pid, { seen, digest });

    const at = this.#at;
    if (raw && typeof raw.cwd === 'string') {
      const ours = this.#place(raw.cwd) !== undefined;
      // Its stay in `play` began with the program, unless it was seen elsewhere before.
      const started = raw.startedAt ?? timeOfFiletime(raw.procStart);
      const since =
        this.#gate.isElsewhere(pid) || !(started <= this.#now())
          ? this.#now()
          : Math.max(started - CLOCK_MS, this.#startedAt);
      // Before the line is written: who hears of it asks for the PID.
      if (!ours) this.#leave(pid);
      else if (!this.#processes.has(pid)) this.#processes.set(pid, { since });
      this.#gate.decide(pid, ours);
    }
    this.#gate.tell(pid, () => ({
      at,
      file: `${this.#make.process(pid)}.json`,
      by,
      seen: raw ? (before ? 'changed' : 'appeared') : seen,
      ...(raw && { fields: shapeOfSession(raw, this.#make) }),
    }));
    if (!this.#gate.isOurs(pid)) return;
    // Its program ends now, or has ended. What comes next under this number can be of
    // another one, so it is held until a whole file says where that is.
    if (seen === 'missing') this.#gate.forget(pid);
    if (typeof raw?.sessionId === 'string') this.#follow(pid, raw.sessionId);
    this.#lookAtProcess(pid);
  }

  // ----- Processes

  #lookAtProcesses() {
    for (const pid of this.#processes.keys())
      this.#guarded(pid, () => this.#lookAtProcess(pid));
    // What is held about a process that has ended must not wait for the next one with
    // its number.
    for (const pid of this.#gate.pids)
      if (!this.#gate.isOurs(pid) && !this.#alive(pid)) this.#gate.forget(pid);
  }

  #lookAtProcess(pid) {
    const known = this.#processes.get(pid);
    if (!known) return;
    if (!this.#alive(pid)) return this.#hasEnded(pid);
    if (!this.#startOf) {
      if (known.start === undefined) this.#tellProcess(pid, null);
      known.start = null;
      return;
    }
    if (known.asked || this.#now() - known.askedAt < PROCESS_MS) return;
    known.asked = true;
    known.askedAt = this.#now();
    this.#startOf(pid).then((start) => {
      known.asked = false;
      if (this.#processes.get(pid) !== known) return;
      this.#guarded(pid, () => {
        if (known.start === undefined || (known.start === null && start)) {
          known.start = start;
          this.#tellProcess(pid, start);
        } else if (start && start !== known.start) {
          // Another program has the number now, and what is in the file can be its own.
          this.#hasEnded(pid, true);
        }
      });
    });
  }

  #tellProcess(pid, start) {
    const at = this.#at;
    this.#gate.tell(pid, () => {
      const made = start === null ? null : this.#make.start(start);
      return {
        at,
        process: this.#make.process(pid),
        alive: true,
        start: isPlain(made) ? null : made,
      };
    });
  }

  /**
   * From here on the PID is nobody's. What ours left goes away when another Claude Code
   * starts, wherever that is, and its number can be somebody's at once. So there is one
   * last look, for a file and lines that went away with the program, and nothing later.
   */
  #hasEnded(pid, replaced = false) {
    this.#processes.delete(pid);
    if (!replaced) {
      if (readSession(this.#registry, pid).seen === 'missing')
        this.#look(pid, 'timer');
      this.#lastSearch = -Infinity;
      this.#lookAtLogs();
    }
    // Not through the gate: only a program of ours was in the list.
    this.#out({
      at: this.#at,
      process: this.#make.process(pid),
      alive: false,
      start: null,
    });
    this.#gate.forget(pid);
    this.#leave(pid);
  }

  /** It has ended, or it works in another folder: nothing more is read of it. */
  #leave(pid) {
    this.#processes.delete(pid);
    for (const [id, log] of this.#logs)
      if (log.pid === pid) this.#logs.delete(id);
  }

  // ----- Logs

  #follow(pid, id) {
    // It becomes a part of a path.
    if (this.#logs.has(id) || !/^[A-Za-z0-9-]{8,64}$/.test(id)) return;
    const { since } = this.#processes.get(pid);
    const name = this.#make.session(id);
    this.#logs.set(id, { pid, since, name, helpers: new Map() });
    this.#lastSearch = -Infinity;
  }

  #lookAtLogs() {
    this.#guarded(undefined, () => this.#searchLogs());
    for (const [id, log] of this.#logs) {
      if (!log.file) continue;
      this.#guarded(undefined, () => this.#readLog(log));
      this.#guarded(undefined, () => {
        const folder = path.join(path.dirname(log.file), id, 'subagents');
        for (const name of namesIn(folder)) {
          const helper = /^agent-(.+)\.jsonl$/.exec(name)?.[1];
          if (helper && !log.helpers.has(name))
            log.helpers.set(name, {
              since: log.since,
              file: path.join(folder, name),
              name: `${log.name}/${this.#make.helper(helper)}`,
            });
        }
      });
      for (const helper of log.helpers.values())
        this.#guarded(undefined, () => this.#readLog(helper));
    }
  }

  /** The folder of a log is named after a path, so only the id of a session of ours is
   * looked for, in all of them. */
  #searchLogs() {
    const wanted = [...this.#logs].filter(([, log]) => !log.file);
    if (wanted.length === 0) return;
    if (this.#now() - this.#lastSearch < PROCESS_MS) return;
    this.#lastSearch = this.#now();
    for (const folder of namesIn(this.#projects))
      for (const [id, log] of wanted) {
        const file = path.join(this.#projects, folder, `${id}.jsonl`);
        if (fs.existsSync(file)) log.file = file;
      }
  }

  /** Goes on at the end of a log, behind the line that may be half written. */
  #toEnd(log) {
    const { size } = readFrom(log.file, 0, 0);
    log.offset = Math.max(0, size - 1);
    log.skip = size > 0;
  }

  #readLog(log) {
    if (log.offset === undefined) {
      // One that is older than the stay of its session in `play` has what it did before.
      // Not every disk says when a file was made. Then its first line with a time does.
      const born = this.#bornAt(log.file) || timeOfLog(log.file);
      if (born >= log.since) log.offset = 0;
      else {
        this.#toEnd(log);
        if (log.skip) this.#out({ at: this.#at, log: log.name, fromEnd: true });
      }
    }
    const lines = [];
    for (;;) {
      let part;
      try {
        part = readFrom(log.file, log.offset, MAX_LOG_READ);
      } catch (err) {
        if (err.code === 'ENOENT' || isLocked(err.code)) break;
        throw err;
      }
      if (part.size < log.offset) {
        this.#toEnd(log);
        this.#out({ at: this.#at, log: log.name, shorter: true });
        continue;
      }
      const end = part.bytes.lastIndexOf(0x0a) + 1;
      if (end === 0) {
        // The rest of the line comes later, unless it is longer than one read.
        if (part.bytes.length < MAX_LOG_READ) break;
        if (!log.skip) lines.push({ tooLong: true });
        log.skip = true;
        log.offset += part.bytes.length;
        continue;
      }
      log.offset += end;
      const texts = part.bytes
        .subarray(0, end - 1)
        .toString('utf8')
        .split('\n');
      if (log.skip) texts.shift();
      log.skip = false;
      for (const text of texts)
        if (text.trim() !== '' && this.#logLines + lines.length < MAX_LOG_LINES)
          lines.push(shapeOfLogLine(text, this.#make));
    }
    if (lines.length === 0) return;
    this.#logLines += lines.length;
    this.#out({
      at: this.#at,
      log: log.name,
      lines,
      ...(this.#logLines >= MAX_LOG_LINES && { stopped: true }),
    });
  }
}

/** In milliseconds since 1970, or NaN, as a time that is nowhere. */
function timeOfFiletime(v) {
  return /^\d{18}$/.test(v) ? Number(BigInt(v) - FILETIME_1970) / 10_000 : NaN;
}
function timeOfLog(file) {
  const begin = readFrom(file, 0, MAX_SESSION_FILE).bytes.toString('latin1');
  return Date.parse(/"timestamp":"([^"\\]{20,30})"/.exec(begin)?.[1]);
}

function namesIn(folder) {
  try {
    return fs.readdirSync(folder);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return [];
    throw err;
  }
}

// ----- Start times of processes on Windows ----------------------------------------------

/** No double quotes: they would need escaping on the command line. */
const HELPER_SCRIPT = [
  'while ($null -ne ($line = [Console]::In.ReadLine())) {',
  "$start = '';",
  'try { $start = (Get-Process -Id ([int]$line) -ErrorAction Stop).StartTime.ToFileTimeUtc().ToString() } catch { };',
  "[Console]::Out.WriteLine($line + ' ' + $start);",
  '[Console]::Out.Flush() }',
].join(' ');

/**
 * One PowerShell that stays open, because a start takes seconds. `ask(pid)` promises the
 * FILETIME as text, or null when there is none.
 */
export function startTimeHelper(program = 'powershell.exe') {
  const waiting = new Map();
  let ended = false;
  const child = spawn(
    program,
    ['-NoProfile', '-NonInteractive', '-Command', HELPER_SCRIPT],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }
  );
  const answer = (pid, start) => {
    waiting.get(pid)?.(start);
    waiting.delete(pid);
  };
  const giveUp = () => {
    ended = true;
    for (const pid of [...waiting.keys()]) answer(pid, null);
  };
  child.on('error', giveUp);
  child.on('exit', giveUp);
  child.stdin.on('error', giveUp);
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    const m = /^(\d+) (\d*)\s*$/.exec(line);
    if (m) answer(Number(m[1]), m[2] || null);
  });
  return {
    ask(pid, timeoutMs = 10_000) {
      if (ended) return Promise.resolve(null);
      return new Promise((resolve) => {
        const timer = setTimeout(() => answer(pid, null), timeoutMs);
        waiting.set(pid, (start) => {
          clearTimeout(timer);
          resolve(start);
        });
        child.stdin.write(`${pid}\n`);
      });
    },
    stop() {
      giveUp();
      child.stdin.end();
      child.kill();
    },
  };
}

// ----- The situations ---------------------------------------------------------------------

const YES =
  'choose the first line, which is only "Yes". Not a longer one that begins with "Yes".';
const LONG = 'Write a story of 3000 words about a ship. Do not use any tool.';

/** A command that nobody has to allow before in these steps, and that leaves nothing but a folder. */
const ASKS = `--settings '{"permissions":{"ask":["Bash(mkdir:*)"]}}'`;

/**
 * `steps` are what the owner does after Enter, and `sees` is what has to appear. A step
 * in a list of its own is a text to copy. `session`: the session of the first situation
 * has to run. `live` are texts for the moment in which something appears. `hooks`: only in the part for hooks.
 * `anyMode`: the session need not be in the mode in which it asks.
 */
export const SITUATIONS = [
  {
    name: 'new-session',
    title: 'A new session',
    sees: ['new-file', 'idle'],
    steps: [
      'Open a second window with PowerShell. Leave this one open next to it.',
      'In the second window, type these two lines:',
      ['{cd}', '{claude}'],
      'It asks whether you trust the folder. Choose the line that begins with "Yes". It is NOT the line that is selected.',
      'When you see the empty input line of Claude Code: the step is done.',
    ],
  },
  {
    name: 'turn',
    title: 'A question, and the whole answer',
    session: true,
    sees: ['busy', 'idle'],
    steps: [
      'In Claude Code, send:',
      ['Say hello in one word.'],
      'Wait for the answer.',
    ],
  },
  {
    name: 'esc-in-answer',
    title: 'You stop an answer',
    session: true,
    sees: ['busy', 'idle'],
    steps: [
      'In Claude Code, send:',
      [LONG],
      'When you can read the first words of the story: press Esc, once.',
    ],
  },
  {
    name: 'esc-at-once',
    title: 'You stop before the answer begins',
    session: true,
    sees: ['idle'],
    steps: [
      'In Claude Code, send this, and press Esc at once, before a word of the answer comes:',
      [LONG],
      'If your text comes back into the input line: delete it.',
    ],
  },
  {
    name: 'permission-given',
    title: 'A permission that you give',
    session: true,
    sees: ['waiting', 'busy', 'idle'],
    steps: [
      'In Claude Code, send:',
      ['Create a file named a.txt with the word test in it.'],
      `It asks for your permission. Wait 5 seconds. Then ${YES}`,
      'Wait until it has finished.',
    ],
  },
  {
    name: 'permission-denied',
    title: 'A permission that you deny',
    session: true,
    sees: ['waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      ['Create a file named b.txt with the word test in it.'],
      'It asks for your permission. Wait 5 seconds. Then choose the last line, "No".',
      'Wait until you can type again.',
    ],
  },
  {
    name: 'esc-at-permission',
    title: 'You press Esc when it asks for a permission',
    session: true,
    sees: ['waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      ['Create a file named c.txt with the word test in it.'],
      'It asks for your permission. Wait 5 seconds. Then press Esc, once.',
    ],
  },
  {
    name: 'question',
    title: 'Claude Code asks you a question',
    session: true,
    sees: ['waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      [
        'Ask me with your question tool whether I like red or blue. Then say which one I chose.',
      ],
      'It shows a question with answers to choose. Wait 5 seconds. Then choose one.',
      'Wait until it has finished.',
    ],
  },
  {
    name: 'two-requests',
    title: 'Two permissions at once',
    session: true,
    sees: ['waiting', 'waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      [
        'Run these two commands as two separate calls in one message, both at once: mkdir one, and mkdir two.',
      ],
      `It asks for the first one. Wait 5 seconds. Then ${YES}`,
      'It asks for the second one. Do the same.',
      'Wait until it has finished.',
    ],
  },
  {
    name: 'background-command',
    title: 'A command that runs in the background',
    session: true,
    sees: ['shell', 'idle'],
    steps: [
      'In Claude Code, send:',
      [
        'Run the command "sleep 30" in the background. Do not wait for it. Say only: started.',
      ],
      `If it asks for your permission: ${YES}`,
      'It says "started". Send nothing else, and wait one minute, until the command has ended too.',
    ],
  },
  {
    name: 'helper',
    title: 'A helper (a subagent) that works',
    session: true,
    sees: ['busy', 'idle'],
    steps: [
      'In Claude Code, send:',
      [
        'Start one subagent with this task: write a poem of 20 lines about rain, without any tool. When the subagent has finished, say: the helper is done.',
      ],
      'Wait for "the helper is done". Before that it can look finished, and it is not.',
    ],
  },
  {
    name: 'helper-permission',
    title: 'A helper that asks for a permission',
    session: true,
    sees: ['waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      [
        'Start one subagent with this task: create a file named d.txt with the word test in it. When the subagent has finished, say: the helper is done.',
      ],
      `It asks for your permission. Wait 5 seconds. Then ${YES}`,
      'Wait for "the helper is done".',
    ],
  },
  {
    name: 'helper-in-background',
    hooks: true,
    title: 'A helper asks, and the answer of the chat has ended',
    session: true,
    sees: ['waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      [
        'Start one subagent in the background with this task: create a file named g.txt with the word test in it. Do not wait for it. Say only: started.',
      ],
      `It says "started", and the subagent asks for your permission. Wait 10 seconds. Then ${YES}`,
      'Wait until it has finished.',
    ],
  },
  {
    name: 'menu',
    title: 'A menu that you open and close',
    session: true,
    sees: ['waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      ['/config'],
      'A menu opens. Wait 5 seconds. Change nothing.',
      'Press Esc until the menu is closed.',
    ],
  },
  {
    name: 'menu-in-turn',
    title: 'A menu that you open while it works',
    session: true,
    sees: ['busy', 'waiting', 'idle'],
    steps: [
      'In Claude Code, send:',
      ['Write a story of 300 words about a train. Do not use any tool.'],
      'While it writes, send this too:',
      ['/config'],
      'A menu opens. Leave it open, and look at THIS window: it says when to close the menu.',
      'If nothing comes here for 2 minutes: press Esc there until the menu is closed.',
    ],
    live: {
      waiting:
        'The answer has ended. Wait 5 seconds. Then press Esc there until the menu is closed.',
    },
  },
  {
    name: 'new-chat',
    title: 'A new chat in the same window',
    session: true,
    sees: ['new-session'],
    steps: ['In Claude Code, send:', ['/clear'], 'Wait 5 seconds.'],
  },
  {
    name: 'normal-end',
    title: 'You end Claude Code',
    session: true,
    sees: ['file-gone', 'process-gone'],
    steps: [
      'In Claude Code, send:',
      ['/exit'],
      'Leave the window open. You need it in the next step.',
    ],
  },
  {
    name: 'failed-turn',
    title: 'An answer that fails',
    sees: ['new-file', 'failed', 'process-gone'],
    steps: [
      'In the second window, type these two lines. The model in them does not exist, and that is the point:',
      ['{cd}', '{claude} --model no-such-model'],
      'In Claude Code, send:',
      ['Say hello in one word.'],
      'Wait until it shows an error. Then send:',
      ['/exit'],
    ],
  },
  {
    name: 'window-closed',
    title: 'You close the window while it works',
    sees: ['new-file', 'busy', 'process-gone'],
    steps: [
      'In the second window, type these two lines:',
      ['{cd}', '{claude}'],
      'In Claude Code, send:',
      [LONG],
      'While it writes: close the second window with the X in its corner. If it asks, say yes.',
    ],
  },
  {
    name: 'forced-end',
    title: 'You end it by force while it works',
    sees: ['new-file', 'busy', 'process-gone'],
    steps: [
      'Open a new window with PowerShell, and a third one next to it. In the first of them, type:',
      ['{cd}', '{claude}'],
      'In Claude Code, send:',
      [LONG],
      'Look at THIS window: a line comes that begins with {kill}. While it still writes, type that line in the third window.',
      'Wait 10 seconds. Start no other Claude Code before you press Enter here.',
    ],
    live: { busy: 'The line for the third window:\n\n         {kill} {pid}\n' },
  },
  {
    name: 'desktop-app',
    app: true,
    title: 'The desktop app',
    sees: ['new-file', 'waiting', 'process-gone'],
    steps: [
      'Open the Claude desktop app, and there the part for code. Choose this folder:',
      ['{play}'],
      'If it lets you choose how it asks: choose that it asks before every change.',
      'Start a session there, and send:',
      ['Create a file named e.txt with the word test in it.'],
      'It asks for your permission. Wait 5 seconds. Then allow it once.',
      'When it has finished: quit the app. If its icon is still next to the clock: right click on it, and quit there.',
    ],
  },
  {
    name: 'vscode',
    app: true,
    title: 'VS Code',
    sees: ['new-file', 'waiting', 'process-gone'],
    steps: [
      'In VS Code, open this folder (File, Open Folder), and trust it when it asks:',
      ['{play}'],
      'Open Claude Code in VS Code. If it shows how it asks: choose that it asks before every edit.',
      'Send:',
      ['Create a file named f.txt with the word test in it.'],
      'It asks for your permission. Wait 10 seconds. Then allow it once.',
      'When it has finished: close VS Code.',
    ],
  },
  {
    name: 'no-person',
    hooks: true,
    title: 'Nobody can be asked',
    sees: ['new-file', 'busy', 'process-gone'],
    steps: [
      'In the second window, type these two lines:',
      [
        '{cd}',
        '{claude} -p "Create a file named h.txt with the word test in it. Then write a story of 300 words about a train."',
      ],
      'Wait until it has ended by itself.',
    ],
  },
  {
    name: 'auto-mode',
    hooks: true,
    anyMode: true,
    title: 'Auto mode, with a command that it asks about all the same',
    sees: ['new-file', 'waiting', 'idle', 'process-gone'],
    steps: [
      'In the second window, type these two lines:',
      ['{cd}', `{program} --permission-mode auto ${ASKS}`],
      'In Claude Code, send:',
      ['Run these two commands, one after the other: ls, and mkdir three.'],
      'It runs the first one without a question, and asks for the second. Wait 10 seconds. Then allow it once.',
      'When it has finished, send:',
      ['/exit'],
    ],
  },
  {
    name: 'auto-mode-dialog',
    hooks: true,
    anyMode: true,
    title: 'Auto mode cannot check, and asks what to do',
    sees: ['new-file', 'waiting', 'waiting', 'idle', 'process-gone'],
    steps: [
      'This is only for a service that does not pass the check on. With any other one, skip this step.',
      'In the second window, type these two lines:',
      ['{cd}', '{program} --permission-mode auto'],
      'In Claude Code, send:',
      ['Run this command: curl -s http://127.0.0.1:9/nothing'],
      'It says that auto mode cannot check actions. Wait 10 seconds. Then press Enter, to stay in auto mode.',
      'It asks for your permission. Wait 10 seconds. Then allow it once.',
      'When it has finished, send:',
      ['/exit'],
    ],
  },
];

/** What is played for the hooks. */
const HOOKS = [
  'new-session',
  'permission-given',
  'permission-denied',
  'question',
  'esc-in-answer',
  'two-requests',
  'helper-permission',
  'helper-in-background',
  'menu',
  'normal-end',
  'failed-turn',
  'no-person',
  'auto-mode',
  'auto-mode-dialog',
];

const SHORT = [
  'new-session',
  'turn',
  'permission-given',
  'two-requests',
  'helper',
  'helper-permission',
  'normal-end',
  'window-closed',
  'forced-end',
];

/** What to say when something did not appear. */
const NOT_SEEN = {
  'new-file':
    'No session in the folder. Was Claude Code started after the line that begins with "cd"? Did you answer "Yes" to the question about trust?',
  'new-session': 'No new chat. Did you send /clear?',
  busy: 'It never worked on an answer. Did you send the text?',
  waiting:
    'It never waited for you. Did it ask? If it did not, somebody allowed it before, such as with "don\'t ask again".',
  idle: 'It is not ready for you yet. Does it still work? Does it wait for an answer? Is a menu open?',
  shell: 'No command in the background.',
  failed:
    'No answer failed. Was the line with "no-such-model" the one that started it?',
  'file-gone': 'Its session file is still there.',
  'process-gone': 'It still runs. Is it really closed?',
};
const NAMES = {
  'new-file': 'a new session',
  'new-session': 'a new chat',
  busy: 'working',
  waiting: 'waiting for you',
  idle: 'ready for you',
  failed: 'an answer that failed',
  shell: 'a command in the background',
  'file-gone': 'the session file is gone',
  'process-gone': 'the program has ended',
};

// ----- The guide -----------------------------------------------------------------------------

/** What happened since a situation began. It knows only the lines that were written. */
class Watcher {
  #sessions = new Map();
  saw = [];
  mode = undefined;

  hear(line) {
    const add = (what) => {
      if (this.saw.length < 60) this.saw.push(what);
      return what;
    };
    if (line.process) {
      if (line.alive) return undefined;
      this.#sessions.delete(`${line.process}.json`);
      return add('process-gone');
    }
    if (line.log) {
      const lines = line.lines ?? [];
      const modes = lines
        .map((l) => l.permissionMode)
        .filter((m) => typeof m === 'string');
      this.mode = modes.at(-1) ?? this.mode;
      if (lines.some((l) => l.isApiErrorMessage === true)) return add('failed');
    }
    if (!line.file) return undefined;
    if (line.seen === 'missing') {
      this.#sessions.delete(line.file);
      return add('file-gone');
    }
    const { status, statusUpdatedAt, sessionId } = line.fields ?? {};
    if (!line.fields) return undefined;
    const before = this.#sessions.get(line.file);
    this.#sessions.set(line.file, { status, statusUpdatedAt, sessionId });
    if (!before) add('new-file');
    else if (before.sessionId !== sessionId) add('new-session');
    // Two waits one after the other are two, also when what was between them was too short.
    const same =
      before?.status === status &&
      (status !== 'waiting' || before.statusUpdatedAt === statusUpdatedAt);
    return !same && WORDS.status.includes(status) ? add(status) : undefined;
  }

  missed(sees) {
    const left = [...this.saw];
    const works = [...this.#sessions.values()].some((s) => s.status !== 'idle');
    return sees.filter((what) => {
      // Enter can come while an answer still runs, after one that has ended.
      if (what === 'idle' && works) return true;
      const i = left.indexOf(what);
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
  }
}

const STOP = Symbol('stop');

/** The keys of the guide. `ask` gives the line that was typed, or STOP. */
class Keyboard {
  #say;
  #answer;
  #ended = false;
  #lines;

  constructor(input, output, say, onSecondStop) {
    this.#say = say;
    this.#lines = readline.createInterface({ input, output });
    // A line that nobody asked for is a key that was pressed twice.
    this.#lines.on('line', (line) => this.#give(line.trim().toLowerCase()));
    this.#lines.on('SIGINT', () => {
      if (!this.#answer) onSecondStop();
      else this.#give(STOP);
    });
    this.#lines.on('close', () => {
      this.#ended = true;
      this.#give(STOP);
    });
  }

  #give(line) {
    const answer = this.#answer;
    this.#answer = undefined;
    answer?.(line);
  }

  #next() {
    if (this.#ended) return Promise.resolve(STOP);
    return new Promise((resolve) => (this.#answer = resolve));
  }

  /** One of `keys`. `''` is Enter alone. */
  async ask(question, keys) {
    for (;;) {
      this.#say(question);
      const line = await this.#next();
      if (keys.includes(line)) return line;
      if (line === STOP || line === 'q') {
        if (this.#ended) return STOP;
        this.#say(
          'Stop here? What was recorded stays.\n[y] stop   [Enter] no, go on'
        );
        const sure = await this.#next();
        if (sure === 'y' || sure === STOP) return STOP;
      } else this.#say('I do not know that key.');
    }
  }

  close() {
    this.#lines.close();
  }
}

class Guide {
  #recorder;
  #keys;
  #say;
  #fill;
  #watcher = new Watcher();
  #live = {};
  #warned = false;
  #anyMode = false;
  #wait;
  /** Name -> 'recorded' | 'skipped', and what was not seen. */
  results = new Map();

  constructor({ keys, say, fill, wait }) {
    this.#keys = keys;
    this.#say = say;
    this.#fill = fill;
    this.#wait = wait;
  }

  set recorder(recorder) {
    this.#recorder = recorder;
  }

  /** Hears of every line that was written, and of nothing else. */
  hear(line) {
    const what = this.#watcher.hear(line);
    const text = this.#live[what];
    if (text) {
      delete this.#live[what];
      this.#say(`\n>> ${this.#fill(text, this.#recorder.running.at(-1))}`);
    }
    if (line.fromEnd)
      this.#say(
        '\n>> The beginning of this chat is not in the recording. Go on with this step, and please say so when you hand the file over.'
      );
    const { mode } = this.#watcher;
    if (mode && mode !== 'default' && !this.#warned && !this.#anyMode) {
      this.#warned = true;
      this.#say(
        '\n>> This session may not ask you before it does something. Choose the mode in which it asks: in a window with PowerShell, press Shift+Tab in Claude Code until it shows the manual mode, or no mode, under the input line. Then play this step again: type r here.'
      );
    } else if (mode === 'default') this.#warned = false;
  }

  /** Plays all, and says false when the owner stopped. */
  async play(situations) {
    for (const [i, s] of situations.entries()) {
      const again = () =>
        this.#show(s, `Step ${i + 1} of ${situations.length}`);
      if ((await this.#playOne(s, again)) === STOP) return false;
    }
    return true;
  }

  #show(s, count) {
    const lines = ['', '-'.repeat(72), `${count}: ${s.title}`, ''];
    if (s.session && this.#recorder.running.length === 0)
      lines.push(
        'No Claude Code runs in the folder any more. Start one before this step:',
        '',
        `         ${this.#fill('{cd}')}`,
        `         ${this.#fill('{claude}')}`,
        ''
      );
    lines.push('  1. Press Enter here. Then:');
    let n = 1;
    for (const step of s.steps) {
      if (Array.isArray(step)) {
        lines.push('');
        for (const text of step) lines.push(`         ${this.#fill(text)}`);
        lines.push('');
      } else lines.push(`  ${++n}. ${this.#fill(step)}`);
    }
    lines.push(`  ${n + 1}. Come back to this window, and press Enter.`, '');
    this.#say(lines.join('\n'));
  }

  async #playOne(s, show) {
    for (let attempt = 1; ; attempt++) {
      show();
      const first = await this.#keys.ask(
        '[Enter] start this step   [s] skip it   [q] stop',
        ['', 's']
      );
      if (first !== '') {
        this.#recorder.mark('skipped', s.name, attempt);
        this.results.set(s.name, { skipped: true });
        return first;
      }
      this.#watcher.saw = [];
      this.#anyMode = s.anyMode === true;
      this.#live = { ...s.live };
      this.#recorder.mark('begin', s.name, attempt);
      this.#say('Recording. Now do the steps.');
      const end = await this.#finish(s, attempt);
      this.#live = {};
      if (end !== 'r') return end;
      this.#recorder.mark('redo', s.name, attempt);
    }
  }

  /** From the start of a situation to its end: 'r' to play it again, or STOP. */
  async #finish(s, attempt) {
    let key = await this.#keys.ask(
      '[Enter] I have done all of it   [r] again from the start   [s] skip it   [q] stop',
      ['', 'r', 's']
    );
    for (;;) {
      if (key === 'r') return key;
      if (key === 's' || key === STOP) {
        this.#recorder.mark('skipped', s.name, attempt);
        this.results.set(s.name, { skipped: true });
        return key;
      }
      const missed = await this.#settle(key === 'k' ? [] : s.sees);
      if (missed.length === 0) {
        const { saw } = this.#watcher;
        const left = this.#watcher.missed(s.sees);
        this.#recorder.mark('end', s.name, attempt, { saw, missed: left });
        this.results.set(s.name, { missed: left });
        const names = [...new Set(saw)].map((what) => NAMES[what]);
        this.#say(`Recorded. I saw: ${names.join(', ') || 'nothing'}.`);
        return 'done';
      }
      this.#say(
        [
          '',
          'Something is missing:',
          ...[...new Set(missed)].map((what) =>
            what === 'waiting' && this.#watcher.saw.includes('waiting')
              ? '  - It waited for you once, and not twice.'
              : `  - ${NOT_SEEN[what]}`
          ),
          '',
          'If you were not finished yet: do the rest, and press Enter then.',
          'If something went wrong: type r.',
          'If you did it all, played it twice, and this comes again: type k. Then this computer is different, and that is what we wanted to know.',
        ].join('\n')
      );
      key = await this.#keys.ask(
        '[Enter] now I have done all of it   [r] again from the start   [k] keep it as it is   [q] stop',
        ['', 'r', 'k']
      );
    }
  }

  /** The files can come a moment after what is on the screen. */
  async #settle(sees) {
    const missed = () => this.#watcher.missed(sees);
    if (missed().length > 0)
      this.#say(
        missed().includes('new-file')
          ? 'Looking for the new session. This can take a minute ...'
          : 'Looking ...'
      );
    for (let waited = 0; missed().length > 0; waited += 0.2) {
      const limit = missed().includes('new-file')
        ? this.#wait.file
        : this.#wait.other;
      if (waited >= limit) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return missed();
  }
}

// ----- The run ----------------------------------------------------------------------------------

const USAGE = [
  'Usage: node record-claude-sessions.mjs [--part=terminal|apps|short|hooks]',
  '       node record-claude-sessions.mjs --only=<name>[,<name> ...]',
  `Names: ${SITUATIONS.map((s) => s.name).join(', ')}`,
].join('\n');

/** `{ part, situations }`, or `{ wrong }` with what to say. */
export function chosen(argv) {
  const terminal = SITUATIONS.filter((s) => !s.app && !s.hooks);
  const parts = {
    terminal,
    apps: SITUATIONS.filter((s) => s.app),
    short: terminal.filter((s) => SHORT.includes(s.name)),
    hooks: SITUATIONS.filter((s) => HOOKS.includes(s.name)),
  };
  if (argv.length === 0) return { part: 'terminal', situations: terminal };
  const [, option, value] = /^--(part|only)=(.+)$/.exec(argv[0]) ?? [];
  if (argv.length > 1 || !option) return { wrong: USAGE };
  if (option === 'part')
    return Object.hasOwn(parts, value)
      ? { part: value, situations: parts[value] }
      : { wrong: USAGE };
  const names = value.split(',');
  const situations = SITUATIONS.filter((s) => names.includes(s.name));
  return situations.length === new Set(names).size
    ? { part: 'only', situations }
    : { wrong: USAGE };
}

/** A folder that nobody used before, and the file next to it. */
function makePlace(home) {
  const base = path.join(home, 'm-control-recording');
  fs.mkdirSync(base, { recursive: true });
  for (let n = 1; ; n++) {
    const play = path.join(base, `play-${n}`);
    const file = path.join(base, `claude-code-sessions-${n}.jsonl`);
    try {
      // Fails for everything that has the name already, also a link.
      const fd = fs.openSync(file, 'wx');
      try {
        fs.mkdirSync(play);
        return { play, file, fd };
      } catch (err) {
        fs.closeSync(fd);
        fs.unlinkSync(file);
        throw err;
      }
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
}

// ----- Hooks ------------------------------------------------------------------------------------

/**
 * What Claude Code runs for an event in a recording of hooks: this script again. It picks three words, each only
 * when it has the shape of one, and the names of the fields, and hands them to the recorder. Nothing of the payload
 * is written to a file, and whatever goes wrong, Claude Code hears nothing of it.
 */
async function tellHook(address) {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  const payload = JSON.parse(text);
  const wordIn = (v) =>
    typeof v === 'string' && /^[\w-]{1,128}$/.test(v) ? v : null;
  const said = {
    event: wordIn(payload.hook_event_name),
    session: wordIn(payload.session_id),
    kind: wordIn(payload.notification_type),
    names: Object.keys(payload)
      .filter((name) => NAME.test(name))
      .slice(0, 60),
  };
  const socket = net.connect(address);
  await once(socket, 'connect');
  socket.end(JSON.stringify(said));
  await once(socket, 'close');
}

/** A config folder for Claude Code with one hook, and who listens to it. */
function makeHooks(config, onHook) {
  fs.mkdirSync(config);
  const address =
    process.platform === 'win32'
      ? `\\\\.\\pipe\\m-control-recording-${process.pid}`
      : path.join(config, 'hooks.sock');
  const server = net.createServer((socket) => {
    let text = '';
    socket.on('data', (chunk) => (text += chunk));
    socket.on('error', () => undefined);
    socket.on('end', () => {
      const said = JSON.parse(text);
      if (said.event !== null && said.session !== null) onHook(said);
    });
  });
  server.listen(address);
  const handler = {
    type: 'command',
    command: process.execPath,
    args: [fileURLToPath(import.meta.url), '--hook-to', address],
    timeout: 5,
  };
  const hooks = Object.fromEntries(
    WORDS.hook.map((event) => [event, [{ hooks: [handler] }]])
  );
  fs.writeFileSync(
    path.join(config, 'settings.json'),
    JSON.stringify({ hooks }, null, 2)
  );
  return server;
}

async function main() {
  const home = os.homedir();
  const windows = process.platform === 'win32';
  /** Nothing is printed but through this. */
  const say = (text) =>
    console.log(home.length > 3 ? text.split(home).join('~') : text);
  const stopWith = (code, text) => {
    say(text);
    process.exit(code);
  };

  const { part, situations, wrong } = chosen(process.argv.slice(2));
  if (wrong) stopWith(2, wrong);
  if (Number(process.versions.node.split('.')[0]) < 20)
    stopWith(2, 'This needs Node 20 or newer: https://nodejs.org');

  const isOfHooks = part === 'hooks' || situations.some((s) => s.hooks);
  let place;
  try {
    place = makePlace(home);
  } catch (err) {
    stopWith(
      1,
      `I cannot make the folder m-control-recording in your home folder (${describeError(err).code}). Is there a file with that name, or is the disk full?`
    );
  }
  const { play, file, fd } = place;
  const config = isOfHooks
    ? play.replace(/play-(\d+)$/, 'config-$1')
    : process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  const shown = (p) =>
    p.startsWith(home + path.sep) ? `~${p.slice(home.length)}` : p;
  const write = (text) => {
    try {
      fs.writeSync(fd, text);
    } catch (err) {
      err.isWrite = true;
      throw err;
    }
  };
  // Not `~` on Windows: for PowerShell that can be another folder, such as one on the
  // drive of a company.
  const userFolder = windows ? '$env:USERPROFILE' : '~';
  const ownConfig = `${userFolder}${config.slice(home.length)}`;
  /** Claude Code alone. In a recording of hooks it has to read the settings of its own folder. */
  const program = !isOfHooks
    ? 'claude'
    : windows
      ? `$env:CLAUDE_CONFIG_DIR = "${ownConfig}"; claude`
      : `CLAUDE_CONFIG_DIR=${ownConfig} claude`;
  const fill = (text, pid) =>
    text
      .replace('{program}', program)
      .replace('{cd}', `cd ${userFolder}${play.slice(home.length)}`)
      .replace(
        '{claude}',
        `${program} --permission-mode default${isOfHooks ? '' : ' --setting-sources project'}`
      )
      .replace('{kill}', windows ? 'taskkill /F /PID' : 'kill -9')
      .replace('{pid}', String(pid ?? ''))
      .replace(
        '{play}',
        `${path.join('m-control-recording', path.basename(play))}     (it is in your user folder)`
      );

  say('Getting ready. This takes some seconds ...');
  let helper;
  if (windows) {
    helper = startTimeHelper();
    if ((await helper.ask(process.pid, 60_000)) === null) {
      helper.stop();
      helper = undefined;
      say(
        'Windows PowerShell does not tell me when a program was started. I go on without that. Please say so when you hand the file over.'
      );
    }
  }

  let recorder;
  let over = false;
  let timer;
  let watch;
  let hooks;
  /** Ends the recording. Only the first call does something. */
  const finish = () => {
    if (over) return;
    over = true;
    clearInterval(timer);
    watch?.close();
    hooks?.close();
    helper?.stop();
    recorder.end();
    fs.fsyncSync(fd);
    fs.closeSync(fd);
  };
  /** The end that comes from outside, or from a fault in this script. */
  const cutOff = (text) => {
    let kept = true;
    try {
      finish();
    } catch {
      kept = false;
    }
    say(
      `\n${text}\n${
        kept
          ? `What was recorded until now is safe: ${shown(file)}`
          : `What was recorded until now is in ${shown(file)}, but its last line is missing.`
      }`
    );
    process.exit(1);
  };
  const crashed = (err) => {
    const { code, line } = describeError(err);
    cutOff(
      err?.isWrite
        ? `I cannot write the recording any more (${code}). Is the disk full?`
        : `Something in this script went wrong (${code}${line ? `, line ${line}` : ''}). Please tell that to the session of the orchestrator.`
    );
  };
  process.on('uncaughtException', crashed);
  process.on('unhandledRejection', crashed);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(signal, () => cutOff('Stopped.'));

  const keys = new Keyboard(process.stdin, process.stdout, say, () =>
    cutOff('Stopped.')
  );
  const guide = new Guide({
    keys,
    say,
    fill,
    wait: { file: 60, other: 5 },
  });
  recorder = new Recorder({
    config,
    play,
    write,
    onLine: (line) => guide.hear(line),
    startOf: helper && ((pid) => helper.ask(pid)),
  });
  guide.recorder = recorder;
  if (isOfHooks) hooks = makeHooks(config, (said) => recorder.hook(said));
  recorder.begin(part, LOOK_MS);

  const registry = path.join(config, 'sessions');
  timer = setInterval(() => {
    recorder.look();
    if (watch || !fs.existsSync(registry)) return;
    try {
      watch = fs.watch(registry, (event, name) => recorder.folder(event, name));
      watch.on('error', () => {
        watch.close();
        watch = undefined;
      });
    } catch {
      // The timer looks without it, and the next one tries again.
      watch = undefined;
    }
  }, LOOK_MS);

  say(
    [
      '',
      'This records what Claude Code writes about its sessions, while you play small',
      `steps in an empty folder (steps: ${situations.length}). No text that you or Claude write, no name and`,
      'no folder gets into the recording, and nothing about other sessions.',
      '',
      '  - Read a step to its end before you start it. Then do it line by line.',
      '  - The texts further to the right are for you to copy or to type.',
      '  - To copy here: select with the mouse, then press the right button.',
      '    Not Ctrl+C: that stops the recording when nothing is selected.',
      '  - A mistake costs nothing. You can play a step again.',
    ].join('\n')
  );
  const all = await guide.play(situations);

  // Nothing that happens from here on belongs to a situation.
  clearInterval(timer);
  watch?.close();
  const computer = [path.basename(home), os.hostname(), userName()];
  const { ask, notAsked } = recorder.questions(computer);
  if (ask.length > 0) {
    say(
      [
        '',
        '-'.repeat(72),
        `Last thing: ${ask.length} ${ask.length === 1 ? 'word' : 'words'} that I do not know. Each is from the files of Claude Code.`,
        'Type y when it looks like a word of a program.',
        'Type n when you see a name of a person, a company, a project, a folder or a computer in it, or when you are not sure.',
        '',
      ].join('\n')
    );
    for (const q of ask) {
      const key = await keys.ask(
        `${q.text}     (${q.about})\nKeep it? [y] [n]`,
        ['y', 'n']
      );
      if (key === STOP) break;
      if (key === 'y') q.keep();
    }
  }
  finish();
  keys.close();

  const problems = problemsOfRecording(
    fs.readFileSync(file, 'utf8'),
    path.basename(file)
  );
  say(
    summary({
      guide,
      situations,
      all,
      part,
      notAsked,
      problems,
      file: shown(file),
    })
  );
  say(howToCleanUp(windows, config === path.join(home, '.claude')));
}

function userName() {
  try {
    return os.userInfo().username;
  } catch {
    return '';
  }
}

function summary({ guide, situations, all, part, notAsked, problems, file }) {
  const lines = ['', '-'.repeat(72), all ? 'Done. Thank you.' : 'Stopped.', ''];
  const open = [];
  for (const s of situations) {
    const it = guide.results.get(s.name);
    const how = !it
      ? 'not played'
      : it.skipped
        ? 'skipped'
        : it.missed.length > 0
          ? `recorded, without: ${[...new Set(it.missed)].map((w) => NAMES[w]).join(', ')}`
          : 'recorded';
    if (!it || it.skipped) open.push(s.name);
    lines.push(`  ${s.title}: ${how}`);
  }
  if (notAsked > 0)
    lines.push(
      '',
      `${notAsked} unknown ${notAsked === 1 ? 'text was' : 'texts were'} left out without a question, because ${notAsked === 1 ? 'it does' : 'they do'} not look like a word of a program.`
    );
  lines.push(
    '',
    problems.length === 0
      ? 'I checked the file: nothing is in it that should not be there.'
      : `The check of the file found something, first in line ${problems[0].line}: ${problems[0].what}. Say so when you hand it over.`,
    '',
    'The file to attach in the session of the orchestrator (~ is your user folder):',
    '',
    `         ${file}`,
    ''
  );
  if (open.length > 0)
    lines.push(
      'To play what is missing, also on another day: start this script as before, and',
      'add this to the end of the line. It writes a second file:',
      '',
      `         --only=${open.join(',')}`,
      ''
    );
  if (part === 'terminal')
    lines.push(
      'After a break, or on another day, the second part, for the desktop app and VS',
      'Code: start this script as before, and add this to the end of the line:',
      '',
      '         --part=apps',
      ''
    );
  return lines.join('\n');
}

function howToCleanUp(windows, usual) {
  const [folder, logs] = windows
    ? [
        'Remove-Item -Recurse $env:USERPROFILE\\m-control-recording',
        'Remove-Item -Recurse $env:USERPROFILE\\.claude\\projects\\*-m-control-recording-play-*',
      ]
    : [
        'rm -r ~/m-control-recording',
        'rm -r ~/.claude/projects/*-m-control-recording-play-*',
      ];
  return [
    'When somebody has told you that the file is good, you can remove what is left:',
    '',
    `         ${folder}`,
    ...(usual ? [`         ${logs}`] : []),
    '',
  ].join('\n');
}

/** Node 24 knows it. An older one compares the two paths. */
function isStarted() {
  if (typeof import.meta.main === 'boolean') return import.meta.main;
  if (!process.argv[1]) return false;
  const same = (p) => {
    const real = fs.realpathSync.native(p);
    return process.platform === 'win32' ? real.toLowerCase() : real;
  };
  return same(process.argv[1]) === same(fileURLToPath(import.meta.url));
}

if (isStarted()) {
  const [first, address] = process.argv.slice(2);
  if (first === '--hook-to') await tellHook(address).catch(() => undefined);
  else await main();
}
