// What does the desktop app of Grok Build (formerly Cursor) write on this computer about
// the agents of its Agents window? For the proposal of B-205. The owner runs it once, by
// hand, with the app open, and does eight small things in the app while it watches:
//
//   node scripts/probe-grok-build.mjs
//
// It needs Node 22.13 or newer and only this one file. About ten minutes.
//
// What it does NOT do: it installs nothing, changes no file and no setting of the app,
// starts and stops no program of the app, opens no network connection, and reads no
// credential. The one file that it writes is its report, in ~/.m-control/baseline/.
//
// The files that it looks at hold conversations, folders, names of projects and a mail
// address, and the report is made to be pasted into a chat. So:
//
//   1. The report has structure only: folders of the app, kinds of files, sizes, ages,
//      names of fields, tables and columns, and single words such as a status.
//      Never a text, a prompt, a title, a command or a path of the user.
//   2. A name of a file or folder is printed only when it is a word of the app (`WORDS`)
//      or lies directly in a folder of the app. Every other name becomes `<name#3>`,
//      an id becomes `<uuid#1>`: a counter, not a hash.
//   3. Every line goes through `clean()` before it is written. It takes out the name of
//      the user and of the machine, every word of a project folder that the app knows
//      (they are collected in memory only to hide them), addresses, paths, long tokens.
//   4. A database is opened read-only, in a process of its own that is ended after 10 s,
//      as B-023 does. It is never copied and never read as a whole: only its schema,
//      and single rows by their key.
//   5. A field whose name says credential is never read, and a command of a hook never.
//
// Read the report before you hand it on. Not run on Windows by its author: see the end.

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const CHILD = process.argv[2] === '--db';
/** For its test: no waiting. */
const QUICK = process.argv.includes('--quick');
const T0 = Date.now();
const DB_LIMIT_MS = 10_000;
const MAX_ENTRIES = 30_000;
const MAX_DEPTH = 8;
const MAX_JSON = 2 * 1024 * 1024;
const TAIL = 256 * 1024;
const WATCH_MS = 2000;

// ----- What to do in the app --------------------------------------------------
// One line each. Enter when it is so; `s` and Enter when it cannot be done.

const SCRATCH = 'an empty new folder, for example "probe" in your temp folder';
const STEPS = [
  [
    'idle',
    'Open the Agents window of Grok Build and leave it alone. Enter, then wait 10 s.',
  ],
  [
    'working',
    `New local agent in ${SCRATCH}. Prompt: "Count slowly from 1 to 300, one number per line." Enter WHILE it writes.`,
  ],
  [
    'finished',
    'Wait until it has finished, do not click on it, count to five. Enter.',
  ],
  [
    'permission',
    'Same agent. Prompt: "Create the file probe.txt here and then delete it with a shell command." Enter WHILE it asks you to approve something. (s if it never asks)',
  ],
  [
    'approved',
    'Approve it once (not "always"). Wait until the agent has finished. Enter.',
  ],
  [
    'question',
    'New agent, same folder, in Plan mode. Prompt: "Ask me one question with two options before you plan, and wait." Enter WHILE the question is open.',
  ],
  [
    'answered',
    'Pick the first option. Enter as soon as it works again or has finished.',
  ],
  [
    'two-working',
    'Start TWO new agents in that folder, each with the count prompt of step 2. Enter WHILE both write.',
  ],
  ['stopped', 'Press Stop in both. Enter.'],
];

// ----- Words of the app -------------------------------------------------------
// Names of folders and files that Cursor, VS Code and Grok Build are known to use. Only
// these, and what lies directly in a folder of the app, are printed as they are.

const WORDS = new Set(
  `user globalstorage workspacestorage state storage workspace settings keybindings hooks
  hooks.json managed projects agent-transcripts transcripts terminals chats sessions session
  active_sessions events store logs log main renderer window exthost output sharedprocess
  ptyhost agents agent agent-tools subagents mcp mcp-cache cli-config config permissions sandbox argv
  ide_state ai-tracking ai-code-tracking plans rules skills skills-cursor commands
  history backups cache local indexeddb leveldb network preferences
  machineid languagepacks product package resources app bin cursor grok anysphere
  composer background cloud worktrees.json index meta metadata summary todo todos
  checkpoints snapshots queue inbox outbox notifications status lock pid daemon server
  remote ssh tunnels extensions plugins telemetry updates update current manifest
  conversations conversation messages threads thread tasks task runs run jobs job`
    .split(/\s+/)
    .concat(['local storage', 'session storage', 'grok build', 'code cache'])
);
/** Folders that are large, or full of names of the user's files, and say nothing of a session. */
const SKIP = new Set(
  `extensions node_modules cache cacheddata cachedextensionvsixs gpucache dawncache
  dawngraphitecache dawnwebgpucache crashpad blob_storage worktrees .git history backups
  dictionaries shared_proto_db resources locales snapshots cachedprofilesdata
  component_crx_cache extensions-cache`
    .split(/\s+/)
    .concat(['code cache', 'service worker'])
);
const ENDINGS = new Set(
  `json jsonl ndjson vscdb db sqlite sqlite3 log txt md mdc toml yaml yml lock bak backup tmp
  wal shm pid sock bin dat ldb idx exe cmd`.split(/\s+/)
);
/** A field with such a name is a credential: it is named and never read. */
const SECRET =
  /auth|token|secret|credential|password|passwd|cookie|api.?key|private|bearer|jwt/i;
