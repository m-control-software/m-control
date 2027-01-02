'use strict';

/**
 * Part of an installed version: launch.js runs it when this version has become
 * the current one, after an install and after a rollback (ADR-0016). It exits with
 * 1 when one of its jobs could not be done; the others are done all the same.
 */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const home = path.resolve(__dirname, '..', '..');
const mctl = path.join(__dirname, 'apps', 'mctl', 'dist', 'bundle', 'index.js');

const runMctl = (args, options) =>
  // The directory that is current could hold a project config.
  spawnSync(process.execPath, [mctl, ...args], { cwd: home, ...options });

function warn(message) {
  console.error(`WARN ${message}`);
  process.exitCode = 1;
}

/**
 * Chrome loads the chrome-bridge extension from one folder that no version
 * owns. When the extension is in use, that folder gets the files of this
 * version.
 */
function refreshExtension() {
  if (!fs.existsSync(path.join(home, 'chrome-bridge', 'extension'))) return;
  const r = runMctl(['run', 'chrome-bridge', 'action=install', '--json'], {
    encoding: 'utf8',
  });
  const events = r.stdout
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
  const result = events.find((e) => e.type === 'result')?.payload;
  if (!result) {
    const error = events.find((e) => e.type === 'error')?.payload.message;
    throw new Error(error ?? r.stderr.trim());
  }
  if (result.extensionChanged) {
    console.log(
      'OK The Chrome extension was updated. Click its Reload button in chrome://extensions.'
    );
  }
}

try {
  refreshExtension();
} catch (err) {
  warn(
    `chrome-bridge was not refreshed: ${err.message}\n` +
      `     Run: mctl run chrome-bridge action=install`
  );
}

/** How to go back when the new hub does not start. Only what works: v0.4.0 has no hub. */
function wayBack() {
  let previous;
  try {
    const pointer = path.join(home, 'app', 'current.json');
    ({ previous } = JSON.parse(fs.readFileSync(pointer, 'utf8')));
  } catch {
    // Then nobody knows a way back, and `mctl` says what is wrong with the file.
  }
  if (!previous) return '';
  return fs.existsSync(path.join(home, 'app', previous, 'apps', 'hub'))
    ? '\n     Or go back:   mctl rollback, then mctl hub start'
    : `\n     Or go back:   mctl rollback (${previous} has no hub)`;
}

// A hub of another version makes way for the one of this version. When none runs, this
// starts none and says nothing. `mctl` has a limit for every wait.
const hub = runMctl(['hub', 'start', '--after-switch'], { stdio: 'inherit' });
if (hub.status !== 0) {
  warn(
    'The hub of this version does not run, see above.\n' +
      '     Try it again: mctl hub start' +
      wayBack()
  );
}

// Last: the program that looks after the hub then finds the one of this version.
try {
  const { whileBusy } = require(path.join(home, 'app', 'launch.js'));
  require('./window.js').follow(home, __dirname, whileBusy);
} catch (err) {
  warn(
    'The program for the window and the autostart was not replaced. What was there before stays, and the hub works without it.\n' +
      `     Why: ${err.message}.\n` +
      '     To try again: run the installer again'
  );
}
