// What does the desktop app of Grok Build (formerly Cursor) keep on this computer about the
// agents of its Agents window? For B-205. The owner runs it once, by hand, with the app open:
//
//   node scripts/probe-grok-build.mjs        (Node 22.13 or newer, this one file, no network)
//
// Every 2 s it opens the database of the app read-only, reads the newest agents by their key,
// closes it, and writes down what changed and when. Meanwhile you do six small things in the app.
// It starts no other program, and it changes nothing but its own report in ~/.m-control/baseline/.
// A database is opened only while the app has it open: then a file ending with -wal lies next to it.
// As every reader does, it then uses the small -shm file of the app, for some milliseconds.
//
// A WORD THAT IS NOT WRITTEN IN THIS FILE NEVER GETS INTO THE REPORT. The last filter (`write`)
// sees to that, so this file is the whole list: FIELDS, VALUES and NAMES below are what the app may
// say. Any other field is <field#1>, any other single word <word#1>, an id <id#1>, any other text
// only a length. The same thing keeps its number.
//
// The rows of those agents hold your conversation: they are in memory for a moment and not shown.
// A file, a key or a field whose name speaks of a credential is not opened and not shown.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

// ----- What you do in the app -------------------------------------------------

const COMMAND =
  '"Run this command in the terminal and nothing else: ping 127.0.0.1"';
const STORY = '"Write a story of 1500 words. Use no tool."';
const START = `
Before you begin:
  - Run this when no other agent is working. Keep Grok Build open, with its Agents window.
  - Make an empty new folder, for example "probe" in your temp folder. Never use a real project.
  - If the app already asks before it runs a command, change nothing. If it does not: in Settings >
    Agents > Approvals & Execution, remember the mode and choose "Allowlist". It is the mode of
    all your agents, so put it back at the end.
Do a step, then press Enter once. It does not matter how fast you are. Ctrl+C stops; if nothing
reacts any more, close this window. What was seen until then is in the report.`;
const STEPS = [
  `New local agent in the empty folder. Send: ${STORY}
   Wait until it has finished.`,
  `Same agent. Send: ${COMMAND}
   It asks you to approve. Wait 10 seconds, approve it once, and wait until it has finished.
   It did not ask? Send: "Create the file probe.txt, then delete it with a terminal command."
   and do the same. It did not ask again? Go on, and tell us.`,
  `A second new agent, same folder, in Plan mode. Send:
   "Ask me one question with two options and wait for my answer."
   Wait 10 seconds, pick an option, and wait until it has finished.`,
  `Send to the first agent, and at once to the second one: ${STORY}
   While both write, press Stop in the first. Let the second one finish.`,
  `First agent. Send: ${COMMAND}
   When it asks you to approve, wait 10 seconds and press Stop. Do not approve.`,
  `You can skip this one: just press Enter. Do it only without a VPN, a call or a working agent:
   switch the network off, send "Say hello" to the second agent, wait for the error, and switch
   the network on again.`,
];

// ----- The list: what the app may say in the report ---------------------------

const words = (text) => new Set(text.toLowerCase().split(/\s+/));
/** Fields, columns, tables, and the first parts of keys in the database. */
const FIELDS =
  words(`ItemTable cursorDiskKV composerHeaders remoteAgentHeaders conversations key value
  composerId workspaceId createdAt lastUpdatedAt isArchived isSubagent recency checkpointAt subagentTypeName
  sessionId hostKey updatedAtMs source scope id is_archived updated_at agentId meta blobs data
  allComposers composerData bubbleId agentKv blob checkpointId messageRequestContext ofsContent codeBlockDiff inlineDiff
  codeBlockPartialInlineDiffFates composerRootWriterDiagnostic composerConvHeaders composerDraft
  composerTranscriptHeightTail composerTranscriptHeightTailIde composer glass agent cursor thinkTime turnEnds
  planRegistry version _v type status state phase text name richText subtitle hasLoaded isAgentic agentBackend
  unifiedMode forceMode mode fullConversationHeadersOnly conversationMap conversation conversationState context
  capabilities capabilityType capabilityContexts usageData modelConfig modelInfo modelName subComposerIds
  subagentComposerIds numSubComposers subagentInfo todos isQueueExpanded queueItems hasUnreadMessages
  hasBlockingPendingActions generatingBubbleIds currentBubbleId latestChatGenerationUUID unfinishedRunAt
  latestCheckpointId stopHookLoopCount isContinuationInProgress isDraft isWorktree isCreatingWorktree
  isApplyingWorktree isUndoingWorktree pendingCreateWorktree worktreeStartedReadOnly gitWorktree applied isSpec
  isProject isSpecSubagentDone isNAL isBestOfNSubcomposer isBestOfNParent bestOfNJudgeWinner branches
  referencedPlans glassMetaParentAgent restrictAgentModeSwitching applyAgentBackendTypeRestrictions
  planModeSuggestionUsed debugModeSuggestionUsed totalLinesAdded totalLinesRemoved filesChangedCount addedFiles
  removedFiles workspaceIdentifier agentLocation environment trackedGitRepos isReadingLongFile codeBlockData
  originalFileStates newlyCreatedFiles isFileListExpanded contextUsagePercent toolFormerData toolCallId
  modelCallId toolIndex tool params rawArgs result error errorDetails additionalData userDecision reviewData
  approvalStatus requireUserApproval isPending attachments thinking thinkingDurationMs requestId serverBubbleId
  grouping startedAtMs completedAtMs contentHeightHint isNudge skipRendering isPlanExecution role message
  content input stop_reason reason timestamp command description options questions title`);
