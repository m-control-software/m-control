// What must not be in a file of this repository, for scripts/leaks.mjs (`pnpm leaks`).
//
// Not found, because nothing tells it from any other word: a name of a person, a client, a
// project or a machine, and a path without a folder of a user in it, such as
// `D:\work\<client>`. A reviewer looks for those (REVIEW.md). Nor what is in the data of a
// commit, which is no file: scripts/commits.mjs looks for the addresses there.

import { basename } from 'node:path';
import { problemsOfRecording, TOKENS } from './record-claude-sessions.mjs';

/** Between two folders: also as JSON writes it, and as an address does. */
const SEP = String.raw`(?:\\{1,4}\/?|\/{1,2}|%5C|%2F)`;
/** The folder of a user, up to what cannot be in a name. */
const NAME = String.raw`([^\\/\s"'\`<>|:*?,;()[\]{}%&#$]+)`;

/** Names of nobody. */
const PLACEHOLDER =
  /^(?:me|you|user|username|someone|somebody|name|public|shared|default|node|runner|runneradmin|vscode|root|\w|\.+|…)$/i;
const isSomebody = ([, name]) => !PLACEHOLDER.test(name.replace(/[.]+$/, ''));

const PATH = {
  what: 'a path with the folder of a user',
  use: 'a placeholder, such as <name> or "someone"',
  counts: isSomebody,
};

/**
 * A mail address, also as it is in a web address: what is in front of the `@`, and the
 * domain. scripts/commits-rules.mjs looks for the same in a commit.
 */
export const MAIL =
  /(?<![A-Za-z0-9._%+-])([A-Za-z0-9._+-]{1,64})(?:@|%40)((?:[A-Za-z0-9-]{1,63}[.]){1,8}[A-Za-z]{2,24})(?![\w-]|[.]\w)/gi;
/** Of a program. Only in files: in a commit it can still name a company. */
const NO_MAILBOX = /^(?:git|no-?reply)@/i;

/** For examples: RFC 2606 and 6761, and addresses that belong to no person. */
const NO_PERSON =
  /(?:^|[.])(?:example(?:[.](?:com|org|net))?|test|invalid|localhost|users[.]noreply[.]github[.]com)$/i;
/** `icon@2x.png` is a file. */
const FILE_ENDING = /[.](?:png|jpe?g|gif|svg|webp|ico|m?[jt]sx?|json|md)$/i;

const TOKEN = {
  what: 'something with the shape of a token or a key',
  use: 'a made-up value, put together from parts. If it was a real one: withdraw it now, because a push cannot be taken back',
};

/** Networks that are for documentation, and the machine itself: RFC 5737 and 1122. */
const NO_HOST =
  /^(?:0[.]0[.]0[.]0|255[.]255[.]255[.]255|127[.].*|192[.]0[.]2[.].*|198[.]51[.]100[.].*|203[.]0[.]113[.].*)$/;

/**
 * `find` has one group for what is secret in it: only its first letter is shown. `counts`
 * says whether a match is one, and `only` in which files it is looked for.
 */
const PATTERNS = [
  // C:\Users\<name>, also /c/Users/<name> and /mnt/c/Users/<name>
  {
    ...PATH,
    find: new RegExp(
      String.raw`(?<![A-Za-z0-9])(?:[A-Za-z]:|\/(?:mnt\/)?[A-Za-z](?=\/))${SEP}Users${SEP}${NAME}`,
      'gi'
    ),
  },
  // /home/<name>, /Users/<name>, and \home\<name> behind the name of a machine
  {
    ...PATH,
    find: new RegExp(
      String.raw`(?:(?<![\w.:}\\-])\\?\/{1,2}(?:home|Users)\\?\/|(?<=\w)\\{1,4}home\\{1,4})${NAME}`,
      'g'
    ),
  },
  // How Claude Code names its folders under `projects`: C--Users-<name>-…
  {
    ...PATH,
    find: /(?<![A-Za-z0-9])[A-Za-z]--Users-([A-Za-z0-9_]+)-/g,
  },
  { ...PATH, find: /projects[\\/]{1,4}-(?:home|Users)-([A-Za-z0-9_]+)-/g },
  {
    what: 'a mail address',
    use: 'one at example.com',
    find: MAIL,
    counts: ([text, , domain]) =>
      !NO_MAILBOX.test(text) &&
      !NO_PERSON.test(domain) &&
      !FILE_ENDING.test(domain),
  },
  ...TOKENS.map((find) => ({ ...TOKEN, find })),
  {
    what: 'an address of a computer',
    use: 'one for documentation, such as 192.0.2.1',
    only: isFixture,
    find: /(?<![\w.])((?:\d{1,3}[.]){3}\d{1,3})(?![\w.]*\d)/g,
    counts: ([, ip]) =>
      ip.split('.').every((n) => Number(n) < 256) && !NO_HOST.test(ip),
  },
  {
    what: 'a folder of another computer',
    use: String.raw`a placeholder, such as \\server\share`,
    only: isFixture,
    find: /(?<![\w\\:.])\\{2,4}([A-Za-z0-9][\w.-]*)\\{1,2}[\w$][\w$.-]*/g,
    counts: ([, machine]) => !/^(?:server|localhost|wsl)$/i.test(machine),
  },
];

