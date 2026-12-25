// Takes the tools/ of m-control checkouts out of paths.toolsRoots in the mctl
// config. Installers before ADR-0016 put them there; an installed version now
// brings its own tools, and with both every tool would be found twice.
//
// Only entries that lead to a checkout of m-control go. Every other entry, such
// as a personal repo, and everything else in the file stays. When there is
// nothing to take out, the file is not written at all.
//
// The config holds tokens: no message may quote its content. That includes the
// messages of JSON.parse, which show the text around the error.

import {
  chmodSync,
  existsSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, parse } from 'node:path';
import launcher from './launcher/launch.js';

/**
 * True when the path means the same directory wherever mctl is started. On
 * Windows `\x\tools` is absolute but still depends on the current drive.
 */
function isFixed(path) {
  return (
    isAbsolute(path) &&
    (process.platform !== 'win32' || parse(path).root.length > 1)
  );
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCheckout(dir) {
  if (!existsSync(join(dir, 'apps', 'mctl'))) return false;
  try {
    const file = join(dir, 'package.json');
    return JSON.parse(readFileSync(file, 'utf-8')).name === 'm-control';
  } catch {
    // No package.json that says so: not a checkout of m-control.
    return false;
  }
}

/** True for `<checkout of m-control>/tools`, in any spelling or through a link. */
function isCheckoutTools(root) {
  if (!isFixed(root) || !existsSync(root)) return false;
  const real = realpathSync.native(root);
  return basename(real) === 'tools' && isCheckout(dirname(real));
}

/** True for any path in a checkout of m-control. */
function isInCheckout(path) {
  if (!isFixed(path) || !existsSync(path)) return false;
  for (let dir = realpathSync.native(path); ; dir = dirname(dir)) {
    if (isCheckout(dir)) return true;
    if (dir === dirname(dir)) return false;
  }
}

/** The same home as mctl uses (packages/core/src/config.ts). */
export function userHome() {
  return process.platform === 'win32'
    ? (process.env.USERPROFILE ?? homedir())
    : homedir();
}

/** The texts in a config value, each with the key that leads to it. */
function* texts(value, key) {
  if (typeof value === 'string') yield [key, value];
  else if (Array.isArray(value)) for (const v of value) yield* texts(v, key);
  else if (isObject(value))
    for (const [name, v] of Object.entries(value))
      yield* texts(v, `${key}.${name}`);
}

function readConfig(configPath) {
  let bytes;
  try {
    bytes = readFileSync(configPath);
  } catch (err) {
    throw new Error(`Cannot read the config (${err.code}): ${configPath}`, {
      cause: err,
    });
  }

  let text;
  try {
    // Drops a BOM, and refuses bytes that would be saved back as damaged text.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`The config is not UTF-8. Save it as UTF-8: ${configPath}`);
  }

  let config;
  try {
    config = JSON.parse(text);
  } catch {
    throw new Error(
      `The config is not valid JSON. Fix it by hand: ${configPath}`
    );
  }

  if (!isObject(config)) {
    throw new Error(
      `The config must be a JSON object. Fix it by hand: ${configPath}`
    );
  }
  // null counts as not set, as it does for mctl.
  const paths = config.paths ?? {};
  if (!isObject(paths)) {
    throw new Error(`"paths" must be an object. Fix it by hand: ${configPath}`);
  }
  const roots = paths.toolsRoots ?? [];
  if (!(Array.isArray(roots) && roots.every((r) => typeof r === 'string'))) {
    throw new Error(
      `"paths.toolsRoots" must be an array of strings. Fix it by hand: ${configPath}`
    );
  }
  return config;
}

/** Replaces the file in one step, so a crash never leaves half a config. */
function writeConfig(configPath, config) {
  let temporary;
  try {
    // A config that is a link (dotfiles) stays one: its target is replaced.
    const target = realpathSync(configPath);
    const mode = statSync(target).mode & 0o777;
    temporary = `${target}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(config, null, 2) + '\n', {
      flag: 'wx',
      flush: true,
      mode,
    });
    chmodSync(temporary, mode); // the umask may have removed bits
    launcher.whileBusy(() => renameSync(temporary, target));
  } catch (err) {
    if (temporary) rmSync(temporary, { force: true });
    throw new Error(`Cannot save the config (${err.code}): ${configPath}`, {
      cause: err,
    });
  }
}

/** The entries that `unregisterCheckouts` would take out. Changes nothing. */
export function findCheckouts(configPath) {
  const roots = readConfig(configPath).paths?.toolsRoots ?? [];
  return roots.filter(isCheckoutTools);
}

/**
 * The settings that hold a path in a checkout, such as the pack folder of a tool, or
 * a tools root that is not simply its tools/. They still depend on its branch, and
 * only the user knows what should happen to them. Only the keys: a value can be a
 * token.
 */
export function findCheckoutSettings(configPath) {
  const config = readConfig(configPath);
  const keys = new Set();
  const roots = config.paths?.toolsRoots ?? [];
  if (roots.some((root) => isInCheckout(root) && !isCheckoutTools(root)))
    keys.add('paths.toolsRoots');
  for (const [key, text] of texts(config.tools, 'tools')) {
    // A list can be one text, and %VAR% is expanded, as stream-deck does. A leading
    // ~ is the home, as for chrome-bridge and yt-download.
    const paths = text.split(';').map((p) =>
      p
        .trim()
        .replace(/^~(?=$|[\\/])/, () => userHome())
        .replace(/%([^%]+)%/g, (m, v) => process.env[v] ?? m)
    );
    if (paths.some(isInCheckout)) keys.add(key);
  }
  return [...keys];
}

/** Takes them out, and returns them. Throws when the config cannot be used. */
export function unregisterCheckouts(configPath) {
  const config = readConfig(configPath);
  const roots = config.paths?.toolsRoots ?? [];
  const removed = roots.filter(isCheckoutTools);
  if (removed.length > 0) {
    config.paths.toolsRoots = roots.filter((r) => !removed.includes(r));
    writeConfig(configPath, config);
  }
  return removed;
}