/** Values. The tools of the app are here too. */
const VALUES =
  words(`completed complete done success succeeded finished none idle generating running
  working streaming loading pending waiting queued blocked requested approved accepted rejected denied skipped
  cancelled canceled aborted interrupted stopped error failed timeout active inactive archived started ended
  turn_ended head agent ask plan chat edit debug background cloud local remote desktop worktree user assistant
  system tool text thinking tool_use tool_result cursor-agent composer default auto-run manual unknown
  run_terminal_cmd run_terminal_command_v2 ask_question create_plan switch_mode edit_file edit_file_v2
  delete_file read_file read_file_v2 write todo_write shell AskQuestion CreatePlan SwitchMode`);
/** Folders and files of the app. */
const NAMES =
  words(`.cursor .grok user globalstorage workspacestorage state.vscdb projects terminals chats
  agent-transcripts agent-tools agent-stores sdk-agent-store store.db sessions active_sessions.json logs
  events.jsonl summary.json session storage local indexeddb leveldb main.log renderer.log exthost window1
  ai-tracking ai-code-tracking.db conversation-search.db molten-search-index.sqlite molten-store-index.sqlite
  prompt_history.json ide_state.json plans hooks.json managed snapshots anysphere.cursor-commits checkpoints`);
const HOOK_EVENTS =
  words(`sessionStart sessionEnd preToolUse postToolUse postToolUseFailure subagentStart
  subagentStop beforeShellExecution afterShellExecution beforeMCPExecution afterMCPExecution beforeReadFile
  afterFileEdit beforeSubmitPrompt preCompact stop afterAgentResponse afterAgentThought beforeTabFileRead
  afterTabFileEdit workspaceOpen`);
/** Also GrokBuild and grok-build. */
const APP = /^[.]?(cursor|grok|grok[ -]?build|xai|anysphere)$/i;
const SECRET =
  /auth|token|secret|credential|passw|cookie|api.?key|encrypt|private|bearer|jwt|machineid/i;
/** Folders that are never looked into: large, or full of names of yours. */
const SKIP =
  /^(extensions|skills.*|plugins|commands|rules|mcps?|permissions.*|node_modules|history|backups|.*cache.*|crashpad|network|worktrees)$/i;

// ----- The report -------------------------------------------------------------

// The text of an error can hold a path with your name, so only its kind is said.
process.on('uncaughtException', (error) => {
  console.error(
    `\nThe probe has stopped: ${error?.code ?? error?.name}. Tell us this word. What was seen until then is in\n.m-control/baseline/ of your home folder.`
  );
  process.exit(1);
});

const QUICK = process.argv.includes('--quick'); // for its test: no waiting
const home = os.homedir();
const started = Date.now();
const report = path.join(
  home,
  '.m-control/baseline',
  `GROK-BUILD-PROBE-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.txt`
);
const OWN_WORDS = words(
  fs
    .readFileSync(fileURLToPath(import.meta.url), 'utf8')
    .replace(/[^\p{L}\p{N}_]+/gu, ' ')
);

