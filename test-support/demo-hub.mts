import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { type DemoFrame, showDemo } from '@m-control/core';

/**
 * A demo hub of the built `mctl` in a home folder of its own, for a browser that is driven by
 * Playwright: the tests in apps/<app>/e2e/, and scripts/ui-shot.mjs. Not in index.ts, because that one
 * is for Vitest. It is a .mts file so that Node, which runs the script, takes it as it is.
 */

const MCTL = fileURLToPath(
  new URL('../apps/mctl/dist/bundle/index.js', import.meta.url)
);

/** The three windows that the page is designed for (docs/ROADMAP.md §7.2). */
export const SCREENS = {
  strip: { width: 2560, height: 720 },
  desktop: { width: 1920, height: 1080 },
  ultrawide: { width: 3440, height: 1440 },
} as const;

/** The time of every frame, and of the clock of a page that shows one: 12:48 in UTC. */
export const DEMO_TIME = '2026-12-30T12:48:00.000Z';

export interface DemoHub {
  /** Such as http://127.0.0.1:29643. */
  address: string;
  /** Shows exactly this frame, and nothing changes by itself any more. The page has it at once. */
  show(what: DemoFrame): Promise<void>;
  /** The address of a file that signs in the browser that opens it. It works once, for a minute. */
  signInFile(): Promise<string>;
  /** Ends the hub, and removes its home folder. */
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  );
  const address = server.address();
  await new Promise((resolve) => server.close(resolve));
  if (address === null || typeof address === 'string')
    throw new Error('Node gave no port. Try again.');
  return address.port;
}

/** Needs `pnpm build`. The hub has no session until `show` is called. */
export async function startDemoHub(): Promise<DemoHub> {
  if (!existsSync(MCTL))
    throw new Error("There is no build. Run 'pnpm build' first.");
  const home = await mkdtemp(join(tmpdir(), 'demo hub-'));
  const stateDir = join(home, 'state');
  const env = {
    ...process.env,
    // Not the real sessions of whoever runs this, also when a script starts the other hub here.
    CLAUDE_CONFIG_DIR: undefined,
    M_CONTROL_START_TIMES: undefined,
    HOME: home,
    USERPROFILE: home,
    M_CONTROL_STATE_DIR: stateDir,
    M_CONTROL_HUB_PORT: String(await freePort()),
    M_CONTROL_DEMO_PORT: String(await freePort()),
  };
  /** Gives what the command printed, and fails with it when the command fails. */
  const hub = async (command: string, demo = '--demo') => {
    const args = [MCTL, 'hub', command, demo];
    if (command === 'open') args.push('--no-browser');
    const { stdout } = await promisify(execFile)(process.execPath, args, {
      cwd: home,
      env,
      timeout: 40_000,
      killSignal: 'SIGKILL',
    });
    return stdout;
  };
  const stop = async () => {
    try {
      // Ctrl+C a second time ends this command too, and not the hub.
      await hub('stop').catch(() => hub('stop'));
    } finally {
      // Windows lets go of the files a moment after the process has ended.
      await rm(home, { recursive: true, force: true, maxRetries: 10 });
    }
  };

  try {
    const said = await hub('start', '--demo=empty');
    const address = /http:\/\/127\.0\.0\.1:\d+/.exec(said)?.[0];
    if (address === undefined)
      throw new Error(`mctl hub start named no address: ${said}`);
    return {
      address,
      show: async (what) => {
        const answer = await showDemo(join(stateDir, 'demo'), {
          at: DEMO_TIME,
          frame: 0,
          ...what,
        });
        if (answer.outcome === 'shown') return;
        const why = 'message' in answer ? answer.message : undefined;
        throw new Error(
          `The demo hub does not show ${JSON.stringify(what)}: ${why ?? JSON.stringify(answer)}`
        );
      },
      signInFile: async () => pathToFileURL((await hub('open')).trim()).href,
      stop,
    };
  } catch (err) {
    await stop().catch(() => undefined);
    throw err;
  }
}
