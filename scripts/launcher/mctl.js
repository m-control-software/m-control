'use strict';

// The installed `mctl`: starts the version that is current (app/launch.js).
// Other programs know this path, so it stays the same in every version.

const path = require('node:path');

const { launch, rollback } = require(path.join(__dirname, 'app', 'launch.js'));

const args = process.argv.slice(2);

// Here and not in the CLI: it has to work when the current version does not.
if (args[0] !== 'rollback') {
  launch('apps/mctl/dist/bundle/index.js', args);
} else if (args.length > 1) {
  console.error('Usage: mctl rollback (it takes no arguments)');
  process.exitCode = 1;
} else {
  rollback();
}
