import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/commits.mjs as `pnpm verify` runs it, and as a real `git push` runs it through
 * .githooks/pre-push. Each test has a repository with a copy of both, whose check starts at
 * the first commit there. Which addresses are allowed is in commits.test.ts.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const COPIED = [
  '.githooks/pre-push',
  'scripts/commits.mjs',
  'scripts/commits-rules.mjs',
  'scripts/leaks-rules.mjs',
  'scripts/record-claude-sessions.mjs',
];
const RULES = path.join('scripts', 'commits-rules.mjs');
const GOOD = 'noreply@anthropic.com';
const BAD = 'someone@example.com';

let base: string;
let root: string;
let start: string;

/** Runs in `cwd`, without the settings of this computer and of a hook that runs the tests. */
function run(command: string, args: string[], cwd = root, input?: string) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
  );
  return spawnSync(command, args, {
    cwd,
    input,
    encoding: 'utf8',
    env: {
      ...env,
      GIT_CONFIG_GLOBAL: path.join(base, 'no-settings'),
      GIT_CONFIG_NOSYSTEM: '1',
    },
  });
}
function git(...args: string[]) {
  const r = run('git', args);
  expect(r.status, `git ${args.join(' ')}: ${r.stderr}`).toBe(0);
  return r.stdout.trim();
}

/** A new commit, and its hash. */
function commit({ author = GOOD, committer = GOOD, message = 'A change' }) {
  git(
    ...['-c', `user.email=${committer}`, 'commit', '--quiet', '--allow-empty'],
    ...[`--author=A <${author}>`, '-m', message]
  );
  return git('rev-parse', 'HEAD');
}

const check = (cwd = root) =>
  run(process.execPath, [path.join('scripts', 'commits.mjs')], cwd);
const push = (...args: string[]) => run('git', ['push', 'origin', ...args]);
const published = () => git('ls-remote', 'origin');

function setRules(change: (text: string) => string) {
  const file = path.join(root, RULES);
  const before = fs.readFileSync(file, 'utf8');
  const after = change(before);
  expect(after).not.toBe(before);
  fs.writeFileSync(file, after);
}

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'commits-'));
  root = path.join(base, 'work');
  // Git for Windows cannot read the NUL device as its settings.
  fs.writeFileSync(path.join(base, 'no-settings'), '');
  for (const file of COPIED) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, file), path.join(root, file));
  }
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'C');
  const remote = path.join(base, 'remote.git');
  git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  git('remote', 'add', 'origin', remote);
  // What was there before the check began does not count.
  commit({ author: BAD, committer: BAD, message: `Old ${BAD}` });
  start = commit({});
  // The exceptions are of commits that are not in this repository.
  setRules((text) =>
    text
      .replace(/(START = ')\w{40}/, `$1${start}`)
      .replace(/(EXCEPTIONS = )\[[^]*?\];/, '$1[];')
  );
  git('push', '--quiet', 'origin', 'main');
  git('config', 'core.hooksPath', '.githooks');
});
afterEach(() => {
  fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 });
});

const PLACES: Array<[string, Parameters<typeof commit>[0]]> = [
  ['author', { author: BAD }],
  ['committer', { committer: BAD }],
  ['message', { message: `A change\n\nCo-authored-by: S <${BAD}>` }],
];

