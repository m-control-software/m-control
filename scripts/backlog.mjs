// `yarn backlog` — reads and updates BACKLOG.md so that no agent has to parse
// it by eye or edit it by hand.
//
//   yarn backlog                       phase progress, what is in flight, what is next
//   yarn backlog next                  items that can start now, in order
//   yarn backlog show B-024            one item, with the state of its dependencies
//   yarn backlog prompt B-024 --role=implementer|verifier|fixer [--branch=…]
//                                      a ready-to-paste prompt for that session
//   yarn backlog set B-024 doing [--branch=…]
//   yarn backlog check                 format, ids, dependencies (runs in the tests)
//
// The format is described at the top of BACKLOG.md. An item is ready when it is
// `todo`, every B- item before the first `;` in its deps is `done` or
// `dropped`, every D- decision there is marked **Decided** in ROADMAP §5, and
// every O- action there is ticked in "Waiting for the owner".
//
// --root=<dir> points at another checkout (used by the tests).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUSES = ['todo', 'doing', 'blocked', 'done', 'dropped', 'idea'];
const CLOSED = ['done', 'dropped'];
const ROLES = ['implementer', 'verifier', 'fixer'];
const TEMPLATES = '.claude/skills/orchestrate/templates';

class BacklogError extends Error {}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

const HEADING = /^### ([BI]-\d+) · (.+)$/;
const META = /^`([a-z]+)`(?: · (.*))?$/;

function parseMeta(line) {
  const m = META.exec(line ?? '');
  if (!m) return null;
  const fields = (m[2] ?? '').split(' · ');
  const field = (name) =>
    fields
      .find((f) => f.startsWith(`${name}: `))
      ?.slice(name.length + 2)
      .trim();
  return {
    status: m[1],
    size: /^[SML]\b/.exec(fields[0] ?? '')?.[0] ?? null,
    deps: field('deps') ?? '',
    branch: field('branch') ?? null,
  };
}