/** The only way into the report. The last filter: a word that is not in this file goes. */
function write(line) {
  const safe = line.replace(/[\p{L}\p{M}\p{N}_]+/gu, (word) =>
    /^\d{1,6}$/.test(word) || OWN_WORDS.has(word.toLowerCase())
      ? word
      : '<hidden>'
  );
  fs.appendFileSync(report, `${safe}\n`);
}
const seconds = (ms) => Math.round((ms - started) / 1000);
const note = (line) => write(`[${seconds(Date.now())} s] ${line}`);

const numbers = new Map();
/** `<id#2>`: the same thing has the same number in the whole report. */
function number(kind, raw) {
  const all = numbers.get(kind) ?? numbers.set(kind, new Map()).get(kind);
  if (!all.has(raw)) all.set(raw, all.size + 1);
  return `<${kind}#${all.get(raw)}>`;
}

// ----- From a value to what may be said of it ---------------------------------

const isKnown = (field) => FIELDS.has(field.toLowerCase());
const fieldName = (field) => (isKnown(field) ? field : number('field', field));
const time = (ms) =>
  ms < started - 60_000 ? 'time before the start' : `time ${seconds(ms)} s`;

function said(value, known) {
  if (value === null || typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    const ms = value > 1.5e12 ? value : value * 1000;
    if (ms > 1.5e12 && ms < 2.2e12) return time(ms);
    return [...Array(known ? 100 : 2).keys()].includes(value)
      ? String(value)
      : 'number';
  }
  if (value === '') return 'empty';
  if (VALUES.has(value.toLowerCase())) return `"${value}"`;
  if (/^\d{4}-\d\d-\d\dT[\d:.]+Z?$/.test(value)) return time(Date.parse(value));
  if (/^[\w-]{0,8}?[0-9a-f]{8}-?[0-9a-f-]{8,}$/i.test(value))
    return number('id', value);
  if (/^\S{1,40}$/.test(value)) return number('word', value);
  return `text, ${value.length < 100 ? 'short' : value.length < 2000 ? 'medium' : 'long'}`;
}