describe('an address that is not allowed', () => {
  it.each(PLACES)('as the %s fails the step of verify', (place, what) => {
    const hash = commit(what);
    commit({});
    const r = check();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`✗ ${hash}  ${place}  (A change)\n`);
    expect(r.stderr).toContain('git commit --amend');
    expect(r.stderr.match(/✗/g)).toHaveLength(1);
    expect(r.stdout + r.stderr).not.toMatch(/someone|example/);
  });

  it.each(PLACES)('as the %s stops a push', (place, what) => {
    const before = published();
    const hash = commit(what);
    const r = push('main');
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(`✗ ${hash}  ${place}`);
    expect(r.stdout + r.stderr).not.toMatch(/someone|example/);
    expect(published()).toBe(before);
  });

  it('is found in a commit that a merge brings, and in the merge', () => {
    git('switch', '--quiet', '-c', 'side');
    const side = commit({ author: BAD });
    git('switch', '--quiet', 'main');
    commit({});
    git(
      ...['-c', `user.email=${BAD}`, 'merge', '--quiet', '--no-ff', 'side'],
      ...['-m', 'Merge']
    );
    const r = check();
    expect(r.stderr).toContain(`✗ ${side}  author`);
    expect(r.stderr).toContain(
      `✗ ${git('rev-parse', 'HEAD')}  author, committer`
    );
  });

  it('is found behind a .mailmap and a replaced commit', () => {
    fs.writeFileSync(path.join(root, '.mailmap'), `A <${GOOD}> <${BAD}>\n`);
    const bad = commit({ author: BAD });
    git('replace', bad, start);
    expect(check().stderr).toContain(`✗ ${bad}  author`);
  });

  it('says for a commit of GitHub that a setting there is the reason', () => {
    commit({ author: BAD, committer: 'noreply@github.com' });
    expect(check().stderr).toContain('Keep my email addresses private');
  });
});

describe('a push', () => {
  it('goes through when every address is allowed', () => {
    commit({ message: `A change\n\nCo-authored-by: C <${GOOD}>` });
    const r = push('main');
    expect(r.status, r.stderr).toBe(0);
    expect(published()).toContain(git('rev-parse', 'HEAD'));
  });

  it('is stopped for a new branch that is not checked out, and for a tag', () => {
    git('switch', '--quiet', '-c', 'side');
    const bad = commit({ author: BAD });
    git('-c', `user.email=${GOOD}`, 'tag', '-a', 'v1', '-m', 'One');
    git('switch', '--quiet', 'main');
    for (const ref of ['side', 'v1']) {
      const r = push(ref);
      expect(r.status, ref).not.toBe(0);
      expect(r.stderr, ref).toContain(`✗ ${bad}  author`);
    }
    // What is checked out has nothing to do with it.
    expect(push('main').status).toBe(0);
  });

  it.each([
    ['tagger', BAD, 'One'],
    ['message', GOOD, `One, by ${BAD}`],
  ])('is stopped for a tag with an address as its %s', (place, mail, text) => {
    git('-c', `user.email=${mail}`, 'tag', '-a', 'v1', '-m', text);
    // One that points to the first is not better.
    git('-c', `user.email=${GOOD}`, 'tag', '-a', 'v2', '-m', 'Two', 'v1');
    const bad = git('rev-parse', 'v1');
    for (const ref of ['v1', 'v2']) {
      const r = push(ref);
      expect(r.status, ref).not.toBe(0);
      expect(r.stderr, ref).toContain(`✗ ${bad}  a tag: ${place}\n`);
      expect(r.stderr, ref).toContain('git tag -d');
      expect(r.stdout + r.stderr, ref).not.toMatch(/someone|example/);
    }
    // Only a push looks at tags.
    expect(check().status).toBe(0);
  });

  it('goes through for a tag with allowed addresses, and for a light one', () => {
    git('-c', `user.email=${GOOD}`, 'tag', '-a', 'v1', '-m', `By ${GOOD}`);
    git('tag', 'light');
    const r = push('v1', 'light');
    expect(r.status, r.stderr).toBe(0);
    expect(published()).toContain('refs/tags/v1');
  });

  it('looks only at what it would publish, and not at a deletion', () => {
    git('switch', '--quiet', '-c', 'side');
    const old = commit({ author: BAD });
    git('push', '--quiet', '--no-verify', 'origin', 'side');
    commit({});
    const r = push('side');
    expect(r.status, r.stderr).toBe(0);
    // The step of verify still says it.
    expect(check().stderr).toContain(`✗ ${old}  author`);
    expect(push('--delete', 'side').status).toBe(0);
  });
});

