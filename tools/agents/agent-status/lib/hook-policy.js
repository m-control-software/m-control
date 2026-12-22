/**
 * Finds out whether a managed policy may stop Claude Code from running user hooks.
 *
 * Places and keys: https://code.claude.com/docs/en/managed-settings and
 * https://code.claude.com/docs/en/settings-reference. Not covered: macOS
 * configuration profiles, and a server-managed policy whose local cache is
 * missing. So "nothing found" is not proof that hooks will run. Nor is a finding
 * proof that they will not: which policy wins when several exist is not checked.
 */

'use strict';

const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFileP } = require('./processes');

const BLOCKING_RE = /"(allowManagedHooksOnly|disableAllHooks)"\s*:\s*true/;

const REGISTRY_KEYS = [
  'HKLM\\SOFTWARE\\Policies\\ClaudeCode',
  'HKCU\\SOFTWARE\\Policies\\ClaudeCode',
];

function managedSettingsDir() {
  if (process.platform === 'win32')
    return path.join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'ClaudeCode'
    );
  return process.platform === 'darwin'
    ? '/Library/Application Support/ClaudeCode'
    : '/etc/claude-code';
}

/** Every place a policy can be read from, as { source, content } where found. */
async function readPolicies({
  remoteCache = path.join(os.homedir(), '.claude', 'remote-settings.json'),
  managedDir = managedSettingsDir(),
  registryKeys = process.platform === 'win32' ? REGISTRY_KEYS : [],
} = {}) {
  const dropInDir = path.join(managedDir, 'managed-settings.d');
  const dropIns = (await fs.readdir(dropInDir).catch(() => []))
    .filter((name) => name.endsWith('.json') && !name.startsWith('.'))
    .map((name) => path.join(dropInDir, name));

  const reads = [
    ...[
      remoteCache,
      path.join(managedDir, 'managed-settings.json'),
      ...dropIns,
    ].map((file) => [file, () => fs.readFile(file, 'utf-8')]),
    ...registryKeys.map((key) => [
      key,
      () =>
        execFileP('reg.exe', ['query', key, '/v', 'Settings'], {
          timeout: 5_000,
          windowsHide: true,
          encoding: 'utf-8',
        }),
    ]),
  ];
  const found = await Promise.all(
    reads.map(([source, read]) =>
      read().then(
        (content) => ({ source, content }),
        // Missing is the normal case, and unreadable is covered by the caveat above.
        () => null
      )
    )
  );
  return found.filter(Boolean);
}

/** { setting, source } of a policy that may block user hooks, or null if none is visible. */
async function findHookBlock(places) {
  for (const { source, content } of await readPolicies(places)) {
    // A pattern, not a parser: how the cache wraps the settings is undocumented.
    const match = content.match(BLOCKING_RE);
    if (match) return { setting: match[1], source };
  }
  return null;
}

module.exports = { findHookBlock };