function parseBacklog(text) {
  const lines = text.split(/\r?\n/);
  const items = [];
  let phase = null;
  let item = null;
  lines.forEach((line, i) => {
    if (/^#{1,4} |^---$/.test(line)) item = null;
    const p = /^## Phase (\d+) · (.+)$/.exec(line);
    if (p) phase = { number: Number(p[1]), title: p[2] };
    else if (line.startsWith('## ')) phase = null;
    const h = HEADING.exec(line);
    if (h) {
      item = { id: h[1], title: h[2], phase, line: i + 1, body: [] };
      items.push(item);
    } else if (item && !item.meta && item.body.length === 0) {
      item.metaLine = i;
      item.meta = parseMeta(line);
      if (!item.meta) item.body.push(line);
    } else if (item) item.body.push(line);
  });
  for (const it of items) it.body = it.body.join('\n').trim();
  return { lines, items };
}

/** The ROADMAP decision register: id → whether it is marked **Decided**. */
function decisionsIn(roadmap) {
  return new Map(
    [...roadmap.matchAll(/^\| (D-\d+) \|(.*)$/gm)].map((m) => [
      m[1],
      m[2].includes('**Decided'),
    ])
  );
}

/** The "Waiting for the owner" list: id → whether it is ticked. */
function ownerActionsIn(text) {
  return new Map(
    [...text.matchAll(/^- \[([ x])\] \*\*(O-\d+)\*\*/gm)].map((m) => [
      m[2],
      m[1] === 'x',
    ])
  );
}

/** What an item waits for. Text after the first `;` is a note, not a dependency. */
function dependenciesOf(item, items) {
  const text = item.meta.deps.split(';')[0];
  const rest = /every other Phase (\d+) item/.exec(text);
  if (rest) {
    return items
      .filter((i) => i !== item && i.phase?.number === Number(rest[1]))
      .map((i) => i.id);
  }
  const ids = new Set();
  // "B-001 to B-008" means the items that exist in that range.
  const singles = text.replace(/B-(\d+) to B-(\d+)/g, (_all, from, to) => {
    for (const other of items) {
      const n = Number(other.id.slice(2));
      if (other.id.startsWith('B-') && n >= Number(from) && n <= Number(to))
        ids.add(other.id);
    }
    return '';
  });
  for (const [id] of singles.matchAll(/[BDIO]-\d+/g)) ids.add(id);
  return [...ids];
}

function load(root) {
  const file = join(root, 'BACKLOG.md');
  const text = readFileSync(file, 'utf8');
  const { lines, items } = parseBacklog(text);
  const ownerActions = ownerActionsIn(text);
  const decisions = decisionsIn(
    readFileSync(join(root, 'docs/ROADMAP.md'), 'utf8')
  );
  const byId = new Map(items.map((i) => [i.id, i]));
  const openDeps = (item) =>
    dependenciesOf(item, items).filter((id) => {
      if (id.startsWith('D-')) return !decisions.get(id);
      if (id.startsWith('O-')) return !ownerActions.get(id);
      return !CLOSED.includes(byId.get(id)?.meta?.status);
    });
  return { root, file, lines, items, byId, decisions, ownerActions, openDeps };
}

function find(backlog, id) {
  const item = backlog.byId.get((id ?? '').toUpperCase());
  if (!item) throw new BacklogError(`no item '${id ?? ''}' in BACKLOG.md.`);
  return item;
}

// ---------------------------------------------------------------------------
// Check
// ---------------------------------------------------------------------------

function problemsIn(backlog) {
  const { items, byId, decisions, ownerActions, openDeps } = backlog;
  const problems = [];
  const report = (item, text) =>
    problems.push(`BACKLOG.md:${item.line} ${item.id}: ${text}`);

  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.id)) report(item, 'this id is used twice');
    seen.add(item.id);
    if (!item.meta) {
      report(
        item,
        'the line below the title must be "`status` · size · deps: …"'
      );
      continue;
    }
    const { status, size } = item.meta;
    if (!STATUSES.includes(status))
      report(item, `unknown status '${status}'. Use: ${STATUSES.join(', ')}`);
    if (!size) report(item, 'size must be S, M or L');
    if (item.id.startsWith('I-')) {
      if (status !== 'idea' && status !== 'dropped')
        report(item, 'an idea is `idea` or `dropped`; promote it to a B- id');
      continue;
    }
    if (status === 'idea') report(item, 'only I- items can be ideas');
    if (!item.phase) report(item, 'must be inside a "## Phase N · …" section');
    if (!item.meta.deps) report(item, 'deps are missing (write "deps: —")');
    if (!/^Done when: /m.test(item.body)) report(item, 'has no "Done when:"');
    for (const id of dependenciesOf(item, items)) {
      if (!byId.has(id) && !decisions.has(id) && !ownerActions.has(id))
        report(item, `depends on ${id}, which does not exist`);
    }
    if (status === 'done') {
      const open = openDeps(item);
      if (open.length > 0)
        report(item, `is done but waits on ${open.join(', ')}`);
    }
  }

  // Cycles: depth-first, reporting the path once.
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === 'done' || !byId.get(id)?.meta) return;
    if (state.get(id) === 'open') {
      const loop = [...trail.slice(trail.indexOf(id)), id].join(' → ');
      problems.push(`BACKLOG.md: dependency cycle ${loop}`);
      return;
    }
    state.set(id, 'open');
    for (const dep of dependenciesOf(byId.get(id), items))
      visit(dep, [...trail, id]);
    state.set(id, 'done');
  };
  for (const { id } of items) visit(id, []);
  return problems;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

const oneLine = (item) => `${item.id} (${item.meta.size}) ${item.title}`;

const readyItems = (b) =>
  b.items.filter(
    (i) => i.meta?.status === 'todo' && b.openDeps(i).length === 0
  );

/** Items that only an action by the owner still holds back. */
const waitingForOwner = (b) =>
  b.items.filter((i) => {
    const open = i.meta?.status === 'todo' ? b.openDeps(i) : [];
    return open.length > 0 && open.every((id) => id.startsWith('O-'));
  });

function status(b) {
  const out = [];
  const phases = new Map();
  for (const i of b.items) {
    if (!i.phase || !i.meta) continue;
    const p = phases.get(i.phase.number) ?? { ...i.phase, done: 0, total: 0 };
    p.total++;
    if (CLOSED.includes(i.meta.status)) p.done++;
    phases.set(i.phase.number, p);
  }
  for (const p of phases.values())
    out.push(`Phase ${p.number} · ${p.title}: ${p.done}/${p.total}`);
  const group = (title, items, line) => {
    if (items.length > 0) out.push('', title, ...items.map(line));
  };
  const withStatus = (s) => b.items.filter((i) => i.meta?.status === s);
  group(
    'In flight:',
    withStatus('doing'),
    (i) => `  ${oneLine(i)}${i.meta.branch ? ` [${i.meta.branch}]` : ''}`
  );
  group('Blocked:', withStatus('blocked'), (i) => `  ${oneLine(i)}`);
  group('Can start now:', readyItems(b), (i) => `  ${oneLine(i)}`);
  group(
    'Waiting only for the owner:',
    waitingForOwner(b),
    (i) => `  ${b.openDeps(i).join(', ')} → ${oneLine(i)}`
  );
  return out.join('\n');
}

