// Which mail addresses can be in a commit of this repository, for scripts/commits.mjs
// (`pnpm commits`).
//
// Only what is allowed is written here. A list of what is forbidden would publish it.
//
// Not found: a name of a person, a client or a machine, an address with a letter outside of
// a-z in the running text of a message, and an annotated tag that is published already: only
// a push looks at tags.

import { MAIL } from './leaks-rules.mjs';

/** The check starts behind this commit. */
export const START = '6dc0db172ad8b9a85a84a7d8963f1009734e4fc2';

/** Of a program, so of no person. The whole address, in small letters. */
const ALLOWED = new Set([
  'noreply@anthropic.com',
  'noreply@github.com',
  // What Dependabot signs with. In two parts, or `pnpm leaks` would have a finding here.
  ['support', 'github.com'].join('@'),
]);
/** What GitHub gives to an account. In front of the `@` nothing that could hold another address. */
const OF_GITHUB = /^[\w.+[\]-]+@users[.]noreply[.]github[.]com$/;

function isAllowed(address) {
  const text = address.toLowerCase();
  return ALLOWED.has(text) || OF_GITHUB.test(text);
}

/**
 * Commits that are allowed as they are, because they are in `main` and nothing can change
 * them any more: `{ commit, reason }`, with the full hash. The reason says how it got there,
 * and never the address.
 */
export const EXCEPTIONS = [
  {
    commit: 'acb596afe6923a09c29992a72e26532601df34f8',
    reason:
      'GitHub made it for the merge of #81, and did not hide the address of the account.',
  },
];

/** Not a mailbox but where Git finds a repository, `git@github.com:<owner>/<repo>`. */
const isRepository = (address) => address.toLowerCase() === 'git@github.com';

const hasOther = (text) =>
  [...text.matchAll(MAIL)]
    .map(([, name, domain]) => `${name}@${domain}`)
    .some((address) => !isAllowed(address) && !isRepository(address));

/** `Co-authored-by: <name> <address>`. What is in the brackets is an address in any case. */
const TRAILER = /^[ \t]*(?:[\w-]+-by|cc)[ \t]*:.*$/gim;
const hasOtherTrailer = (message) =>
  [...message.matchAll(TRAILER)].some(([line]) =>
    [...line.matchAll(/<([^<>]*)>/g)].some(([, address]) => !isAllowed(address))
  );

// Git takes any text for a name, so also an address.
const isWrong = ({ name, mail }) => !isAllowed(mail) || hasOther(name);
const isWrongText = (message) => hasOther(message) || hasOtherTrailer(message);

/** Where in a commit an address is that is not allowed. */
export function placesIn({ author, committer, message }) {
  return [
    isWrong(author) && 'author',
    isWrong(committer) && 'committer',
    isWrongText(message) && 'message',
  ].filter(Boolean);
}

/** The same for an annotated tag, from its text as Git keeps it. */
export function placesInTag(text) {
  const end = text.indexOf('\n\n');
  const head = end < 0 ? text : text.slice(0, end);
  // A very old tag can be without a tagger.
  const line = /^tagger (.*)$/m.exec(head)?.[1];
  const [, name = line, mail = ''] = /^(.*?) ?<(.*)>/.exec(line ?? '') ?? [];
  return [
    line !== undefined && isWrong({ name, mail }) && 'tagger',
    end >= 0 && isWrongText(text.slice(end)) && 'message',
  ].filter(Boolean);
}

/** The first line of the message, when no part of an address can be in it. */
export function subjectOf(message) {
  const subject = message.split('\n', 1)[0].replace(/\p{Cc}/gu, ' ');
  return /@|%40/.test(subject) ? '' : subject.slice(0, 72);
}

/**
 * The commits with a finding, each with its `places`, and the exceptions that none of
 * these commits needs.
 */
export function check(commits, exceptions = EXCEPTIONS) {
  const found = commits
    .map((commit) => ({ ...commit, places: placesIn(commit) }))
    .filter(({ places }) => places.length > 0);
  const isExcepted = ({ hash }) => exceptions.some((e) => e.commit === hash);
  return {
    wrong: found.filter((commit) => !isExcepted(commit)),
    unused: exceptions.filter((e) => !found.some((c) => c.hash === e.commit)),
  };
}
