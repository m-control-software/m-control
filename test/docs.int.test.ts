import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Agents follow the paths the docs give them. A moved file with a stale link
 * sends them to read something that no longer exists, or worse, to recreate
 * it. These checks keep the docs' references pointing at real files.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist']);

/** Top-level directories whose paths, when quoted in agent docs, must exist. */
const ROOTED = [
  'packages/',
  'apps/',
  'tools/',
  'templates/',
  'docs/',
  'scripts/',
  'test/',
  'test-support/',
  '.claude/',
  '.github/',
  '.cursor/',
];

/** Personal, git-ignored files the docs mention but the repo never contains. */
const PERSONAL = new Set(['.claude/settings.local.json']);

function markdownFiles(dir = REPO_ROOT): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownFiles(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/** Fenced blocks and inline code hold examples, not links. */
function withoutCode(text: string): string {
  return text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
}

/** Tracked and new files, from git: a worktree inside the repo is not ours. */
const repoFiles = spawnSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: REPO_ROOT, encoding: 'utf8' }
)
  .stdout.split('\0')
  .filter((f) => f !== '' && fs.existsSync(path.join(REPO_ROOT, f)));

/** Guides of a single folder, such as packages/core/AGENTS.md. */
const nestedGuides = repoFiles.filter((f) => f.endsWith('/AGENTS.md'));

const read = (rel: string) =>
  fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8');

describe('markdown links', () => {
  it.each(markdownFiles().map((f) => [path.relative(REPO_ROOT, f), f]))(
    '%s: relative links resolve',
    (_rel, file) => {
      const text = withoutCode(fs.readFileSync(file, 'utf-8'));
      const broken: string[] = [];
      for (const [, target] of text.matchAll(
        /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
      )) {
        if (/^[a-z]+:/i.test(target) || target.startsWith('#')) continue;
        const resolved = path.resolve(path.dirname(file), target.split('#')[0]);
        if (!fs.existsSync(resolved)) broken.push(target);
      }
      expect(broken).toEqual([]);
    }
  );
});

describe('paths quoted in agent instructions', () => {
  const agentDocs = [
    'AGENTS.md',
    ...nestedGuides,
    'CLAUDE.md',
    'REVIEW.md',
    '.cursor/rules/m-control.mdc',
    '.github/copilot-instructions.md',
    ...fs
      .readdirSync(path.join(REPO_ROOT, '.claude/skills'), {
        recursive: true,
        encoding: 'utf-8',
      })
      .filter((f) => f.endsWith('.md'))
      .map((f) => path.join('.claude/skills', f)),
  ].filter((f) => fs.existsSync(path.join(REPO_ROOT, f)));

  it.each(agentDocs)('%s', (doc) => {
    const text = fs.readFileSync(path.join(REPO_ROOT, doc), 'utf-8');
    const missing = [...text.matchAll(/`([^`\s]+)`/g)]
      .map(([, p]) => p)
      .filter(
        (p) =>
          ROOTED.some((r) => p.startsWith(r)) &&
          !/[<>*{}$…]/.test(p) &&
          !PERSONAL.has(p) &&
          // Build outputs exist only after `pnpm build`, which runs after tests.
          !/(^|\/)dist(\/|$)/.test(p)
      )
      .map((p) => p.replace(/[:.,]+$/, '').replace(/:\d+$/, ''))
      .filter((p) => !fs.existsSync(path.join(REPO_ROOT, p)));
    expect([...new Set(missing)]).toEqual([]);
  });
});

describe('nested agent guides', () => {
  it('exist', () => {
    expect(nestedGuides).toContain('packages/core/AGENTS.md');
  });

  // With a CLAUDE.md above it, Claude Code does not read an AGENTS.md by itself.
  it.each(nestedGuides)('%s has a CLAUDE.md that imports it', (guide) => {
    const file = path.posix.join(path.posix.dirname(guide), 'CLAUDE.md');
    expect(repoFiles).toContain(file);
    expect(read(file).trim()).toBe('@AGENTS.md');
  });

  // For the assistants that load only the root guide.
  it.each(nestedGuides)('%s is named in the root guide', (guide) => {
    expect(read('AGENTS.md')).toContain(`\`${guide}\``);
  });
});

/**
 * Docs, skills and code send a reader to a section by its name, such as
 * `AGENTS.md` -> "Commands". A heading that is renamed leaves them behind. Only a
 * name in quotes right after the path of the file is seen, in the forms below.
 */