function next(b) {
  const ready = readyItems(b);
  if (ready.length > 0) return ready.map(oneLine).join('\n');
  const waiting = b.items.find((i) => i.meta?.status === 'todo');
  return waiting
    ? `Nothing can start. First in line: ${waiting.id}, waiting on ${b.openDeps(waiting).join(', ')}.`
    : 'Nothing left to do.';
}

function show(b, item) {
  const deps = dependenciesOf(item, b.items).map((id) => {
    if (id.startsWith('D-'))
      return `  ${id}: ${b.decisions.get(id) ? 'decided' : 'OPEN (ROADMAP §5)'}`;
    if (id.startsWith('O-'))
      return `  ${id}: ${b.ownerActions.get(id) ? 'done' : 'OPEN ("Waiting for the owner")'}`;
    const dep = b.byId.get(id);
    return `  ${id}: ${dep.meta.status}, ${dep.title}`;
  });
  return [
    `### ${item.id} · ${item.title}`,
    b.lines[item.metaLine],
    item.body,
    '',
    deps.length > 0
      ? ['Dependencies:', ...deps].join('\n')
      : 'No dependencies.',
  ].join('\n');
}

const branchFor = (item) =>
  `${item.id}-${item.title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 48)
    .replace(/-+$/, '');

function prompt(b, item, opts) {
  if (!ROLES.includes(opts.role))
    throw new BacklogError(`--role must be one of: ${ROLES.join(', ')}.`);
  const open = b.openDeps(item);
  if (opts.role === 'implementer' && open.length > 0)
    throw new BacklogError(`${item.id} still waits on ${open.join(', ')}.`);
  const values = {
    ID: item.id,
    TITLE: item.title,
    SIZE: item.meta.size,
    BRANCH: opts.branch ?? item.meta.branch ?? branchFor(item),
    ITEM: `### ${item.id} · ${item.title}\n${b.lines[item.metaLine]}\n${item.body}`,
  };
  return readFileSync(join(b.root, TEMPLATES, `${opts.role}.md`), 'utf8')
    .replace(/\{\{([A-Z]+)\}\}/g, (all, key) => values[key] ?? all)
    .trimEnd();
}

function set(b, item, status, opts) {
  if (!STATUSES.includes(status))
    throw new BacklogError(
      `unknown status '${status ?? ''}'. Use: ${STATUSES.join(', ')}.`
    );
  const open = b.openDeps(item);
  if (['doing', 'done'].includes(status) && open.length > 0)
    throw new BacklogError(`${item.id} still waits on ${open.join(', ')}.`);
  // Only the status and the branch change; size, deps and notes stay as written.
  const rest = b.lines[item.metaLine]
    .replace(/^`[a-z]+`/, '')
    .replace(/ · branch: [^·]*?(?= · |$)/, '');
  const branch = opts.branch ?? (status === 'doing' ? item.meta.branch : null);
  b.lines[item.metaLine] =
    `\`${status}\`${rest}${branch ? ` · branch: ${branch}` : ''}`;
  writeFileSync(b.file, b.lines.join('\n'));
  return `${item.id}: ${item.meta.status} → ${status}`;
}

// ---------------------------------------------------------------------------

function main(argv) {
  const opts = { root: fileURLToPath(new URL('..', import.meta.url)) };
  const args = [];
  for (const arg of argv) {
    const m = /^--(root|role|branch)=(.+)$/.exec(arg);
    if (m) opts[m[1]] = m[2];
    else if (arg.startsWith('--'))
      throw new BacklogError(`unknown option '${arg}'.`);
    else args.push(arg);
  }
  const [command = 'status', id, value] = args;
  const b = load(opts.root);
  switch (command) {
    case 'status':
      return status(b);
    case 'next':
      return next(b);
    case 'show':
      return show(b, find(b, id));
    case 'prompt':
      return prompt(b, find(b, id), opts);
    case 'set':
      return set(b, find(b, id), value, opts);
    case 'check': {
      const problems = problemsIn(b);
      if (problems.length > 0) throw new BacklogError(problems.join('\n'));
      return `backlog: ${b.items.length} entries, no problems.`;
    }
    default:
      throw new BacklogError(
        `unknown command '${command}'. Use: status, next, show, prompt, set, check.`
      );
  }
}

try {
  console.log(main(process.argv.slice(2)));
} catch (err) {
  if (!(err instanceof BacklogError)) throw err;
  console.error(`backlog: ${err.message}`);
  process.exitCode = 1;
}
