import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/backlog.mjs. Agents act on what it prints, so a wrong "can start now"
 * or a mangled line in BACKLOG.md costs a whole session.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'backlog.mjs');
const TEMPLATES = '.claude/skills/orchestrate/templates';

const ROADMAP = `| ID | Decision | Rec. | Blocks |
|----|----------|------|--------|
| D-01 | One | **Decided 2026-12-21:** yes | — |
| D-02 | Two | Maybe | B-004 |
`;

const BACKLOG = `# Backlog

### B-NNN · The format example is not an item

## Phase 0 · Groundwork

### B-001 · Finished thing
\`done\` · S · deps: —
Why.
Done when: it is.

### B-002 · Ready thing
\`todo\` · M · deps: B-001, D-01; decides D-02
Why it matters.
Done when: it works.

### B-003 · Waits for an item
\`todo\` · S · deps: B-002
Done when: later.

### B-004 · Waits for a decision
\`todo\` · S · deps: B-001, D-02
Done when: decided.

### B-005 · Close the phase
\`todo\` · S · deps: B-001 to B-004
Done when: all of it.

---

## Ideas (not accepted yet)

### I-01 · An idea
\`idea\` · M
Someday.
`;

let root: string;

function backlog(...args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, `--root=${root}`, ...args], {
    encoding: 'utf8',
  });
}

const write = (text: string) =>
  fs.writeFileSync(path.join(root, 'BACKLOG.md'), text);
const read = () => fs.readFileSync(path.join(root, 'BACKLOG.md'), 'utf8');

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backlog-'));
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs', 'ROADMAP.md'), ROADMAP);
  fs.cpSync(path.join(REPO_ROOT, TEMPLATES), path.join(root, TEMPLATES), {
    recursive: true,
  });
  write(BACKLOG);
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the real BACKLOG.md', () => {
  it('has no format, id or dependency problems', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'check'], {
      encoding: 'utf8',
    });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});

describe('yarn backlog next', () => {
  it('lists only items whose dependencies and decisions are settled', () => {
    expect(backlog('next').stdout.trim()).toBe('B-002 (M) Ready thing');
  });

  it('says what is in the way when nothing can start', () => {
    write(BACKLOG.replace('`todo` · M', '`doing` · M'));
    expect(backlog('next').stdout).toContain('B-003, waiting on B-002');
  });
});

describe('an action by the owner', () => {
  const withOwner = (box: string) =>
    BACKLOG.replace(
      '## Phase 0',
      `## Waiting for the owner\n\n- [${box}] **O-1** · Ask first.\n\n## Phase 0`
    ).replace('deps: B-001, D-01; decides D-02', 'deps: B-001, O-1');

  it('holds the item back and is named as the only thing missing', () => {
    write(withOwner(' '));
    expect(backlog('next').stdout).not.toContain('(M)');
    expect(backlog('status').stdout).toContain(
      'Waiting only for the owner:\n  O-1 → B-002 (M) Ready thing'
    );
    expect(backlog('set', 'B-002', 'doing').stderr).toContain('waits on O-1');
    expect(backlog('show', 'B-002').stdout).toContain('O-1: OPEN');
  });

  it('releases the item once it is ticked', () => {
    write(withOwner('x'));
    expect(backlog('next').stdout.trim()).toBe('B-002 (M) Ready thing');
    expect(backlog('status').stdout).not.toContain('Waiting only');
  });
});

describe('yarn backlog set', () => {
  it('changes one line and leaves the rest of the file alone', () => {
    expect(backlog('set', 'B-002', 'doing', '--branch=b-002-x').status).toBe(0);
    expect(read()).toBe(
      BACKLOG.replace(
        '`todo` · M · deps: B-001, D-01; decides D-02',
        '`doing` · M · deps: B-001, D-01; decides D-02 · branch: b-002-x'
      )
    );
    backlog('set', 'B-002', 'done');
    expect(read()).toBe(BACKLOG.replace('`todo` · M', '`done` · M'));
  });

  it('refuses to start or finish an item that still waits', () => {
    const r = backlog('set', 'B-003', 'doing');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('waits on B-002');
    expect(read()).toBe(BACKLOG);
  });

  it('refuses an unknown status or item', () => {
    expect(backlog('set', 'B-002', 'finished').stderr).toContain('unknown');
    expect(backlog('set', 'B-999', 'done').stderr).toContain('B-999');
    expect(read()).toBe(BACKLOG);
  });
});

describe('yarn backlog prompt', () => {
  it.each(['implementer', 'verifier', 'fixer'])(
    'fills the %s template with the item and a branch',
    (role) => {
      const r = backlog('prompt', 'B-002', `--role=${role}`);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toContain('Why it matters.');
      expect(r.stdout).toContain('b-002-ready-thing');
      expect(r.stdout).not.toMatch(/\{\{/);
    }
  );

  it('does not hand out an item that still waits', () => {
    const r = backlog('prompt', 'B-004', '--role=implementer');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('waits on D-02');
  });
});

describe('yarn backlog check', () => {
  it.each([
    ['an unknown status', '`todo` · M', '`wip` · M', 'unknown status'],
    ['a missing size', '`todo` · M · ', '`todo` · ', 'size must be'],
    ['a dependency that does not exist', 'B-001, D-01', 'B-777', 'B-777'],
    ['a decision that does not exist', 'B-001, D-01', 'D-77', 'D-77'],
    ['an owner action that does not exist', 'B-001, D-01', 'O-77', 'O-77'],
    ['a duplicate id', '### B-003 ', '### B-002 ', 'used twice'],
    ['a missing "Done when"', 'Done when: it works.', '', 'Done when'],
    [
      'done before its dependency',
      '`todo` · S · deps: B-002',
      '`done` · S · deps: B-002',
      'waits on B-002',
    ],
    ['a dependency cycle', 'deps: B-001, D-01', 'deps: B-003', 'cycle'],
  ])('reports %s', (_name, from, to, message) => {
    expect(BACKLOG).toContain(from);
    write(BACKLOG.replace(from, to));
    const r = backlog('check');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(message);
  });

  it('accepts a sound file', () => {
    expect(backlog('check').stderr).toBe('');
  });
});
