// Stops an installer when `node` is older than the version this repo needs.
// install.ps1 and install.sh run it before they change anything:
//
//   node scripts/check-node.mjs     exit 0 = new enough, 1 = too old
//
// It only reports. The machine's Node may be shared with other work, so
// installing or switching it is up to the user. Keep the syntax plain: an old
// Node has to be able to run this.

import { readFileSync } from 'fs';

const manifest = readFileSync(new URL('../package.json', import.meta.url));
// `>=24.15`, which test/agent-config.test.ts checks.
const needed = JSON.parse(String(manifest)).engines.node.replace('>=', '');
const [major, minor = 0] = needed.split('.').map(Number);
const [foundMajor, foundMinor] = process.versions.node.split('.').map(Number);

if (foundMajor > major || (foundMajor === major && foundMinor >= minor)) {
  console.log(`OK Node.js detected: ${process.version}`);
} else {
  console.error(
    `FAIL Node.js ${needed} or newer is needed, found ${process.version} (${process.execPath}).\n` +
      `Nothing was changed. Put Node.js ${needed} first in PATH, then run the installer again.`
  );
  process.exitCode = 1;
}