/** A field with such a name holds one word of a short list, and that word may be printed. */
const WORD_FIELD =
  /(status|state|phase|type|kind|mode|reason|event|event_name|role|entrypoint|location|environment|harness|outcome|action|permission|decision|source|stop_reason)$/i;
const WORD = /^[A-Za-z][A-Za-z0-9_.-]{0,39}$/;
const COUNT_FIELD = /(version|count|loop|code|attempts?|length|size)$/i;
const DB_ENDING = /\.(vscdb|db|sqlite3?)$/i;
/** Words that a project can be called, and that the report needs. They are never hidden. */
const COMMON = new Set(
  `src app apps test tests main work code home users user data docs repo repos project
  projects local temp tmp file folder agent agents session sessions status state type kind
  mode name value count version hooks hook cursor grok build window probe true false null`.split(
    /\s+/
  )
);

// ----- Scrubbing: the only way to the report ---------------------------------

const hide = new Set();
const aliases = new Map();
const counters = new Map();
let hidden = 0;

function remember(text) {
  for (const word of String(text).split(/[^\p{L}\p{N}]+/u)) {
    const w = word.toLowerCase();
    if (w.length >= 4 && !COMMON.has(w) && !WORDS.has(w)) hide.add(w);
  }
}
for (const own of [
  os.userInfo().username,
  os.hostname(),
  process.env.USERDOMAIN ?? '',
])
  for (const part of own.split(/[^\p{L}\p{N}]+/u))
    if (part.length >= 2) hide.add(part.toLowerCase());
for (const part of os.homedir().split(/[\\/:]+/))
  if (part && !/^(users|home|[a-z])$/i.test(part)) hide.add(part.toLowerCase());

