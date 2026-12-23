// Adds a tools root to an existing mctl config. Both installers call it, so an
// install works the same in Windows PowerShell 5.1, PowerShell 7 and bash.
//
//   node scripts/register-tools-root.mjs <config.json> <absolute tools root>
//
// Core decides whether the root is already there, so it must be built first. If
// it is, the file is not written at all. Existing entries are never changed.
//
// The config holds tokens: no message may quote its content. That includes the
// messages of JSON.parse, which show the text around the error.

import {
  chmodSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { isAbsolute, parse } from 'node:path';
import { resolveToolsRoots } from '@m-control/core';

function fail(message, exitCode = 1) {
  console.error(`FAIL ${message}`);
  process.exit(exitCode);
}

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

function readConfig(configPath) {
  let bytes;
  try {
    bytes = readFileSync(configPath);
  } catch (err) {
    fail(`Cannot read the config (${err.code}): ${configPath}`);
  }

  let text;
  try {
    // Drops a BOM, and refuses bytes that would be saved back as damaged text.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail(`The config is not UTF-8. Save it as UTF-8: ${configPath}`);
  }

  let config;
  try {
    config = JSON.parse(text);
  } catch {
    fail(`The config is not valid JSON. Fix it by hand: ${configPath}`);
  }

  if (!isObject(config)) {
    fail(`The config must be a JSON object. Fix it by hand: ${configPath}`);
  }
  // null counts as not set, as it does for mctl.
  const paths = config.paths ?? {};
  if (!isObject(paths)) {
    fail(`"paths" must be an object. Fix it by hand: ${configPath}`);
  }
  const roots = paths.toolsRoots ?? [];
  if (!(Array.isArray(roots) && roots.every((r) => typeof r === 'string'))) {
    fail(
      `"paths.toolsRoots" must be an array of strings. Fix it by hand: ${configPath}`
    );
  }
  return config;
}

function isRegistered(toolsRoots, toolsRoot) {
  // This variable would win over the roots passed in.
  delete process.env.M_CONTROL_TOOLS_ROOT;
  const count = (roots) =>
    resolveToolsRoots({
      configVersion: 1,
      tools: {},
      paths: { toolsRoots: roots },
    }).length;

  const fixed = toolsRoots.filter(isFixed);
  return count([...fixed, toolsRoot]) === count(fixed);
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
    renameSync(temporary, target);
  } catch (err) {
    if (temporary) rmSync(temporary, { force: true });
    fail(`Cannot save the config (${err.code}): ${configPath}`);
  }
}

const [configPath, toolsRoot, ...rest] = process.argv.slice(2);
if (!configPath || !toolsRoot || rest.length > 0 || !isFixed(toolsRoot)) {
  fail(
    'Usage: node scripts/register-tools-root.mjs <config.json> <absolute tools root>',
    2
  );
}

const config = readConfig(configPath);
const toolsRoots = config.paths?.toolsRoots ?? [];

if (isRegistered(toolsRoots, toolsRoot)) {
  console.log(`OK Tools root already registered: ${toolsRoot}`);
} else {
  config.paths = { ...config.paths, toolsRoots: [...toolsRoots, toolsRoot] };
  writeConfig(configPath, config);
  console.log(`OK Registered tools root in config: ${toolsRoot}`);
}