/** Every field of a value: its path, and what is said of it. */
function facts(value, at = '', known = true, depth = 0, out = new Map()) {
  const isJson = typeof value === 'string' && /^\s*[{[]/.test(value);
  const one = (isJson && json(value)) || value;
  if (one === null || typeof one !== 'object')
    return out.set(at || 'value', said(one, known));
  if (ArrayBuffer.isView(one)) return out.set(at, 'bytes');
  if (Array.isArray(one)) {
    out.set(at, one.length ? `list of ${Math.min(one.length, 999)}` : 'empty');
    if (one.length) facts(one.at(-1), `${at}[last]`, known, depth + 1, out);
    return out;
  }
  const keys = Object.keys(one);
  if (keys.length === 0 || depth > 5)
    return out.set(at || 'value', keys.length ? 'more' : 'empty');
  // Below the top, many unknown names are names of yours (files, models): one stands for all.
  const strange = keys.filter((k) => !isKnown(k));
  const many = depth > 0 && strange.length > 5;
  if (many) out.set(`${at}.(unknown names)`, String(strange.length));
  for (const k of keys.filter((k) => !many || isKnown(k) || k === strange[0])) {
    const to = `${at && `${at}.`}${many && !isKnown(k) ? '(one of them)' : fieldName(k)}`;
    if (SECRET.test(k)) out.set(to, 'not shown');
    else facts(one[k], to, isKnown(k), depth + 1, out);
  }
  return out;
}
/** The size and time of a file, or undefined: not there, or not ours to look at. */
function sizeOf(file) {
  try {
    return fs.statSync(file, { throwIfNoEntry: false });
  } catch {
    return undefined;
  }
}
/** The text of a file, or undefined: not there, or not ours to read. */
function textOf(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}
/** JSON as text or as bytes. Undefined when it is none. */
function json(value) {
  try {
    return JSON.parse(
      typeof value === 'string' ? value : Buffer.from(value).toString()
    );
  } catch {
    return undefined;
  }
}

// ----- The database -----------------------------------------------------------

/** Opens it, uses it, closes it. Gives a word for what happened. */
function withDatabase(file, use) {
  if (!fs.existsSync(`${file}-wal`)) return 'closed by the app, so not opened';
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    db.exec('PRAGMA busy_timeout = 500; PRAGMA query_only = 1');
    use(db);
    return 'read';
  } catch (error) {
    // Only the kind of the error: its text can hold a path.
    const kind = /no such (table|column)|no agents|locked|busy/.exec(
      String(error)
    );
    return `not readable, ${kind?.[0] ?? 'other error'}`;
  } finally {
    db?.close();
  }
}
/** Whether a query with ORDER BY and LIMIT stops early: a table of 10 GB is never read or sorted. */
const isCheap = (db, sql) =>
  !/TEMP B-TREE/.test(
    JSON.stringify(db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all())
  );

/** The entry of an agent. One that cannot be read says so, and the others go on. */
function entryOf(row) {
  if (!row) return facts('none');
  const why = row.value === null ? 'too large' : 'no JSON';
  const entry = json(row.value);
  return entry ? facts(entry) : new Map([['not read', why]]);
}

/** The newest agents: header, entry, messages and transcript, each as [name, facts]. */
function readAgents(db) {
  // By the index on the time, and by the order in which they came: one of the two may be missing.
  const newest = (by) => {
    const sql = `SELECT * FROM composerHeaders ORDER BY ${by} DESC LIMIT 4`;
    try {
      return isCheap(db, sql) ? db.prepare(sql).all() : [];
    } catch (error) {
      if (!/no such/.test(String(error))) throw error;
      return [];
    }
  };
  const rows = [...newest('recency'), ...newest('rowid')];
  if (rows.length === 0) throw new Error('no agents');
  const entry = db.prepare(
    'SELECT CASE WHEN length(value) < 4000000 THEN value END AS value FROM cursorDiskKV WHERE key = ?'
  );
  const messages = db.prepare(
    'SELECT key, value FROM cursorDiskKV WHERE key > ? AND key < ? LIMIT 60'
  );
  return [...new Map(rows.map((r) => [r.composerId, r]))].flatMap(
    ([id, row]) => {
      const agent = `agent ${number('id', id)}`;
      const data = entry.get(`composerData:${id}`);
      return [
        [`${agent} header`, facts({ ...row, value: json(row.value) ?? null })],
        [`${agent} composerData`, entryOf(data)],
        ...messages
          .all(`bubbleId:${id}:`, `bubbleId:${id};`)
          .map((m) => [
            `${agent} message ${number('id', m.key.split(':')[2])}`,
            facts(json(m.value) ?? null),
          ]),
        ...transcript(id).map((line, i) => [
          `${agent} transcript line ${i + 1}`,
          facts(json(line) ?? null),
        ]),
      ];
    }
  );
}

const searched = new Map();
/** The lines of the transcript of an agent. It lies in a folder whose name we do not know. */
function transcript(id) {
  const projects = path.join(home, '.cursor/projects');
  const { at = 0, where } = searched.get(id) ?? {};
  if (!where && Date.now() - at < (QUICK ? 0 : 6000)) return [];
  searched.set(id, { at: Date.now() });
  for (const { name } of where ? [{ name: where }] : list(projects))
    for (const end of [`${id}.jsonl`, `${id}/${id}.jsonl`]) {
      const file = path.join(projects, name, 'agent-transcripts', end);
      const size = sizeOf(file)?.size ?? 0;
      if (size > 0) searched.set(id, { where: name });
      if (size > 0 && size < 2e6)
        return (textOf(file) ?? '').trim().split('\n');
    }
  return [];
}

/** If the agents are not where we look: the tables, and one row for each beginning of a key. */
function describe(db) {
  const tables = db
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' LIMIT 40")
    .all();
  for (const { name } of tables) {
    const table = `"${name.replaceAll('"', '""')}"`;
    const columns = db.prepare(`PRAGMA table_info(${table})`).all();
    write(
      `  table ${fieldName(name)}: ${columns.map((c) => fieldName(c.name)).join(', ')}`
    );
    const next = `SELECT key FROM ${table} WHERE key > ? ORDER BY key LIMIT 1`;
    const both = ['key', 'value'].every((n) =>
      columns.some((c) => c.name === n)
    );
    if (!both || !isCheap(db, next)) continue;
    const get = db.prepare(`SELECT value FROM ${table} WHERE key = ?`);
    let others = 0;
    for (let from = '', i = 0; i < 200; i += 1) {
      const key = db.prepare(next).get(from)?.key;
      if (typeof key !== 'string') break;
      const [begin] = key.split(/[:./]/);
      // On to the next key that begins otherwise: one letter past the separator.
      const after = key.charCodeAt(begin.length);
      from = begin + String.fromCharCode(after ? after + 1 : 0);
      // ItemTable has the keys of every extension: of those, only how many.
      if (SECRET.test(key) || (name === 'ItemTable' && !isKnown(begin))) {
        others += 1;
        continue;
      }
      const value = json(get.get(key).value) ?? 'not JSON';
      const fields = [...facts(value)].filter((f) => !isCalm(f)).slice(0, 25);
      write(
        `    keys that begin with ${fieldName(begin)}, one of them: ${fields.map((f) => f.join(' ')).join('; ')}`
      );
    }
    write(`    other beginnings of keys: ${others}`);
    // Where older versions keep the headers of all agents: then this is the answer, so all of it.
    const headers = get.get('composer.composerHeaders');
    if (headers) write('    key composer.composerHeaders, its last agent:');
    for (const [k, v] of headers ? entryOf(headers) : [])
      write(`      ${k}: ${v}`);
  }
}

/** False, null, empty and 0 say little the first time: then only the names are listed. */
const isCalm = ([, v]) => /^(false|null|empty|0)$/.test(v);

/** What the numbers stand for, for the screen only: fields that changed, and words of a state. */
const asked = new Map();
function remember(line) {
  for (const [shown, kind, n] of line.matchAll(/<(field|word)#(\d+)>/g)) {
    const raw = [...numbers.get(kind).keys()][n - 1];
    if (/^[a-z_.-]{2,40}$/i.test(raw)) asked.set(shown, raw);
  }
}

const before = new Map();
/** Writes what is new or different since the last read. Gives how many things changed. */
function compare(records) {
  const first = before.size === 0;
  let changes = 0;
  for (const [name, now] of records) {
    const old = before.get(name);
    before.set(name, now);
    // Of the agents that were there at the start, one is enough to see the form.
    const isShown = /<id#1> (header|composerData)/.test(name);
    if (first && !isShown && !now.has('not read')) continue;
    const other = [...now].filter(([k, v]) => old?.get(k) !== v);
    const gone = [...(old?.keys() ?? [])].filter((k) => !now.has(k));
    if (other.length + gone.length === 0) continue;
    changes += 1;
    note(`${old ? 'changed' : 'new'}: ${name}`);
    const none = old ? [] : other.filter(isCalm).map(([k]) => k);
    for (const [k, v] of other.filter(([k]) => !none.includes(k))) {
      write(`    ${k}: ${old ? `${old.get(k) ?? 'absent'} -> ` : ''}${v}`);
      if (/^(status|toolFormerData\.(name|status)|.*[mM]ode)$/.test(k))
        remember(v);
      if (old) remember(k);
    }
    for (const k of gone) write(`    ${k}: gone`);
    if (none.length) write(`    false, null, empty or 0: ${none.join(', ')}`);
  }
  return changes;
}

// ----- The folders ------------------------------------------------------------

function list(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return []; // not there, or not ours to read
  }
}
const roots = [
  ['home', home],
  ['Roaming', process.env.APPDATA ?? path.join(home, '.config')],
  ['Local', process.env.LOCALAPPDATA ?? path.join(home, '.local/share')],
].flatMap(([label, dir]) =>
  list(dir)
    .filter((e) => e.isDirectory() && APP.test(e.name))
    .map((e) => ({ shown: `${label}/${e.name}`, real: path.join(dir, e.name) }))
);

const files = new Map();
const grown = new Set();
/** Which files of the app changed since the last call: nearest folders first, at most 4 s. */
function growth() {
  const kinds = new Map();
  const queue = [...roots];
  const until = Date.now() + 4000;
  while (queue.length && Date.now() < until) {
    const dir = queue.shift();
    for (const e of list(dir.real)) {
      if (SKIP.test(e.name) || SECRET.test(e.name)) continue;
      const ending = /(\.(jsonl?|vscdb|db|sqlite|log|txt))?(-wal|-shm)?$/.exec(
        e.name
      );
      const known = NAMES.has(e.name.toLowerCase().replace(/-(wal|shm)$/, ''));
      const shown = `${dir.shown}/${known ? e.name : `<name>${ending[0]}`}`;
      const real = path.join(dir.real, e.name);
      if (e.isDirectory()) queue.push({ shown, real });
      const stat = e.isFile() && sizeOf(real);
      if (!stat) continue;
      const old = files.get(real);
      files.set(real, { shown, size: stat.size, time: stat.mtimeMs });
      if (old?.size === stat.size && old.time === stat.mtimeMs) continue;
      grown.add(real);
      kinds.set(shown, (kinds.get(shown) ?? 0) + stat.size - (old?.size ?? 0));
    }
  }
  if (queue.length) write('    (not every folder was looked at)');
  return kinds;
}

/** Of a hooks file: the known events and how many entries. Nothing else. */
function sayHooks(whose, file) {
  if (!fs.existsSync(file)) return write(`hooks ${whose}: no file`);
  const hooks = json(textOf(file)?.replace('\uFEFF', ''))?.hooks;
  const events = Object.entries(hooks ?? {});
  const known = events.filter(([e]) => HOOK_EVENTS.has(e.toLowerCase()));
  const counts = known.map(([e, all]) => `${e} ${[all].flat().length}`);
  write(
    `hooks ${whose}: ${hooks ? 'a file' : 'not readable'}; ${counts.join(', ')}; unknown events ${events.length - known.length}`
  );
}

// ----- The run ----------------------------------------------------------------

fs.mkdirSync(path.dirname(report), { recursive: true });
fs.writeFileSync(report, '', { flag: 'wx' });
write(`probe of Grok Build 2, node ${process.versions.node}`);
write(`folders: ${roots.map((r) => r.shown).join(', ') || 'none'}`);
const stores = roots
  .map((r) => path.join(r.real, 'User/globalStorage/state.vscdb'))
  .filter((file) => fs.existsSync(file));
write(`databases where we expect them: ${stores.length}`);

const states = new Map();
let changes = 0;
function look() {
  for (const [i, file] of stores.entries()) {
    const state = withDatabase(
      file,
      (db) => (changes += compare(readAgents(db)))
    );
    if (states.get(file) !== state) note(`database ${i + 1}: ${state}`);
    states.set(file, state);
  }
}
look();
sayHooks('of the user', path.join(home, '.cursor/hooks.json'));
sayHooks(
  'of the organization',
  path.join(process.env.PROGRAMDATA ?? '/etc', 'Cursor/hooks.json')
);
growth();
grown.clear();

/** Read at least once: a lock of a moment later on ends nothing. */
const isFound = () => before.size > 0;
/** If the agents are not there: what else is in the databases, at once and again at the end. */
const describeAll = (all) => {
  for (const file of all) {
    write(`database ${files.get(file)?.shown ?? ''}`);
    write(`  ${withDatabase(file, describe)}`);
  }
};
if (!isFound()) describeAll(stores);
console.log(
  isFound()
    ? 'The agents of the app were found.'
    : `The agents were NOT found where we expect them. Is the app open? If not, press Ctrl+C, open it, and
start again. If it is open, do step 1 only. Then this ends by itself, and the report says what is there.`
);
console.log(START);
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
let step = 0;
let pressed = 0;
let open = true;
const show = () =>
  console.log(`\n>>> ${step + 1} of ${STEPS.length}: ${STEPS[step]}`);
changes = 0;
show();
rl.on('close', () => (open = false));
rl.on('line', () => {
  // A second Enter right after the first is a slip, and no step.
  if (!open || (!QUICK && Date.now() - pressed < 1500)) return;
  look();
  step += 1;
  note(`===== Enter after step ${step} =====`);
  for (const [shown, more] of [...growth()].slice(0, 60))
    write(`    file changed: ${shown}, ${Math.round(more / 1024)} kB more`);
  console.log(`    Noted. Changes seen in this step: ${changes}`);
  changes = 0;
  pressed = Date.now();
  // Without the agents the other steps would show nothing.
  if (step < STEPS.length && isFound()) show();
  else rl.close();
});
while (open) {
  look();
  await new Promise((go) => setTimeout(go, QUICK ? 50 : 2000));
}

note('===== the end: what else is there =====');
const databases = [...grown]
  .map((file) => file.replace(/-(wal|shm)$/, ''))
  .filter((file) => /\.(vscdb|db|sqlite)$/.test(file));
describeAll([...new Set([...stores, ...databases])].slice(0, 6));
console.log(`
Done. If you changed the mode of the app, put it back. Then read the report and attach it. It is in
your home folder: .m-control/baseline/${path.basename(report)}`);
if (asked.size)
  console.log(`
One thing more, which is only on this screen and not in the report. These numbers in it stand for
words that the script does not know. Write us those that are words of the app. Leave out a name of
a person, a client, a project, a file or a tool of yours. If unsure, leave it out:
${[...asked].map((pair) => `  ${pair.join(' = ')}`).join('\n')}`);
process.stdin.destroy(); // or it keeps this process alive