function clean(line) {
  let out = line
    .replace(/[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/g, '<mail>')
    .replace(
      /(?:[A-Za-z]:[\\/]|\\\\|\/(?:home|Users|mnt)\/)[^\s"'<>|]*/g,
      '<path>'
    )
    .replace(
      /(?<![\w<#-])(?=[\w+/=-]*\d)(?=[\w+/=-]*[A-Za-z])[\w+/=-]{24,}/g,
      '<long>'
    );
  out = out.replace(/[\p{L}\p{N}]+/gu, (word) => {
    if (!hide.has(word.toLowerCase())) return word;
    hidden += 1;
    return '<hidden>';
  });
  return out;
}

const report = [];
function say(line = '') {
  const text = clean(line);
  report.push(text);
  console.log(text);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
function kindOf(text) {
  if (new RegExp(`^${UUID.source}$`, 'i').test(text)) return 'uuid';
  if (/^[0-9a-f]{16,}$/i.test(text)) return 'hex';
  if (/^\d+$/.test(text)) return 'digits';
  if (/^\d{4}-?\d{2}-?\d{2}([T_ -]?\d{2,6})?/.test(text)) return 'date';
  return 'name';
}
/** `<uuid#2>`: the same value gets the same number in the whole report. */
function alias(text) {
  // The child has no numbers of its own: it marks the value, and the parent gives the number.
  if (CHILD) return `\u0001${text}\u0002`;
  const prefix = /^([a-z]{1,4}[-_])(?=[0-9a-f]{8}-)/i.exec(text)?.[1] ?? '';
  const rest = text.slice(prefix.length);
  const kind = kindOf(rest);
  if (kind === 'name') remember(rest);
  const key = `${kind}:${rest.toLowerCase()}`;
  if (!aliases.has(key)) {
    counters.set(kind, (counters.get(kind) ?? 0) + 1);
    aliases.set(key, `<${kind}#${counters.get(kind)}>`);
  }
  return prefix + aliases.get(key);
}
/** One name of a file or folder, as the report may show it. */
function nameOf(name, direct) {
  const dot = name.lastIndexOf('.');
  const ending =
    dot > 0 && ENDINGS.has(name.slice(dot + 1).toLowerCase())
      ? name.slice(dot)
      : '';
  const base = name.slice(0, name.length - ending.length);
  const plain =
    /^[.]?[A-Za-z][A-Za-z0-9 ._-]{0,39}$/.test(base) && kindOf(base) === 'name';
  if (
    WORDS.has(name.toLowerCase()) ||
    WORDS.has(base.toLowerCase()) ||
    (direct && plain)
  )
    return name;
  return alias(base) + ending;
}
/** A key of JSON, a column, or a part of a key of a database. */
function fieldOf(key) {
  if (/^[A-Za-z_$][A-Za-z0-9_$-]{0,47}$/.test(key) && kindOf(key) === 'name')
    return key;
  return alias(key);
}
const pattern = (shown) => shown.replace(/#\d+>/g, '>');
const when = (ms) => {
  const s = Math.round((ms - T0) / 1000);
  if (s >= 0) return `start+${s}s`;
  if (s > -120) return `start-${-s}s`;
  if (s > -3600) return `start-${Math.round(-s / 60)}min`;
  return s > -86_400
    ? `start-${Math.round(-s / 3600)}h`
    : `start-${Math.round(-s / 86_400)}d`;
};
const bytes = (n) =>
  n < 1024
    ? `${n} B`
    : n < 1024 ** 2
      ? `${(n / 1024).toFixed(1)} kB`
      : n < 1024 ** 3
        ? `${(n / 1024 ** 2).toFixed(1)} MB`
        : `${(n / 1024 ** 3).toFixed(1)} GB`;

// ----- Shape: names of fields, and single words ------------------------------

/** Every field of a value as `path -> what may be shown of it`. No text ever gets in. */
function shapeOf(value, at = '', out = new Map(), depth = 0) {
  if (out.size > 400) return out;
  const field = at.split('.').pop() ?? '';
  if (SECRET.test(field)) return out.set(at, 'credential field, not read');
  if (value === null || typeof value === 'boolean')
    return out.set(at, String(value));
  if (typeof value === 'number') {
    if (value > 1.5e12 && value < 2.1e12)
      return out.set(at, `time ${when(value)}`);
    if (value > 1.5e9 && value < 2.1e9)
      return out.set(at, `time(s) ${when(value * 1000)}`);
    const small = Number.isInteger(value) && Math.abs(value) < 100_000;
    return out.set(
      at,
      small && COUNT_FIELD.test(field) ? String(value) : 'number'
    );
  }
  if (typeof value === 'string') {
    if (WORD_FIELD.test(field) && WORD.test(value) && kindOf(value) === 'name')
      return out.set(at, `"${value}"`);
    if (UUID.test(value) && value.length < 48) return out.set(at, alias(value));
    const time =
      value.length < 40 && /^\d{4}-\d{2}-\d{2}T/.test(value)
        ? Date.parse(value)
        : NaN;
    if (!Number.isNaN(time)) return out.set(at, `time(text) ${when(time)}`);
    const inner =
      /^\s*[{[]/.test(value) && value.length < MAX_JSON
        ? tryJson(value)
        : undefined;
    if (inner !== undefined && depth < 6)
      return shapeOf(inner, `${at}(json)`, out, depth + 1);
    return out.set(
      at,
      `text ${value.length < 100 ? '<100' : value.length < 2000 ? '<2k' : '2k+'}`
    );
  }
  if (Array.isArray(value)) {
    out.set(`${at}[]`, `${value.length} items`);
    if (depth < 6)
      for (const item of value.slice(-20))
        shapeOf(item, `${at}[]`, out, depth + 1);
    return out;
  }
  const keys = Object.keys(value);
  const shown = keys.map(fieldOf);
  const map =
    keys.length > 60 || shown.filter((k) => k.startsWith('<')).length > 2;
  if (map) {
    out.set(`${at}{}`, `${keys.length} entries with a name or an id as key`);
    if (depth < 6)
      for (const k of keys.slice(-5))
        shapeOf(value[k], `${at}{}`, out, depth + 1);
    return out;
  }
  if (depth >= 6) return out.set(at, `object of ${keys.length}`);
  keys.forEach((k, i) =>
    shapeOf(value[k], at ? `${at}.${shown[i]}` : shown[i], out, depth + 1)
  );
  return out;
}
function tryJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
/** The end of a file of lines: the fields of its lines, and the words of the last twelve. */
function shapeOfLines(text, whole) {
  const lines = text.split('\n').filter((l) => l.trim());
  if (!whole) lines.shift();
  const out = new Map();
  const last = [];
  for (const line of lines) {
    const value = tryJson(line);
    if (value === undefined || value === null || typeof value !== 'object')
      continue;
    const one = shapeOf(value);
    for (const [k, v] of one) out.set(k, v);
    const words = [...one].filter(
      ([k, v]) => WORD_FIELD.test(k) && v.startsWith('"')
    );
    last.push(words.map(([k, v]) => `${k}=${v}`).join(' ') || '(no word)');
  }
  out.set('(lines read)', String(lines.length));
  last
    .slice(-12)
    .forEach((w, i, all) => out.set(`(line ${i - all.length})`, w));
  return out;
}

// ----- The folders -----------------------------------------------------------

const env = process.env;
const home = os.homedir();
const APP =
  /^[.]?(cursor|grok)([ ._-]?(build|nightly|agent|desktop|cli|insiders))*$/i;

/** What is in a folder. A folder that is not there, or may not be read, has nothing. */
function list(dir, withFileTypes = false) {
  try {
    return fs.readdirSync(dir, { withFileTypes });
  } catch {
    return [];
  }
}

/** Every folder of the app: a name of it, directly in one of the usual places. */
function findRoots() {
  const places = [
    ['home', home],
    ['appdata', env.APPDATA ?? path.join(home, '.config')],
    ['localappdata', env.LOCALAPPDATA ?? path.join(home, '.local', 'share')],
    ['programdata', env.PROGRAMDATA ?? '/etc'],
    [
      'programs',
      path.join(env.LOCALAPPDATA ?? path.join(home, '.local'), 'Programs'),
    ],
    ['programfiles', env.ProgramFiles ?? '/opt'],
  ];
  const roots = [];
  for (const [place, dir] of places) {
    for (const name of list(dir).filter((n) => APP.test(n)))
      roots.push({
        label: `${place}/${name}`,
        dir: path.join(dir, name),
        place,
      });
  }
  return roots;
}

/** Every file below a root: shown path -> real path, size, time. Follows no link. */
function walk(root) {
  const files = new Map();
  let cut = false;
  const visit = (dir, shown, depth) => {
    for (const entry of list(dir, true)) {
      if (files.size >= MAX_ENTRIES) return void (cut = true);
      if (entry.isSymbolicLink() || SKIP.has(entry.name.toLowerCase()))
        continue;
      const real = path.join(dir, entry.name);
      const label = `${shown}/${nameOf(entry.name, depth === 0)}`;
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) visit(real, label, depth + 1);
      } else if (entry.isFile()) {
        try {
          const stat = fs.statSync(real);
          files.set(label, { real, size: stat.size, mtime: stat.mtimeMs });
        } catch {
          /* gone between the list and the look */
        }
      }
    }
  };
  visit(root.dir, root.label, 0);
  return { files, cut };
}

function snapshot(roots) {
  const all = new Map();
  for (const root of roots.filter(
    (r) => r.place !== 'programs' && r.place !== 'programfiles'
  ))
    for (const [k, v] of walk(root).files) all.set(k, v);
  return all;
}

function sayTree(roots) {
  for (const root of roots) {
    const install = root.place === 'programs' || root.place === 'programfiles';
    say(`\n## ${root.label}${install ? ' (the program: not walked)' : ''}`);
    if (install) continue;
    const { files, cut } = walk(root);
    const groups = new Map();
    for (const [shown, file] of files) {
      const g = groups.get(pattern(shown)) ?? { n: 0, size: 0, newest: 0 };
      groups.set(pattern(shown), {
        n: g.n + 1,
        size: g.size + file.size,
        newest: Math.max(g.newest, file.mtime),
      });
    }
    const rows = [...groups].sort((a, b) => b[1].newest - a[1].newest);
    for (const [p, g] of rows.slice(0, 120))
      say(`${p}  x${g.n}  ${bytes(g.size)}  newest ${when(g.newest)}`);
    if (rows.length > 120)
      say(`(and ${rows.length - 120} older kinds of files)`);
    if (cut) say(`(cut after ${MAX_ENTRIES} files)`);
  }
}

// ----- Reading one file ------------------------------------------------------

function readEnd(real, size) {
  const fd = fs.openSync(real, 'r');
  try {
    const length = Math.min(size, TAIL);
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

/** What may be said about the inside of one file. A database: in a process of its own. */
async function inside(shown, file) {
  try {
    if (DB_ENDING.test(file.real)) return await database(file.real);
    if (/\.(jsonl|ndjson)$/i.test(file.real))
      return shapeOfLines(readEnd(file.real, file.size), file.size <= TAIL);
    if (/\.json$/i.test(file.real) && file.size <= MAX_JSON) {
      const value = tryJson(
        fs.readFileSync(file.real, 'utf8').replace(/^\uFEFF/, '')
      );
      if (value === undefined) return new Map([['(not plain JSON)', '']]);
      return /hooks\.json$/i.test(shown) ? hooksOf(value) : shapeOf(value);
    }
  } catch (error) {
    return new Map([['(could not be read)', error?.code ?? 'error']]);
  }
  return null;
}

/** Of a hooks file: the events, how many handlers, of which type. Never a command. */
function hooksOf(value) {
  const out = new Map([['version', String(value?.version ?? 'none')]]);
  for (const [event, list] of Object.entries(value?.hooks ?? {})) {
    const handlers = (Array.isArray(list) ? list : []).flatMap(
      (h) => h?.hooks ?? [h]
    );
    const types = handlers.map((h) =>
      WORD.test(h?.type ?? '') ? h.type : 'command'
    );
    const ours = handlers.some((h) =>
      /m-control/i.test(JSON.stringify(h ?? ''))
    );
    out.set(
      `hooks.${fieldOf(event)}`,
      `${handlers.length} (${[...new Set(types)].join(', ')})${ours ? ', of m-control' : ''}`
    );
  }
  return out;
}

// ----- A database, in a process of its own -----------------------------------

function database(real) {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ['--no-warnings', SELF, '--db', real],
      {
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      }
    );
    let text = '';
    const timer = setTimeout(() => child.kill(), DB_LIMIT_MS);
    child.stdout.on('data', (chunk) => (text += chunk));
    child.on('close', () => {
      clearTimeout(timer);
      const lines = tryJson(
        text.replace(/\\u0001(.*?)\\u0002/g, (_, raw) =>
          alias(tryJson(`"${raw}"`) ?? 'x')
        )
      );
      resolve(
        new Map(
          lines ?? [['(database)', `no answer within ${DB_LIMIT_MS / 1000} s`]]
        )
      );
    });
  });
}

/** Runs in the child. Schema, parts of keys through the index, and the newest sessions by key. */
async function readDatabase(real) {
  const { DatabaseSync } = await import('node:sqlite');
  const out = new Map();
  const db = new DatabaseSync(real, { readOnly: true });
  db.exec('PRAGMA busy_timeout = 1000; PRAGMA query_only = 1');
  const id = (name) => `"${String(name).replaceAll('"', '""')}"`;
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name LIMIT 60"
    )
    .all()
    .map((row) => row.name);
  const indexed = new Map();
  for (const table of tables) {
    const columns = db.prepare(`PRAGMA table_info(${id(table)})`).all();
    const firsts = new Set(
      columns.filter((c) => c.pk === 1).map((c) => c.name)
    );
    for (const index of db.prepare(`PRAGMA index_list(${id(table)})`).all())
      firsts.add(
        db.prepare(`PRAGMA index_info(${id(index.name)})`).all()[0]?.name
      );
    indexed.set(table, firsts);
    const shown = columns.map(
      (c) => `${fieldOf(c.name)}${firsts.has(c.name) ? '*' : ''}`
    );
    out.set(
      `table ${fieldOf(table)}`,
      `${shown.join(', ')}   (* = first in an index)`
    );
  }

  // The first part of every key, by jumping through the index: never a scan.
  const keyed = tables.filter((t) => indexed.get(t).has('key'));
  for (const table of keyed) {
    const next = db.prepare(
      `SELECT key FROM ${id(table)} WHERE key > ? ORDER BY key LIMIT 1`
    );
    const parts = [];
    let from = '';
    for (let i = 0; i < 400; i += 1) {
      const key = next.get(from)?.key;
      if (typeof key !== 'string') break;
      const cut = key.search(/[:./]/);
      const part = cut < 0 ? key : key.slice(0, cut);
      if (parts.at(-1) !== part) parts.push(part);
      // The next key that begins otherwise: one letter past the separator.
      from =
        cut < 0
          ? `${key}\u0000`
          : part + String.fromCharCode(key.charCodeAt(cut) + 1);
    }
    out.set(
      `keys of ${fieldOf(table)} begin with`,
      parts.map(fieldOf).join(' ')
    );
  }

  // Small entries whose key speaks of agents: their fields.
  const TOPIC =
    /composer|agent|glass|cloud|background|hook|session|conversation|worktree/i;
  for (const table of keyed.filter((t) => /^ItemTable$/i.test(t))) {
    const page = db.prepare(
      `SELECT key, length(value) AS size FROM ${id(table)} WHERE key > ? ORDER BY key LIMIT 500`
    );
    const value = db.prepare(`SELECT value FROM ${id(table)} WHERE key = ?`);
    let from = '';
    for (let pages = 0; pages < 8; pages += 1) {
      const rows = page.all(from);
      if (rows.length === 0) break;
      from = rows.at(-1).key;
      for (const row of rows.filter((r) => TOPIC.test(r.key))) {
        const shown = row.key
          .split(/([:./])/)
          .map((p, i) => (i % 2 ? p : fieldOf(p)));
        const label = `entry ${shown.join('')}`;
        out.set(label, `${row.size} B`);
        if (SECRET.test(row.key) || row.size > MAX_JSON) continue;
        const parsed = tryJson(String(value.get(row.key)?.value ?? ''));
        if (parsed !== undefined)
          for (const [k, v] of shapeOf(parsed)) out.set(`${label} > ${k}`, v);
      }
    }
  }

  // The newest sessions: through an index on the time, then each by its exact key.
  const ids = [];
  if (tables.includes('composerHeaders')) {
    const columns = db.prepare('PRAGMA table_info("composerHeaders")').all();
    const order = ['recency', 'lastUpdatedAt', 'updatedAt'].find((c) =>
      indexed.get('composerHeaders').has(c)
    );
    const sql = `SELECT * FROM "composerHeaders" ORDER BY ${id(order)} DESC LIMIT 6`;
    const plan = order
      ? db
          .prepare(`EXPLAIN QUERY PLAN ${sql}`)
          .all()
          .map((row) => row.detail)
      : [];
    const safe =
      plan.length > 0 && plan.every((d) => /USING (COVERING )?INDEX/.test(d));
    out.set(
      'composerHeaders: newest by',
      order ? `${order}, index used: ${safe}` : 'no index'
    );
    if (safe)
      db.prepare(sql)
        .all()
        .forEach((row, i) => {
          const key = columns.find((c) =>
            /^(composerId|id)$/i.test(c.name)
          )?.name;
          if (key && typeof row[key] === 'string') ids.push(row[key]);
          for (const [k, v] of shapeOf(row))
            out.set(`header ${i + 1} > ${k}`, v);
        });
  }
  if (
    tables.includes('cursorDiskKV') &&
    indexed.get('cursorDiskKV').has('key')
  ) {
    const size = db.prepare(
      'SELECT length(value) AS size FROM "cursorDiskKV" WHERE key = ?'
    );
    const value = db.prepare('SELECT value FROM "cursorDiskKV" WHERE key = ?');
    for (const one of ids) {
      const key = `composerData:${one}`;
      const label = `session ${alias(one)}`;
      const bytesOf = size.get(key)?.size;
      out.set(
        label,
        bytesOf === undefined ? 'no composerData' : `${bytesOf} B`
      );
      if (bytesOf === undefined || bytesOf > 8 * MAX_JSON) continue;
      const parsed = tryJson(String(value.get(key).value));
      if (parsed !== undefined)
        for (const [k, v] of shapeOf(parsed)) out.set(`${label} > ${k}`, v);
    }
  }
  db.close();
  return out;
}

// ----- Processes, the registry, the program ----------------------------------

const run = (file, args, ms = 20_000) =>
  new Promise((resolve) =>
    execFile(
      file,
      args,
      { timeout: ms, windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
      (error, stdout) => resolve(error ? null : String(stdout))
    )
  );

const HELPERS =
  /^(node|git|pwsh|powershell|cmd|bash|sh|zsh|conhost|rg|python3?|wsl)(\.exe)?$/i;
/** Rows of `pid, parent, name, command line` to counted kinds. Only words of lists get out. */
export function kindsOfProcesses(rows) {
  const ours = new Set(
    rows.filter((r) => /cursor|grok/i.test(r.name)).map((r) => r.pid)
  );
  const kinds = new Map();
  for (const row of rows) {
    const own = ours.has(row.pid);
    if (!own && !ours.has(row.parent)) continue;
    const name = own || HELPERS.test(row.name) ? row.name : 'other program';
    const type = /--type=([a-z-]{1,24})/.exec(row.cmd)?.[1];
    const sub = /--utility-sub-type=([a-z._-]{1,48})/i.exec(row.cmd)?.[1];
    const words = ['acp', 'stdio', 'agent', 'serve', 'daemon', '--hook'].filter(
      (w) => new RegExp(`(^|\\s)${w}(\\s|$)`).test(row.cmd)
    );
    const label = [
      nameOf(name, true),
      own ? '' : '(child of the app)',
      type ? `type=${type}` : '',
      sub ? `sub=${sub}` : '',
      ...words,
    ];
    const key = label.filter(Boolean).join(' ');
    kinds.set(key, (kinds.get(key) ?? 0) + 1);
  }
  return kinds;
}

async function processes() {
  let rows;
  if (process.platform === 'win32') {
    const script =
      'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId)`t$($_.ParentProcessId)`t$($_.Name)`t$($_.CommandLine)" }';
    const text = await run('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      script,
    ]);
    if (text === null)
      return new Map([['(the list of processes could not be read)', 1]]);
    rows = text.split(/\r?\n/).map((line) => line.split('\t'));
  } else {
    const text = (await run('ps', ['-eo', 'pid=,ppid=,comm=,args='])) ?? '';
    rows = text.split('\n').map((line) => {
      const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/.exec(line);
      return m ? [m[1], m[2], m[3], m[4]] : [];
    });
  }
  return kindsOfProcesses(
    rows
      .filter((r) => r.length >= 3)
      .map(([pid, parent, name, cmd]) => ({
        pid,
        parent,
        name,
        cmd: cmd ?? '',
      }))
  );
}

/** Of the program: its version, its names, and the scheme of its links. */
function sayProduct(roots) {
  const FIELDS =
    /^(nameShort|nameLong|applicationName|dataFolderName|urlProtocol|version|vscodeVersion|quality|win32MutexName|serverDataFolderName)$/;
  for (const root of roots) {
    for (const file of ['product.json', 'package.json']) {
      const value = tryJson(
        readSmall(path.join(root.dir, 'resources', 'app', file))
      );
      if (!value) continue;
      for (const [k, v] of Object.entries(value))
        if (FIELDS.test(k) && /^[\w .()-]{1,48}$/.test(String(v)))
          say(`${root.label} ${file}: ${k} = ${v}`);
    }
  }
}
function readSmall(real) {
  try {
    return fs.statSync(real).size <= MAX_JSON
      ? fs.readFileSync(real, 'utf8')
      : '';
  } catch {
    return '';
  }
}

/** Names of values under the keys of a policy, and whether a link scheme is known. No data. */
async function sayRegistry() {
  if (process.platform !== 'win32') return say('registry: not Windows');
  for (const hive of ['HKLM', 'HKCU'])
    for (const vendor of ['Cursor', 'Grok', 'Grok Build', 'xAI', 'Anysphere']) {
      const text = await run('reg.exe', [
        'query',
        `${hive}\\SOFTWARE\\Policies\\${vendor}`,
        '/s',
      ]);
      if (text === null) continue;
      const names = [...text.matchAll(/^\s{4}(\S+)\s+REG_/gm)].map((m) =>
        fieldOf(m[1])
      );
      say(
        `policy ${hive} ${vendor}: ${names.length ? names.join(', ') : 'key without values'}`
      );
    }
  for (const scheme of ['cursor', 'grok', 'grok-build', 'grokbuild']) {
    const text = await run('reg.exe', [
      'query',
      `HKCU\\Software\\Classes\\${scheme}`,
      '/ve',
    ]);
    const machine = await run('reg.exe', ['query', `HKCR\\${scheme}`, '/ve']);
    say(
      `link scheme ${scheme}://  ${text !== null || machine !== null ? 'registered' : 'not registered'}`
    );
  }
}

/** The settings of the app: only names that speak of hooks, imports and agents, and true or false. */
function saySettings(files) {
  const TOPIC =
    /hook|third.?party|import|agent|privacy|worktree|notif|approval|sandbox|runmode/i;
  for (const [shown, file] of files) {
    if (!/\/User\/settings\.json$/i.test(shown)) continue;
    const text = readSmall(file.real);
    for (const m of text.matchAll(
      /^\s*"([\w.-]{1,80})"\s*:\s*(true|false|"[A-Za-z]{1,20}"|\d{1,6})?/gm
    ))
      if (TOPIC.test(m[1]) && !SECRET.test(m[1]))
        say(`setting ${m[1]} = ${m[2] ?? '(not shown)'}`);
  }
}

// ----- One look, and what changed since the last -----------------------------

const told = new Set();
async function sayInside(shown, file, before) {
  const now = await inside(shown, file);
  if (now === null) return new Map();
  const first = !told.has(pattern(shown));
  told.add(pattern(shown));
  let lines = 0;
  for (const [k, v] of now) {
    const old = before?.get(k);
    if (old === v || (!before && !first && !/^\(line|session|header/.test(k)))
      continue;
    if ((lines += 1) > 150) break;
    say(`    ${k}: ${before && old !== undefined ? `${old}  ->  ` : ''}${v}`);
  }
  if (lines > 150) say('    (more lines cut)');
  return now;
}

const insides = new Map();
async function look(title, roots, last, timeline) {
  say(`\n# ${title}   at ${when(Date.now())}`);
  for (const [kind, n] of await processes()) say(`process ${kind}  x${n}`);
  const now = snapshot(roots);
  if (timeline?.length) {
    say('  while you did it (every 2 s):');
    for (const line of timeline.slice(0, 60)) say(`    ${line}`);
  }
  const changed = [...now].filter(([shown, file]) => {
    const old = last?.get(shown);
    return !old || old.size !== file.size || old.mtime !== file.mtime;
  });
  const gone = last ? [...last.keys()].filter((shown) => !now.has(shown)) : [];
  if (last) {
    say(`  ${changed.length} files new or changed, ${gone.length} gone`);
    for (const shown of gone.slice(0, 20)) say(`  gone     ${shown}`);
  }
  // The first look reads what is newest; a later one, what has changed.
  const worth = (
    last ? changed : [...now].sort((a, b) => b[1].mtime - a[1].mtime)
  )
    .filter(([shown]) => !/-(wal|shm)$|\.(wal|shm)$/i.test(shown))
    .slice(0, last ? 40 : 60);
  const seen = new Map();
  for (const [shown, file] of worth) {
    const n = (seen.get(pattern(shown)) ?? 0) + 1;
    seen.set(pattern(shown), n);
    if (n > (last ? 4 : 2)) continue;
    const old = last?.get(shown);
    const delta = old
      ? `${file.size - old.size >= 0 ? '+' : ''}${file.size - old.size} B`
      : 'new';
    say(
      `  ${last ? (old ? 'changed ' : 'new     ') : 'file    '} ${shown}  ${bytes(file.size)}  ${last ? delta : when(file.mtime)}`
    );
    insides.set(shown, await sayInside(shown, file, insides.get(shown)));
  }
  return now;
}

/** Between two looks: which kinds of files change, and when. */
function watch(roots, last) {
  const lines = [];
  let before = last;
  const started = Date.now();
  const timer = setInterval(() => {
    const now = snapshot(roots);
    const kinds = new Map();
    for (const [shown, file] of now) {
      const old = before.get(shown);
      if (old && old.size === file.size && old.mtime === file.mtime) continue;
      const key = `${old ? 'changed' : 'new'} ${pattern(shown)}`;
      kinds.set(key, (kinds.get(key) ?? 0) + 1);
    }
    const at = Math.round((Date.now() - started) / 1000);
    for (const [kind, n] of kinds)
      lines.push(`+${at}s  ${kind}${n > 1 ? `  x${n}` : ''}`);
    before = now;
  }, WATCH_MS);
  return () => {
    clearInterval(timer);
    return lines;
  };
}

// ----- The run ---------------------------------------------------------------

async function main() {
  const roots = findRoots();
  say(
    `probe-grok-build 1 · ${process.platform} · node ${process.versions.node}`
  );
  say(
    `folders of the app: ${roots.map((r) => r.label).join(', ') || 'none found'}`
  );
  sayProduct(roots);
  await sayRegistry();
  // Words of project folders that the app knows: collected to hide them, never shown.
  const first = snapshot(roots);
  for (const [shown, file] of first)
    if (/workspace\.json$/i.test(shown))
      remember(decodeURIComponent(readSmall(file.real)));
  saySettings(first);
  sayTree(roots);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const lines = rl[Symbol.asyncIterator]();
  let last = await look('0 before anything', roots, null);
  for (const [i, [name, text]] of STEPS.entries()) {
    const stop = watch(roots, last);
    console.log(`\n>>> ${i + 1} of ${STEPS.length}: ${text}`);
    const answer = (await lines.next()).value ?? 's';
    if (name === 'idle' && !QUICK)
      await new Promise((done) => setTimeout(done, 10_000));
    const timeline = stop();
    if (/^s/i.test(answer.trim())) {
      say(`\n# ${i + 1} ${name}   skipped`);
      continue;
    }
    last = await look(`${i + 1} ${name}`, roots, last, timeline);
  }
  rl.close();

  say(
    `\n# end · ${hidden} words hidden · ${aliases.size} names and ids replaced`
  );
  const left = report.filter((l) =>
    /@|[A-Za-z]:\\|\/(home|Users)\//.test(l)
  ).length;
  say(`lines that still look like an address or a path: ${left}`);
  const dir = path.join(home, '.m-control', 'baseline');
  const file = path.join(
    dir,
    `${new Date().toISOString().slice(0, 10)}-GROK-BUILD-PROBE.txt`
  );
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, `${report.join('\n')}\n`);
  console.log(
    `\nThe report is in .m-control/baseline/ of your home folder: ${path.basename(file)}`
  );
  console.log(
    'Read it, then attach it or paste it into the chat of the orchestrator.'
  );
}

if (CHILD) {
  // The child: it answers with lines for the parent, or with nothing.
  readDatabase(process.argv[3]).then(
    (out) => process.stdout.write(JSON.stringify([...out])),
    (error) =>
      process.stdout.write(
        JSON.stringify([
          [
            '(database)',
            /lock|busy/i.test(String(error)) ? 'locked' : 'not readable',
          ],
        ])
      )
  );
} else if (process.argv[1] === SELF) {
  await main();
}
