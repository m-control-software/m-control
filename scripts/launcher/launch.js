'use strict';

/**
 * Runs a file of the installed version that is current (ADR-0016). The
 * installer copies it to ~/.m-control/app/launch.js:
 *
 *   node ~/.m-control/app/launch.js <file in the version> [arguments]
 *
 * This path never changes, so Claude hooks, the native messaging host and
 * `mctl` itself point here. An update only replaces current.json.
 *
 * Every version depends on this file and on the format of current.json, also
 * the one that a rollback goes back to. Keep both small, and change them only
 * in a way that older versions survive.
 */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

/** The functions below take the `app` folder: the installer uses them too. */
const pointerFile = (app) => path.join(app, 'current.json');

/** What Windows answers while another process has the file open. */
const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
const ATTEMPTS = 200;

/** Runs `act` again while the file is busy, for about two seconds. */
function whileBusy(act) {
  for (let attempt = 1; ; attempt++) {
    try {
      return act();
    } catch (err) {
      if (!BUSY.has(err.code) || attempt === ATTEMPTS) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}

/** Replaces a file in one step: a reader sees the old content or the new. */
function replaceFile(file, content) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, content, { flush: true });
    whileBusy(() => fs.renameSync(temporary, file));
  } catch (err) {
    fs.rmSync(temporary, { force: true });
    throw err;
  }
}

function readPointer(app) {
  const { current, previous } = JSON.parse(
    whileBusy(() => fs.readFileSync(pointerFile(app), 'utf-8'))
  );
  if (typeof current !== 'string') throw new Error('it names no version');
  return { current, previous };
}

function writePointer(app, { current, previous }) {
  const content = { formatVersion: 1, current, previous };
  replaceFile(pointerFile(app), JSON.stringify(content, null, 2) + '\n');
}

function fail(message) {
  console.error(`m-control: ${message}`);
  process.exitCode = 1;
}

/** Loads `file` of the current version as if it had been started directly. */
function launch(file, args) {
  let current;
  try {
    ({ current } = readPointer(__dirname));
  } catch (err) {
    fail(
      `cannot read ${pointerFile(__dirname)} (${err.message}). Run the installer again.`
    );
    return;
  }
  const target = path.join(__dirname, current, file);
  if (!fs.existsSync(target)) {
    fail(`version ${current} has no ${file}. Run the installer again.`);
    return;
  }
  process.argv = [process.argv[0], target, ...args];
  require(target);
}

/**
 * What a version does when it becomes the current one, such as refreshing the
 * files that other programs load. The switch is done by then, so a fault here
 * is only a warning.
 */
function afterSwitch(app, version) {
  const script = path.join(app, version, 'after-switch.js');
  if (!fs.existsSync(script)) return;
  const r = spawnSync(process.execPath, [script], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(
      `m-control: ${script} failed, see above. The switch is done.`
    );
  }
}

/** Makes the previous version the current one. A second call goes back again. */
function rollback() {
  let pointer;
  try {
    pointer = readPointer(__dirname);
  } catch (err) {
    fail(
      `cannot read ${pointerFile(__dirname)} (${err.message}). Run the installer again.`
    );
    return;
  }
  const { current, previous } = pointer;
  if (!previous) {
    fail(
      `nothing was changed: ${current} is the only version installed. To go back further, ` +
        'check out the older commit and run its installer.'
    );
    return;
  }
  if (!fs.existsSync(path.join(__dirname, previous, 'install.json'))) {
    fail(
      `nothing was changed: the previous version ${previous} is not complete. ` +
        'Check out its commit and run the installer.'
    );
    return;
  }
  try {
    writePointer(__dirname, { current: previous, previous: current });
  } catch (err) {
    fail(
      `nothing was changed: cannot replace ${pointerFile(__dirname)} (${err.message}).`
    );
    return;
  }
  console.log(`OK Rolled back from ${current} to ${previous}`);
  console.log(`   'mctl rollback' again returns to ${current}`);
  afterSwitch(__dirname, previous);
}

module.exports = {
  afterSwitch,
  launch,
  readPointer,
  replaceFile,
  rollback,
  whileBusy,
  writePointer,
};

if (require.main === module) launch(process.argv[2], process.argv.slice(3));
