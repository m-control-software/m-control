// Which mail addresses can be in a commit of this repository, for scripts/commits.mjs
// (`pnpm commits`).
//
// Only what is allowed is written here. A list of what is forbidden would publish it.
//
// Not found: a name of a person, a client or a machine, an address with a letter outside of
// a-z in the running text of a message, and what an annotated tag says about who made it.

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
export const EXCEPTIONS = [];

const hasOther = (text) =>
  [...text.matchAll(MAIL)].some(
    ([, name, domain]) => !isAllowed(`${name}@${domain}`)
  );

/** `Co-authored-by: <name> <address>`. What is in the brackets is an address in any case. */
const TRAILER = /^[ \t]*(?:[\w-]+-by|cc)[ \t]*:.*$/gim;
const hasOtherTrailer = (message) =>
  [...message.matchAll(TRAILER)].some(([line]) =>
    [...line.matchAll(/<([^<>]*)>/g)].some(([, address]) => !isAllowed(address))
  );

/** Where in a commit an address is that is not allowed. */
export function placesIn({ author, committer, message }) {
  // Git takes any text for a name, so also an address.
  const isWrong = ({ name, mail }) => !isAllowed(mail) || hasOther(name);
  return [
    isWrong(author) && 'author',
    isWrong(committer) && 'committer',
    (hasOther(message) || hasOtherTrailer(message)) && 'message',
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
