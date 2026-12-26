import * as fs from 'fs';
import { spawnSync } from 'child_process';
import {
  MControlConfig,
  ToolRuntime,
  configExists,
  discoverTools,
  globalConfigPath,
  loadConfig,
  missingRequiredConfig,
  resolveSpawnCommand,
} from '@m-control/core';
import {
  describeInstallation,
  findRoot,
  previousVersion,
} from '../installation';
import { getToolsRoots } from '../paths';

/** Stand-in when there is no config: every key is missing. */
const emptyConfig: MControlConfig = { configVersion: 1, tools: {} };

/**
 * mctl doctor — diagnose the local setup:
 *   1. Which copy of m-control this is
 *   2. Config file present and valid
 *   3. Tools roots resolved and existing
 *   4. Tool discovery results (including manifest warnings)
 *   5. Required runtimes available on this machine
 *   6. Config keys tools declare as required are actually set
 *
 * A config that is not valid fails 2. Then its roots in 3 and all of 6 are
 * reported as not checked, never as a finding, and 5 tries the default commands: one
 * that is not found is a warning, because the config may name another.
 *
 * Exits 1 if any check fails — usable in scripts/CI.
 */
export function runDoctor(): void {
  let failed = false;
  const fail = (msg: string): void => {
    failed = true;
    console.log(`  [FAIL] ${msg}`);
  };
  const ok = (msg: string): void => console.log(`  [ ok ] ${msg}`);
  const warn = (msg: string): void => console.log(`  [warn] ${msg}`);

  // -------------------------------------------------------------------------
  // 1. Installation
  // -------------------------------------------------------------------------
  console.log('\nInstallation');
  const root = findRoot();
  if (root === null) {
    warn('unknown version: this mctl was copied on its own');
  } else {
    try {
      const { kind, version } = describeInstallation(root);
      ok(`${version}, ${kind}: ${root}`);
      if (kind === 'installed') {
        const previous = previousVersion(root);
        ok(
          previous
            ? `'mctl rollback' goes back to ${previous}`
            : 'no previous version to roll back to'
        );
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  }

  // -------------------------------------------------------------------------
  // 2. Config
  // -------------------------------------------------------------------------
  console.log('\nConfig');
  let config: MControlConfig | undefined;
  let configInvalid = false;
  if (!configExists()) {
    warn(`no config at ${globalConfigPath()} — run 'mctl init'`);
  } else {
    try {
      config = loadConfig();
      ok(`config valid: ${globalConfigPath()}`);
    } catch (err) {
      configInvalid = true;
      fail(err instanceof Error ? err.message : String(err));
    }
  }

  // -------------------------------------------------------------------------
  // 3. Tools roots
  // -------------------------------------------------------------------------
  console.log('\nTools roots');
  const roots = getToolsRoots(config);
  if (roots.length === 0) {
    fail(
      'no tools roots resolved — set paths.toolsRoots in config or M_CONTROL_TOOLS_ROOT'
    );
  }
  const directories: string[] = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) {
      warn(`${root} (does not exist — skipped by discovery)`);
    } else if (!fs.statSync(root).isDirectory()) {
      fail(
        `${root} is not a directory — correct it in paths.toolsRoots of the ` +
          'config, or in M_CONTROL_TOOLS_ROOT'
      );
    } else {
      ok(root);
      directories.push(root);
    }
  }
  if (configInvalid) {
    warn('the tools roots from the config are not included, see Config above');
  }

  // -------------------------------------------------------------------------
  // 4. Discovery
  // -------------------------------------------------------------------------
  console.log('\nTool discovery');
  const { tools, errors } = discoverTools(directories);
  if (tools.length === 0) {
    warn('no tools discovered');
  } else {
    ok(`${tools.length} tool(s) discovered`);
  }
  for (const { file, error } of errors) {
    fail(`invalid manifest ${file}: ${error}`);
  }

  // -------------------------------------------------------------------------
  // 5. Runtimes required by discovered tools
  // -------------------------------------------------------------------------
  console.log('\nRuntimes');
  const runtimes = [...new Set(tools.map((t) => t.manifest.runtime))];
  if (runtimes.length === 0) {
    warn('no runtimes to check (no tools discovered)');
  }
  for (const runtime of runtimes) {
    // 'probe.dll' makes the dotnet runtime resolve to the `dotnet` host
    // command (a bare exe entry would be spawned directly and can't be probed).
    let command: string;
    try {
      ({ command } = resolveSpawnCommand(
        runtime,
        'probe.dll',
        config?.runtimes
      ));
    } catch (err) {
      // A runtimes entry that is no command.
      fail(err instanceof Error ? err.message : String(err));
      continue;
    }
    if (runtimeAvailable(runtime, command)) {
      ok(`${runtime} -> ${command}`);
    } else if (configInvalid) {
      warn(
        `${runtime} -> "${command}" not found on PATH, but the commands from the ` +
          'config were not used: fix the config, then run this again'
      );
    } else {
      fail(
        `${runtime} -> "${command}" not found on PATH. ` +
          `Install it or override via config.runtimes.${runtime}`
      );
    }
  }

  // -------------------------------------------------------------------------
  // 6. Config required by discovered tools
  // -------------------------------------------------------------------------
  console.log('\nTool config');
  if (configInvalid) {
    warn('required keys were not checked: fix the config, then run this again');
  } else if (tools.length === 0) {
    warn('no tools to check (none discovered)');
  } else {
    let anyRequired = false;
    for (const tool of tools) {
      const required = tool.manifest.requiredConfig ?? [];
      if (required.length === 0) continue;
      anyRequired = true;
      const missing = missingRequiredConfig(
        tool.manifest,
        config ?? emptyConfig
      );
      if (missing.length === 0) {
        ok(`${tool.manifest.id} -> ${required.length} required key(s) set`);
      } else {
        // Nothing enforces requiredConfig at run time - the tool simply
        // receives undefined and falls back to whatever it assumes. Say so
        // here instead of letting that surface as a confusing mid-run failure.
        fail(
          `${tool.manifest.id} is missing required config: ${missing.join(', ')}. ` +
            `Add them under "tools" in ${globalConfigPath()}`
        );
      }
    }
    if (!anyRequired) ok('no tool declares required config');
  }

  console.log('');
  if (failed) {
    console.log('Doctor found problems — see [FAIL] lines above.');
    process.exit(1);
  }
  console.log('All checks passed.');
}

/** Probe availability by running the command with a harmless flag. */
function runtimeAvailable(runtime: ToolRuntime, command: string): boolean {
  const args =
    runtime === 'powershell'
      ? [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '$PSVersionTable.PSVersion.Major',
        ]
      : ['--version'];
  const res = spawnSync(command, args, { stdio: 'ignore', timeout: 10_000 });
  // ENOENT -> res.error set. A non-zero exit still means the binary exists.
  return res.error === undefined;
}
