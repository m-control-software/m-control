'use strict';

/**
 * Runs a file of the installed version that is current (ADR-0016). The
 * installer copies it to ~/.m-control/app/launch.js:
 *
 *   node ~/.m-control/app/launch.js [--hook] <file in the version> [arguments]
 *
 * With --hook, a file that cannot be started is no error: nothing is printed, the
 * exit code is 0, and nothing waits. An agent runs its hooks on every event, and a
 * broken m-control must not get in its way. The agent keeps the command line, so
 * this option has to stay.
 *
 * This path never changes, so Claude hooks, the native messaging host and
 * `mctl` itself point here. An update only replaces current.json.
 *
 * Every version depends on this file and on the format of current.json, also
 * the one that a rollback goes back to. Keep both small, and change them only
 * in a way that older versions survive.
 */

// Everything else is loaded where it is used: this file runs before every command
// and every hook.
const fs = require('node:fs');
const path = require('node:path');

/** The functions below take the `app` folder: the installer uses them too. */
const pointerFile = (app) => path.join(app, 'current.json');

/** What Windows answers while another process has the file open. */
const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
const ATTEMPTS = 200;
const HOOK_ATTEMPTS = 5;

/** Runs `act` again while the file is busy: by default for about two seconds. */
function whileBusy(act, attempts = ATTEMPTS) {
  for (let attempt = 1; ; attempt++) {
    try {
      return act();
    } catch (err) {
      if (!BUSY.has(err.code) || attempt >= attempts) throw err;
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

function readPointer(app, attempts) {
  const { current, previous } = JSON.parse(
    whileBusy(() => fs.readFileSync(pointerFile(app), 'utf-8'), attempts)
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

/** Starts a hook: like launch(), but a fault is silent and takes no time. */
function launchHook(file, args) {
  try {
    const { current } = readPointer(__dirname, HOOK_ATTEMPTS);
    const target = path.join(__dirname, current, file);
    process.argv = [process.argv[0], target, ...args];
    require(target);
  } catch {
    // Nobody reads it: see --hook above. `mctl` reports the same fault.
  }
}

/**
 * The name of the lock for one `app` folder: a pipe on Windows, a socket without a
 * file on Linux. The system removes both with the process that holds them, however
 * it ends, so there is no old lock to recognize and no process id to compare. Other
 * systems need a file for it, see takeLock().
 */
function lockName(app, platform) {
  // The folder may not exist yet, and the home can be spelled in several ways.
  let folder = path.resolve(app);
  let rest = '';
  while (!fs.existsSync(folder)) {
    rest = path.join(path.basename(folder), rest);
    folder = path.dirname(folder);
  }
  folder = path.join(fs.realpathSync.native(folder), rest);
  if (platform === 'win32') folder = folder.toLowerCase();
  const hash = require('node:crypto')
    .createHash('sha256')
    .update(folder)
    .digest('hex');
  const name = `m-control-${hash.slice(0, 32)}`;
  if (platform === 'win32') return `\\\\.\\pipe\\${name}`;
  if (platform === 'linux') return `\0${name}`;
  return path.join(require('node:os').tmpdir(), `${name}.sock`);
}

/** Resolves when `emitter` says `event`, rejects when it says `error`. */
const until = (emitter, event) =>
  new Promise((resolve, reject) =>
    emitter.once(event, resolve).once('error', reject)
  );

/**
 * Takes the lock that installs and rollbacks share, until this process ends.
 * Resolves to false when another process holds it.
 */
async function takeLock(app, platform = process.platform) {
  const net = require('node:net');
  const name = lockName(app, platform);
  const isFile = path.isAbsolute(name) && platform !== 'win32';
  for (let attempt = 1; ; attempt++) {
    const server = net.createServer((client) => client.destroy());
    try {
      const listening = until(server, 'listening');
      server.listen(name);
      await listening;
      server.unref();
      return true;
    } catch (err) {
      if (err.code !== 'EADDRINUSE') throw err;
      if (!isFile || attempt > 1) return false;
    }
    // A killed process leaves the file. Then nobody answers, and it can go.
    const client = net.connect(name);
    try {
      await until(client, 'connect');
      return false;
    } catch {
      fs.rmSync(name, { force: true });
    } finally {
      client.destroy();
    }
  }
}

const LOCKED =
  'Another install is running (or a rollback). Nothing was changed. Try again when it is done.';

/**
 * What a version does when it becomes the current one, such as refreshing the
 * files that other programs load. The switch is done by then, so a fault here
 * is only a warning.
 */
function afterSwitch(app, version) {
  const script = path.join(app, version, 'after-switch.js');
  if (!fs.existsSync(script)) return;
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath, [script], { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(
      `m-control: ${script} failed, see above. The switch is done.`
    );
  }
}

/**
 * Ends the hub on the way to a version from before there was one (up to v0.4.0), which cannot
 * do that. Every other version sees to it in its after-switch.js. This can go when no such
 * version is on a disk any more, two installs after the first one with a hub.
 */
function endHub(app, from, to) {
  const hasHub = (version) =>
    fs.existsSync(path.join(app, version, 'apps', 'hub'));
  if (hasHub(to) || !hasHub(from)) return;
  const mctl = path.join(app, from, 'apps/mctl/dist/bundle/index.js');
  const args = [mctl, 'hub', 'stop', '--after-switch'];
  const { spawnSync } = require('node:child_process');
  const isDone =
    fs.existsSync(mctl) &&
    spawnSync(process.execPath, args, { stdio: 'inherit' }).status === 0;
  if (!isDone) {
    console.error(
      `m-control: the hub of ${from} could not be stopped, if one runs. ` +
        'It ends with the next update or a restart of the computer. The switch is done.'
    );
  }
}

/**
 * Makes the previous version the current one. A second call goes back again. Not
 * while an install runs: that one deletes the versions it no longer needs, and this
 * could make one of them the current one.
 */
async function rollback() {
  let pointer;
  try {
    if (!(await takeLock(__dirname))) {
      fail(LOCKED);
      return;
    }
  } catch (err) {
    fail(`nothing was changed: cannot lock ${__dirname} (${err.message}).`);
    return;
  }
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
  endHub(__dirname, current, previous);
  afterSwitch(__dirname, previous);
}

module.exports = {
  LOCKED,
  afterSwitch,
  launch,
  readPointer,
  replaceFile,
  rollback,
  takeLock,
  whileBusy,
  writePointer,
};

if (require.main === module) {
  const [file, ...args] = process.argv.slice(2);
  if (file === '--hook') launchHook(args[0] ?? '', args.slice(1));
  else launch(file, args);
}
