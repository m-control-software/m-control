// `pnpm commits`: no commit since the check began has a mail address of a person in it, as
// its author, as its committer or in its message. This repository is public, and a push
// cannot be taken back.
//
//   node scripts/commits.mjs                      what is checked out, for `pnpm verify`
//   node scripts/commits.mjs --pre-push=<remote>  what a push would publish. The hook
//                                                 .githooks/pre-push runs it, and Git
//                                                 writes the refs to stdin
//
// Exit codes: 0 nothing found, 1 a finding, 2 the check could not run, which includes a
// clone without the history that it needs. It never fetches by itself.
//
// Which addresses are allowed, where the check starts and the exceptions are in
// scripts/commits-rules.mjs. The output of CI is public too, so a finding never shows an
// address or a part of one. On a pull request, CI checks out a merge that GitHub made: its
// author is the address that a merge of this pull request would get, so it counts.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { check, START, subjectOf } from './commits-rules.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

function cannotRun(message) {
  console.error(`commits: ${message}`);
  process.exit(2);
}

function git(...args) {
  return spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    // The commits as they are published, and only what is here already.
    env: {
      ...process.env,
      GIT_NO_REPLACE_OBJECTS: '1',
      GIT_NO_LAZY_FETCH: '1',
    },
  });
}

function output(...args) {
  const r = git(...args);
  if (r.status !== 0)
    cannotRun(`git ${args[0]} failed: ${r.error?.message ?? r.stderr.trim()}`);
  return r.stdout;
}

const isHere = (commit) =>
  git('cat-file', '-e', `${commit}^{commit}`).status === 0;

/** Ends the run with the command that gets what is missing. */
function historyIsMissing(remote) {
  // A push can also name a web address, and that can have a token in it.
  const from = /^[\w-][\w.-]*$/.test(remote) ? remote : 'origin';
  const isShallow =
    output('rev-parse', '--is-shallow-repository').trim() === 'true';
  cannotRun(
    `this clone does not have every commit since the check began (${START.slice(0, 7)}), so nothing was checked. Get them with: git fetch ${isShallow ? `--unshallow ${from}` : `${from} main`}`
  );
}

/** What `git log` finds for these arguments. */
function commitsOf(range, remote) {
  if (!isHere(START)) historyIsMissing(remote);
  const fields = output(
    'log',
    '-z',
    '--no-show-signature',
    '--encoding=UTF-8',
    '--format=tformat:%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B',
    ...range,
    '--'
  ).split('\0');
  const commits = [];
  for (let i = 0; i + 5 < fields.length; i += 6) {
    const [hash, an, ae, cn, ce, message] = fields.slice(i, i + 6);
    commits.push({
      hash,
      author: { name: an, mail: ae },
      committer: { name: cn, mail: ce },
      message,
    });
  }
  // Where a shallow clone was cut off, Git says that a commit has no parents.
  if (output('rev-parse', '--is-shallow-repository').trim() === 'true') {
    const file = output('rev-parse', '--git-path', 'shallow').trim();
    const cut = new Set(readFileSync(resolve(root, file), 'utf8').split('\n'));
    if (commits.some(({ hash }) => cut.has(hash))) historyIsMissing(remote);
  }
  return commits;
}

/**
 * What the remote does not have yet. Git writes `<local ref> <local hash> <remote ref>
 * <remote hash>` for each ref of a push.
 */
async function commitsOfPush(remote) {
  const refs = (await text(process.stdin))
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(' '));
  const isNone = (hash) => /^0+$/.test(hash);
  // One that is deleted has no commit.
  const pushed = refs.map(([, local]) => local).filter((h) => !isNone(h));
  if (pushed.length === 0) return [];
  return commitsOf([...pushed, '--not', START, `--remotes=${remote}`], remote);
}

const WHO = {
  github:
    'GitHub made it with the address of your account. Turn on "Keep my email addresses private" at https://github.com/settings/emails, then push again.',
  person:
    'Your address without a mailbox is at https://github.com/settings/emails. Set it with `git config user.email <address>`, then for the last commit: git commit --amend --reset-author --no-edit',
};
const MESSAGE =
  'Take the address out of the message, or write the one without a mailbox. For the last commit: git commit --amend';

function report({ hash, message, committer, places }) {
  const subject = subjectOf(message);
  console.error(
    `✗ ${hash}  ${places.join(', ')}${subject && `  (${subject})`}`
  );
  if (places.includes('author') || places.includes('committer')) {
    const isGitHub = committer.mail === 'noreply@github.com';
    console.error(`    ${isGitHub ? WHO.github : WHO.person}`);
  }
  if (places.includes('message')) console.error(`    ${MESSAGE}`);
}

const [arg, ...more] = process.argv.slice(2);
const remote = /^--pre-push=(.+)$/s.exec(arg ?? '')?.[1];
if (more.length > 0 || (arg !== undefined && !remote))
  cannotRun('unknown argument. Use none, or --pre-push=<remote>.');

const commits = remote
  ? await commitsOfPush(remote)
  : commitsOf([`${START}..HEAD`], 'origin');
const { wrong, unused } = check(commits);
for (const commit of wrong) report(commit);
// A push has only some of the commits, so it cannot say that nothing needs an exception.
const stale = remote ? [] : unused;
for (const { commit } of stale) {
  console.error(`✗ ${commit}  an exception that nothing needs`);
  console.error('    Remove it from EXCEPTIONS in scripts/commits-rules.mjs.');
}
const count = wrong.length + stale.length;
if (count > 0) {
  console.error(
    `\ncommits: ${count} ${count === 1 ? 'finding' : 'findings'}. An older commit: git rebase --interactive, with \`edit\` for it. One that is in main already cannot be changed: add its full hash and the reason to EXCEPTIONS in scripts/commits-rules.mjs.`
  );
  process.exit(1);
}
console.log(
  `commits: ${commits.length} ${remote ? 'to push' : 'since the check began'}, no mail address of a person in them`
);
