// Puts the licences of the code of others that is in our own files next to the bundle of the hub. The
// bundle is minified, so a comment of a source is not in it. The `build` of the hub runs this last.
//
//   node scripts/hub-notices.mjs
//
// The text stays in one place, the comment at the top of the file that was ported.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const PORTED = 'packages/agents/src/claude-file.ts';

const source = readFileSync(at(PORTED), 'utf8');
const comment = source.slice(0, source.indexOf('*/'));
const from = comment.indexOf('https://github.com/estruyf/seshboard');
if (from < 0 || !comment.includes('THE SOFTWARE IS PROVIDED "AS IS"')) {
  console.error(
    `hub-notices: ${PORTED} does not begin with the licence of Seshboard any more. Put it back, or correct this script when nothing in that file is from there.`
  );
  process.exit(1);
}
const text = comment
  .slice(from)
  .split('\n')
  .map((line) => line.replace(/^ \* ?/, '').trimEnd())
  .join('\n')
  .trim();
writeFileSync(
  at('apps/hub/dist/bundle/THIRD-PARTY-NOTICES.txt'),
  `The reader of the session files of Claude Code is derived from Seshboard:\n\n${text}\n`
);