describe('sections named in quotes after the path of a Markdown file', () => {
  // Records of what was true when they were written.
  const HISTORY = /^(CHANGELOG|BACKLOG)\.md$|^docs\/(adr|archive)\//;
  const files = repoFiles.filter(
    (f) => /\.(md|mdc|ya?ml|[cm]?js|ts|ps1|sh|py)$/.test(f) && !HISTORY.test(f)
  );

  /**
   * `x.md` -> "A", `x.md` ("A", "B"), `x.md`, "A" and x.md "A", as
   * [path, section]. Without an arrow it can also be ordinary text in quotes. So
   * there a name counts only when it starts with a capital letter or a digit, as
   * our headings do.
   */
  function references(text: string): Array<[string, string]> {
    // A reference can go on in the next line, also of a comment or a quote.
    const flat = text.replace(/\s*\n[ \t]*(\/\/|\*|#|>)?[ \t]*/g, ' ');
    const found = flat.matchAll(
      /([\w./-]+\.md)[`)]*( ?(?:→|->) ?| \(|, | )("[^"]+"(?:(?:,| and|, and) "[^"]+")*)/g
    );
    return [...found].flatMap(([, doc, link, names]) =>
      [...names.matchAll(/"([^"]+)"/g)]
        .map(([, name]): [string, string] => [doc, name])
        .filter(([, name]) => /→|->/.test(link) || /^[`'*]*[A-Z\d]/.test(name))
    );
  }

  function headings(doc: string): string[] {
    return [...doc.matchAll(/^#+ (.+?)\s*$/gm)].map(([, title]) => title);
  }

  /** The file next to `from`, else in the nearest folder above it. */
  function find(doc: string, from: string): string | undefined {
    for (let dir = path.posix.dirname(from); ; dir = path.posix.dirname(dir)) {
      const target = path.join(REPO_ROOT, dir, doc);
      if (fs.existsSync(target)) return target;
      if (dir === '.') return undefined;
    }
  }

  it('are found in each of these forms', () => {
    expect(
      references(
        '(`AGENTS.md` →\n  "A b"), [x](../AGENTS.md) → "C"\n// AGENTS.md ->\n// "D"\n`docs/x.md` ("E", "F") `y.md`, "G" # z.md\n# "1. H"'
      )
    ).toEqual([
      ['AGENTS.md', 'A b'],
      ['../AGENTS.md', 'C'],
      ['AGENTS.md', 'D'],
      ['docs/x.md', 'E'],
      ['docs/x.md', 'F'],
      ['y.md', 'G'],
      ['z.md', '1. H'],
    ]);
  });

  it('are not ordinary text in quotes', () => {
    expect(
      references(
        '`README.md` ("the short version"), `x.md`, "not this", x.md "nor this"'
      )
    ).toEqual([]);
  });

  it('are looked up next to the file first, and in the root last', () => {
    const tool = 'tools/agents/agent-status';
    const rel = (doc: string, from: string) =>
      path.relative(REPO_ROOT, find(doc, from) ?? '').replace(/\\/g, '/');
    expect(rel('README.md', `${tool}/index.js`)).toBe(`${tool}/README.md`);
    expect(rel('README.md', `${tool}/lib/x.js`)).toBe(`${tool}/README.md`);
    expect(rel('QUICKSTART.md', `${tool}/index.js`)).toBe('QUICKSTART.md');
    expect(find('no-such-file.md', `${tool}/index.js`)).toBeUndefined();
  });

  it('are headings of that file', () => {
    const broken: string[] = [];
    let checked = 0;
    for (const file of files) {
      // This file holds the examples above.
      if (file === 'test/docs.int.test.ts') continue;
      for (const [doc, name] of references(read(file))) {
        checked++;
        const target = find(doc, file);
        const known = target
          ? headings(fs.readFileSync(target, 'utf-8')).includes(name)
          : false;
        if (!known) broken.push(`${file}: ${doc} → "${name}"`);
      }
    }
    expect(checked).toBeGreaterThan(10);
    expect(broken).toEqual([]);
  });
});

describe('project skills', () => {
  const skillsDir = path.join(REPO_ROOT, '.claude/skills');
  const skills = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  it('exist', () => {
    expect(skills.length).toBeGreaterThan(0);
  });

  it.each(skills)('%s has frontmatter naming it, and a description', (name) => {
    const file = path.join(skillsDir, name, 'SKILL.md');
    expect(fs.existsSync(file), file).toBe(true);
    const text = fs.readFileSync(file, 'utf-8');
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text);
    expect(
      frontmatter,
      'SKILL.md must start with --- frontmatter ---'
    ).not.toBeNull();
    const fields = Object.fromEntries(
      frontmatter![1]
        .split('\n')
        .map((l) => /^(\w+):\s*(.*)$/.exec(l))
        .filter((m): m is RegExpExecArray => m !== null)
        .map((m) => [m[1], m[2]])
    );
    expect(fields.name).toBe(name);
    expect((fields.description ?? '').length).toBeGreaterThan(40);
  });

  it('are all indexed in AGENTS.md', () => {
    const agents = read('AGENTS.md');
    expect(skills.filter((s) => !agents.includes(`\`${s}\``))).toEqual([]);
  });
});

describe('module aliases', () => {
  it('vitest.config.ts and tsconfig.json map the same aliases', () => {
    const vitest = fs.readFileSync(
      path.join(REPO_ROOT, 'vitest.config.ts'),
      'utf-8'
    );
    const tsconfig = fs.readFileSync(
      path.join(REPO_ROOT, 'tsconfig.json'),
      'utf-8'
    );
    const aliasKeys = (text: string) =>
      [...text.matchAll(/'(@m-control\/[a-z-]+)'|"(@m-control\/[a-z-]+)"/g)]
        .map((m) => m[1] ?? m[2])
        .sort();
    expect(aliasKeys(vitest)).toEqual(aliasKeys(tsconfig));
    expect(aliasKeys(vitest).length).toBeGreaterThan(0);
  });
});
