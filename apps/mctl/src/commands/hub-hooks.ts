import { HOOK_PROGRAM } from '@m-control/agents';
import type { Installation } from '@m-control/core';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/**
 * What `mctl hub hooks` needs besides the hub: the program that an agent runs for a hook. hub.ts asks the hub and
 * prints. It is started here as an agent starts it, so what is measured is what an agent waits for.
 */

const TIMES = 5;
/** The program ends within a second by itself. This is for a computer that hardly moves. */
const MOST_MS = 20_000;
/** In the shape of the payload of an agent. The harness `test` is what makes it a trial. */
const PAYLOAD = JSON.stringify({ hook_event_name: 'Try' });

/** One run. `fault`: what went wrong, for people. null: it did what it has to, which is to say nothing. */
export interface Trial {
  ms: number;
  fault: string | null;
}

/** The arguments of Node. An installed copy goes through the launcher, whose path is in the settings of an agent. */
export function commandOf(
  { kind, root }: Pick<Installation, 'kind' | 'root'>,
  harness: string
): string[] {
  return kind === 'installed'
    ? [
        path.join(path.dirname(root), 'launch.js'),
        '--hook',
        HOOK_PROGRAM,
        harness,
      ]
    : [path.join(root, HOOK_PROGRAM), harness];
}

/** Runs it some times, one after the other. undefined: this copy does not have it. */
export async function tryProgram(
  copy: Pick<Installation, 'kind' | 'root'>
): Promise<Trial[] | undefined> {
  if (!fs.existsSync(path.join(copy.root, HOOK_PROGRAM))) return undefined;
  const trials: Trial[] = [];
  for (let n = 0; n < TIMES; n++) trials.push(await runOnce(copy));
  return trials;
}

function runOnce(copy: Pick<Installation, 'kind' | 'root'>): Promise<Trial> {
  return new Promise((resolve) => {
    const started = performance.now();
    const end = (fault: string | null) =>
      resolve({ ms: performance.now() - started, fault });
    const child = spawn(process.execPath, commandOf(copy, 'test'), {
      windowsHide: true,
      timeout: MOST_MS,
    });
    let isSilent = true;
    for (const output of [child.stdout, child.stderr])
      output.on('data', () => (isSilent = false));
    child.stdin.on('error', () => undefined);
    child.on('error', (err) => end(`it could not be started: ${err.message}`));
    child.on('close', (code) => {
      if (code !== 0) end(`it ended with ${code ?? 'a signal'}`);
      else end(isSilent ? null : 'it printed something');
    });
    child.stdin.end(PAYLOAD);
  });
}

/** How long it took, in one sentence. */
export function timesOf(trials: readonly Trial[]): string {
  const ms = trials.map((trial) => trial.ms).sort((a, b) => a - b);
  const [middle, slowest] = [ms[Math.floor(ms.length / 2)], ms.at(-1) ?? 0];
  return `The program took ${Math.round(middle)} ms in the middle of ${ms.length} times, and ${Math.round(slowest)} ms at the slowest. An agent waits that long for a hook.`;
}
