'use strict';

/**
 * Part of an installed version: launch.js runs it when this version has become
 * the current one, after an install and after a rollback (ADR-0016).
 *
 * Chrome loads the chrome-bridge extension from one folder that no version
 * owns. When the extension is in use, that folder gets the files of this
 * version.
 */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const home = path.resolve(__dirname, '..', '..');
const mctl = path.join(__dirname, 'apps', 'mctl', 'dist', 'bundle', 'index.js');

if (fs.existsSync(path.join(home, 'chrome-bridge', 'extension'))) {
  const r = spawnSync(
    process.execPath,
    [mctl, 'run', 'chrome-bridge', 'action=install', '--json'],
    // The directory that is current could hold a project config.
    { cwd: home, encoding: 'utf8' }
  );
  const events = r.stdout
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
  const result = events.find((e) => e.type === 'result')?.payload;
  if (!result) {
    const error = events.find((e) => e.type === 'error')?.payload.message;
    console.error(
      `WARN chrome-bridge was not refreshed: ${error ?? r.stderr.trim()}\n` +
        `     Run: mctl run chrome-bridge action=install`
    );
    process.exitCode = 1;
  } else if (result.extensionChanged) {
    console.log(
      'OK The Chrome extension was updated. Click its Reload button in chrome://extensions.'
    );
  }
}