describe('an exception', () => {
  const except = (hash: string) =>
    setRules((text) =>
      text.replace(
        'EXCEPTIONS = []',
        `EXCEPTIONS = [{ commit: '${hash}', reason: 'x' }]`
      )
    );

  it('lets one commit through', () => {
    except(commit({ author: BAD }));
    expect(check().status).toBe(0);
    const other = commit({ author: BAD });
    const r = check();
    expect(r.stderr).toContain(`✗ ${other}  author`);
    expect(r.stderr.match(/✗/g)).toHaveLength(1);
  });

  it('that nothing needs is a finding, but not for a push', () => {
    const good = commit({});
    except(good);
    const r = check();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`✗ ${good}  an exception that nothing needs`);
    expect(push('main').status).toBe(0);
  });
});

describe('without the history that it needs', () => {
  /** A clone of what is published, with the scripts of this test. */
  function clone(...options: string[]) {
    const target = path.join(base, 'clone');
    const url = `file://${path.join(base, 'remote.git').replaceAll('\\', '/')}`;
    git('clone', '--quiet', ...options, url, target);
    fs.cpSync(path.join(root, 'scripts'), path.join(target, 'scripts'), {
      recursive: true,
    });
    return target;
  }

  it('a shallow clone fails, and passes after the command that it names', () => {
    commit({});
    commit({});
    git('push', '--quiet', 'origin', 'main');
    const shallow = clone('--depth=1');
    const r = check(shallow);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    const command = /git (fetch --unshallow origin)$/m.exec(r.stderr)?.[1];
    expect(command).toBeDefined();
    expect(run('git', command!.split(' '), shallow).status).toBe(0);
    expect(check(shallow).stdout).toContain('commits: 2 since');
  });

  // The start is there, and commits of the branch behind the merge are not.
  it('a clone that was cut off in a merged branch fails', () => {
    git('switch', '--quiet', '-c', 'side');
    commit({ author: BAD });
    commit({});
    commit({});
    git('switch', '--quiet', 'main');
    git(
      ...['-c', `user.email=${GOOD}`, 'merge', '--quiet', '--no-ff', 'side'],
      ...['-m', 'Merge']
    );
    git('push', '--quiet', '--no-verify', 'origin', 'main');
    const cut = clone('--depth=2');
    expect(run('git', ['cat-file', '-e', start], cut).status).toBe(0);
    expect(check(cut).status).toBe(2);
  });

  it('a clone of something else fails, and a push from it too', () => {
    setRules((text) => text.replace(start, 'a'.repeat(40)));
    const r = check();
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/git fetch origin main$/m);
    commit({});
    expect(push('main').status).not.toBe(0);
  });

  it('never says the web address of a push, which can have a token', () => {
    setRules((text) => text.replace(start, 'a'.repeat(40)));
    const url = 'https://x:made-up@host.invalid/r.git';
    const r = run(
      process.execPath,
      ['scripts/commits.mjs', `--pre-push=${url}`],
      root,
      `refs/heads/main ${start} refs/heads/main ${'0'.repeat(40)}\n`
    );
    expect(r.status).toBe(2);
    expect(r.stderr).not.toContain('made-up');
  });
});

it('refuses an argument that it does not know', () => {
  const args = ['scripts/commits.mjs', '--start=x'];
  expect(run(process.execPath, args)).toMatchObject({ status: 2 });
});

// Git on Linux skips a hook that is not executable, with only a hint.
it('the hook is executable, and has the line ends of a shell', () => {
  const inGit = spawnSync('git', ['ls-files', '-s', '.githooks/pre-push'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  expect(inGit.stdout).toMatch(/^100755 /);
  const text = fs.readFileSync(
    path.join(REPO_ROOT, '.githooks/pre-push'),
    'utf8'
  );
  expect(text).toMatch(/^#!\/bin\/sh\n/);
  expect(text).not.toContain('\r');
});
