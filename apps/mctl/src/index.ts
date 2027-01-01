#!/usr/bin/env node
/**
 * @m-control/mctl - CLI entry point
 */

import * as path from 'path';
import { globalConfigPath } from '@m-control/core';
import { runList } from './commands/list';
import { runRun } from './commands/run';
import { runHub } from './commands/hub';
import { runInit } from './commands/init';
import { runAutostart } from './commands/autostart';
import { runDoctor } from './commands/doctor';
import { runVersion } from './commands/version';

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function showHelp(): void {
  console.log(
    `
m-control — Michał's personal command center

Usage:
  mctl init                   Create ~/.m-control/config.json
  mctl list                   List available tools
  mctl run <tool-id> [k=v...] Run a tool (key=value pairs become tool input)
  mctl run <tool-id> --json   Passthrough raw NDJSON output
  mctl doctor                 Diagnose config, tool discovery, and runtimes

  mctl hub start|stop|status  Start, stop or show the hub, which runs in the background
  mctl hub open               Open the dashboard in your browser
  mctl hub devices            Show which browsers are signed in, and sign one out

  mctl autostart on|off|status
                              Start the hub after each logon, and the window of a second
                              screen with it. Off until you turn it on. Windows only

  mctl rollback               Go back to the version installed before this one

  mctl --version              Show which version runs, and from where
  mctl --help                 Show this help

Configuration:
  ~/.m-control/config.json          (global)
  <project>/.m-control/config.json  (optional overrides)

Tools are discovered in the tools/ next to this mctl, then in the config's
paths.toolsRoots. The M_CONTROL_TOOLS_ROOT env var replaces both.
  `.trim()
  );
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

/**
 * Ends the process when everything is printed. Without it, a connection to a hub that hangs
 * can keep it alive: on Windows, Node waits up to 30 seconds for a pipe that is busy.
 */
async function exit(code: number): Promise<never> {
  for (const stream of [process.stdout, process.stderr]) {
    await new Promise<void>((resolve) => stream.write('', () => resolve()));
  }
  process.exit(code);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    showHelp();
    return;
  }

  const [command, ...rest] = args;

  switch (command) {
    case '--version':
    case '-v':
      runVersion();
      break;

    // The installed launcher handles this itself, so that it works when the
    // current version does not. What gets here was started without it.
    case 'rollback':
      console.error(
        `'rollback' is for the installed mctl, and this one was started directly.\n` +
          `Run: node ${path.join(path.dirname(globalConfigPath()), 'mctl.js')} rollback`
      );
      process.exit(1);
      break;

    case 'init':
      runInit();
      break;

    case 'list':
      runList();
      break;

    case 'run':
      // Not process.exit(): that can cut off output still queued for a pipe.
      process.exitCode = await runRun(rest);
      break;

    case 'doctor':
      runDoctor();
      break;

    case 'hub':
      await exit(await runHub(rest));
      break;

    case 'autostart':
      process.exitCode = runAutostart(rest);
      break;

    default:
      console.error(`Unknown command: ${command}`);
      console.error(`Run 'mctl --help' for usage.`);
      process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error('Fatal:', err);
  process.exit(1);
});
