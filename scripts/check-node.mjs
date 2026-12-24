// Stops an installer when `node` is older than the version this repo needs.
// install.ps1 and install.sh run it before they change anything:
//
//   node scripts/check-node.mjs     exit 0 = new enough, 1 = too old
//
// It only reports. The machine's Node may be shared with other work, so
// installing or switching it is up to the user. Keep the syntax plain: an old
// Node has to be able to run this.

import { readFileSync } from 'fs';

const needed = Number(
  readFileSync(new URL('../.nvmrc', import.meta.url), 'utf-8')
);
const found = Number(process.versions.node.split('.')[0]);

if (found >= needed) {
  console.log(`OK Node.js detected: ${process.version}`);
} else {
  console.error(
    `FAIL Node.js ${needed} or newer is needed, found ${process.version} (${process.execPath}).\n` +
      `Nothing was changed. Put Node.js ${needed} first in PATH, then run the installer again.`
  );
  process.exitCode = 1;
}
