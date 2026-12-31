import * as path from 'path';
import { pathToFileURL } from 'url';
import { describe, expect, it } from 'vitest';

/** scripts/commits-rules.mjs: which mail addresses can be in a commit. */

interface Commit {
  author: { name: string; mail: string };
  committer: { name: string; mail: string };
  message: string;
}

describe('scripts/commits-rules.mjs', async () => {
  const { EXCEPTIONS, placesIn, START, subjectOf } = (await import(
    pathToFileURL(path.resolve(__dirname, '../scripts/commits-rules.mjs')).href
  )) as {
    EXCEPTIONS: Array<{ commit: string; reason: string }>;
    START: string;
    placesIn: (commit: Commit) => string[];
    subjectOf: (message: string) => string;
  };

  const claude = { name: 'Claude', mail: 'noreply@anthropic.com' };
  const places = (change: Partial<Commit>) =>
    placesIn({ author: claude, committer: claude, message: 'x', ...change });
  const ofAuthor = (mail: string) => places({ author: { name: 'A', mail } });

  // From parts, or `pnpm leaks` finds it.
  const dependabot = ['support', 'github.com'].join('@');
  const atAnthropic = (name: string) => [name, 'anthropic.com'].join('@');

  it.each([
    'noreply@anthropic.com',
    'NoReply@GitHub.com',
    dependabot,
    '123+someone@users.noreply.github.com',
    '49699333+dependabot[bot]@users.noreply.github.com',
  ])('allows %s in every place', (mail) => {
    expect(
      places({
        author: { name: 'A', mail },
        committer: { name: 'A', mail },
        message: `x\n\nBy ${mail}.\nSigned-off-by: A <${mail}>\n`,
      })
    ).toEqual([]);
  });

  it.each([
    '',
    'someone',
    't@localhost',
    'someone@example.com',
    'noreply@example.com',
    atAnthropic('x.noreply'),
    atAnthropic('someone'),
    'noreply@mail.anthropic.com',
    'noreply@anthropic.com.example.com',
    'a@users.noreply.github.com.example.com',
    'a@x.users.noreply.github.com',
    'a@example.com@users.noreply.github.com',
    'a%40example.com@users.noreply.github.com',
    '@users.noreply.github.com',
    'noreply@anthropic.com a@example.com',
  ])('refuses "%s" as an author, a committer and in a trailer', (mail) => {
    expect(ofAuthor(mail)).toEqual(['author']);
    expect(places({ committer: { name: 'A', mail } })).toEqual(['committer']);
    expect(places({ message: `x\n\nCo-authored-by: A <${mail}>` })).toEqual([
      'message',
    ]);
  });

  it('refuses an address that is the name of an author', () => {
    const author = { name: 'someone@example.com', mail: claude.mail };
    expect(places({ author })).toEqual(['author']);
  });

  it.each([
    'Write to someone@example.com.',
    'A change\n\nReviewed-by: someone@example.com',
    'A change\n\nCc: A <a@localhost>, B <noreply@github.com>',
    'https://x.example.org/?mail=someone%40example.com',
    'By noreply@anthropic.com and someone@example.com',
  ])('refuses an address elsewhere in a message: %s', (message) => {
    expect(places({ message })).toEqual(['message']);
  });

  it.each([
    'Bump @scope/x from 1.2.3 to 1.2.4, actions/checkout@v7',
    'Pin package@1.2.3\n\nReviewed-by: A',
    'Map<string, @x> and <name>',
  ])('lets a message through that only looks like it: %s', (message) => {
    expect(places({ message })).toEqual([]);
  });

  it('takes the address of a repository for none, but only in a text', () => {
    const git = 'git@github.com';
    expect(places({ message: `Clone ${git}:o/r.git` })).toEqual([]);
    expect(places({ message: 'Clone git@example.com:o/r.git' })).toEqual([
      'message',
    ]);
    expect(ofAuthor(git)).toEqual(['author']);
    expect(places({ committer: { name: 'A', mail: git } })).toEqual([
      'committer',
    ]);
  });

  it('shows a subject only when no part of an address can be in it', () => {
    expect(subjectOf('A change\n\nsomeone@example.com')).toBe('A change');
    expect(subjectOf('For someone@example.com')).toBe('');
    expect(subjectOf('For someone%40example.com')).toBe('');
    expect(subjectOf('A \u001b[31mchange')).toBe('A  [31mchange');
  });

  it('has full hashes, each with a reason', () => {
    expect(START).toMatch(/^[0-9a-f]{40}$/);
    for (const { commit, reason } of EXCEPTIONS) {
      expect(commit).toMatch(/^[0-9a-f]{40}$/);
      expect(reason).toMatch(/\w/);
    }
  });
});