function isFixture(file) {
  return /(?:^|\/)fixtures\//.test(file);
}

/** In two parts, or this file would have a finding. */
const FONT_MAIL = ['belleve', 'typeof.net'].join('@');
const FONT_REASON =
  'The licence of the font names it, and it has to stay with the font.';

/** For a `.jsonl` with the golden fixtures that is another kind of file. */
export const NO_RECORDING = 'no recording of Claude Code';

/** The exact text that is allowed in one file, or NO_RECORDING, and why. */
export const EXCEPTIONS = [
  ...[
    'docs/design/OFL.txt',
    'docs/design/mockup.html',
    'packages/tokens/fonts/OFL.txt',
    'packages/tokens/src/fonts.ts',
  ].map((file) => ({ file, text: FONT_MAIL, reason: FONT_REASON })),
  {
    file: 'tools/artifacts/chrome-bridge/test/host.int.test.ts',
    text: ['pw', 'www.youtube.com'].join('@'),
    reason:
      'A web address with a made-up password, which the tool must refuse.',
  },
];

/** A recording, wherever it is. With the golden fixtures, also what lost its first line. */
function isRecording(file, text) {
  return (
    file.endsWith('.jsonl') &&
    (/(?:^|\/)(?:fixtures\/golden\/|claude-code-sessions[^/]*$)/.test(file) ||
      /"recording"\s*:/.test(text.slice(0, text.indexOf('\n') + 1 || 2000)))
  );
}

/** The match up to the first letter of what is secret: enough to find it. */
function hidden(match, secret) {
  if (!secret) return match;
  const at = match.indexOf(secret);
  return `${match.slice(0, at + 1)}…`;
}

/**
 * Everything that is wrong in one file: `{ line, what, shown, use }`, and the name of the
 * file without what is secret in it. `used` gets each exception that was needed.
 */
export function leaksIn(file, text, exceptions = EXCEPTIONS, used = new Set()) {
  const found = new Map();
  let name = file;
  const isAllowed = (what) => {
    const exception = exceptions.find(
      (e) => e.file === file && e.text === what
    );
    if (exception) used.add(exception);
    return exception !== undefined;
  };
  const add = (it) => found.set(JSON.stringify(it), it);
  for (const { find, what, use, only, counts = () => true } of PATTERNS) {
    if (only && !only(file)) continue;
    const secrets = (where) =>
      [...where.matchAll(find)].filter((m) => counts(m) && !isAllowed(m[0]));
    for (const match of secrets(text))
      add({
        line: text.slice(0, match.index).split('\n').length,
        what,
        shown: hidden(match[0], match[1]),
        use: `Write ${use}.`,
      });
    // Also without its ending: `.md` can be one of a domain.
    for (const match of secrets(`${file}\n${file.replace(/[.]\w+$/, '')}`)) {
      const shown = hidden(match[0], match[1]);
      name = name.replace(match[0], shown);
      add({
        line: 0,
        what: `${what} in the name of the file`,
        shown,
        use: `Name it with ${use}.`,
      });
    }
  }
  if (isRecording(file, text) && !isAllowed(NO_RECORDING))
    for (const { line, what } of problemsOfRecording(text, basename(file)))
      add({
        line,
        what: 'a recording that is not as it has to be',
        shown: what,
        use: `Do not correct it by hand: record again, or change the script. When it is ${NO_RECORDING}: an exception says so.`,
      });
  return { name, found: [...found.values()].sort((a, b) => a.line - b.line) };
}
