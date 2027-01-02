/**
 * A hub for the tests of whole processes (test/hub-*.int.test.ts): the real one, with
 * routes that take a while or hang, and with faults on request. It is started in the place of
 * apps/hub/src/index.ts, and never outlives its tests for long, whatever goes wrong.
 */

import type { Shown, Windows } from '@m-control/agents';
import { Action, AgentSession, ROUTES } from '@m-control/contracts';
import { describeInstallation, findRoot, hubStateDir } from '@m-control/core';
import fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import { z } from 'zod';
import { health } from '../src/app/health';
import { REQUESTS_MS, STOP_MS, placeOf, runHub } from '../src/hub';
import { type Next, layoutsWith } from './layouts';
import { TEST_HANDLERS, TEST_ROUTES } from './routes';

const LIFE_MS = 90_000;
const fault = process.env['TRIAL_FAULT'];

setTimeout(() => process.exit(98), LIFE_MS).unref();

// As on a full disk: it ends, and what it says about that is lost.
if (fault === 'mute') process.exit(1);
if (fault === 'loading') throw new Error('it cannot be loaded');

const routes = {
  ...ROUTES,
  ...TEST_ROUTES,
  hang: {
    method: 'GET',
    path: '/api/test/hang',
    scope: 'public',
    response: z.object({}),
  },
  crash: {
    method: 'GET',
    path: '/api/test/crash',
    scope: 'public',
    response: z.object({}),
  },
  forever: {
    method: 'GET',
    path: '/api/test/forever',
    scope: 'public',
    response: z.object({}),
  },
  /** An action that leaves a line in a file for each run, and ends only when it is told to. */
  act: {
    method: 'POST',
    path: '/api/test/act',
    scope: 'control',
    body: Action.extend({ text: z.string(), ends: z.boolean() }),
    response: z.object({ runs: z.number() }),
  },
  /** Puts a session on the board that nobody has read, so that a test decides what it is. */
  session: {
    method: 'POST',
    path: '/api/test/session',
    scope: 'public',
    body: AgentSession,
    response: z.object({}),
  },
} as const;

/** Blocks the process, as an endless loop does. */
function hang(): void {
  const end = Date.now() + LIFE_MS;
  while (Date.now() < end);
  process.exit(98);
}

/**
 * The helper that shows a window, in place of a PowerShell. It writes down what it was given, in the file that the
 * test names, and waits for as long as there is a file beside it whose name ends in `-hangs`.
 */
function madeUpWindows(): Windows | undefined {
  const file = process.env['TRIAL_WINDOWS'];
  if (!file) return undefined;
  const answer = async (given: unknown, program: Shown['program']) => {
    fs.appendFileSync(file, `${JSON.stringify(given)}\n`);
    while (fs.existsSync(`${file}-hangs`))
      await new Promise((resolve) => setTimeout(resolve, 10));
    return { outcome: 'shown', program } as const;
  };
  return {
    show: (given) => answer(given, 'console'),
    openFolder: (given) => answer(given, 'file-manager'),
    stop: () => undefined,
  };
}

async function main(): Promise<void> {
  const copy = describeInstallation(findRoot('hub', __dirname) as string);
  if (fault === 'early') {
    setTimeout(() => process.exit(7), 100);
    return;
  }
  if (fault === 'never') {
    setInterval(() => undefined, 1000);
    return;
  }
  // It has the lock, and nobody can reach it: before its record is written, or right after.
  if (fault === 'frozen-early' || fault === 'frozen') {
    const write = fs.writeFileSync;
    fs.writeFileSync = (file, ...rest) => {
      if (fault === 'frozen') write(file, ...rest);
      hang();
    };
  }
  if (fault === 'late') {
    // It has looked at its folder, and waits before it takes the lock.
    const make = fs.mkdirSync;
    fs.mkdirSync = ((...args: Parameters<typeof make>) => {
      fs.mkdirSync = make;
      const reached = path.join(process.cwd(), 'late');
      fs.writeFileSync(reached, '');
      const end = Date.now() + LIFE_MS;
      while (fs.existsSync(reached) && Date.now() < end);
      return make(...args);
    }) as typeof make;
  }
  if (fault === 'starting') {
    // Its port never opens. Only its own: the local channel is no http.Server.
    http.Server.prototype.listen = function () {
      return this;
    };
  }
  if (fault === 'stuck') {
    // A part of the hub that never finishes closing.
    http.Server.prototype.close = function () {
      return this;
    };
  }
  if (fault === 'fast') {
    // What it does every minute and every hour it does ten times a second, and when the test says so
    // a day has gone by. Nothing else of it has another clock.
    const set = setInterval;
    globalThis.setInterval = ((act: () => void, ms: number) =>
      set(act, ms >= 60_000 ? 100 : ms)) as typeof setInterval;
    const now = Date.now;
    const later = path.join(process.cwd(), 'a-day-later');
    Date.now = () => now() + (fs.existsSync(later) ? 24 * 60 * 60 * 1000 : 0);
  }
  if (fault === 'patient') {
    // Whoever gets the time of a request, or more, gets a minute. So a stop that waits until that is over
    // never comes to its end: the log says 'stop-too-slow' and not 'stopped', however slow the machine is.
    const set = setTimeout;
    globalThis.setTimeout = ((act: () => void, ms: number) =>
      set(
        act,
        ms >= REQUESTS_MS && ms < STOP_MS ? 60_000 : ms
      )) as typeof setTimeout;
  }
  if (fault === 'slow-disk') {
    // As when a scanner has the file, from the moment when the test says so.
    const rename = fs.promises.rename;
    const slow = path.join(process.cwd(), 'slow');
    fs.promises.rename = async (from, to) => {
      if (fs.existsSync(slow))
        await new Promise((resolve) => setTimeout(resolve, 2300));
      return rename(from, to);
    };
  }
  if (fault === 'hanging-file') {
    // A session file that never answers, once the test has named it. The thread really hangs: nobody
    // writes to what TRIAL_NEVER names.
    const read = fs.promises.readFile;
    const named = path.join(process.cwd(), 'hangs');
    fs.promises.readFile = (async (...args: Parameters<typeof read>) => {
      const name = path.basename(String(args[0]));
      if (fs.existsSync(named) && fs.readFileSync(named, 'utf-8') === name) {
        const never = await fs.promises.open(
          process.env['TRIAL_NEVER'] as string
        );
        await never.read(Buffer.alloc(1), 0, 1);
      }
      return read(...args);
    }) as typeof read;
  }
  // Until the test lets it go on.
  const gate = process.env['TRIAL_GATE'];
  while (gate && !fs.existsSync(gate)) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  // Several of them go on at the same millisecond, when everything is loaded.
  const at = Number(process.env['TRIAL_AT'] ?? 0);
  while (Date.now() < at);
  // What this version does with the layout of the store: every version has a folder of its own.
  const layouts = path.join(copy.root, 'layouts');
  const next = fs.existsSync(layouts)
    ? (fs.readFileSync(layouts, 'utf-8').split(' ') as Next[])
    : [];
  await runHub({
    copy,
    migrations: layoutsWith(...next),
    ...placeOf(copy, process.argv.slice(2)),
    routes:
      fault === 'scopeless'
        ? {
            ...routes,
            forgotten: { ...routes.slow, scope: undefined as never },
          }
        : routes,
    windows: madeUpWindows(),
    handlersOf: (devices, board, settings, conversations, actions, hooks) => ({
      health,
      signIn: ({ code }) => devices.signIn(code),
      changeSettings: (change) => settings.change(change),
      sessionConversation: (_body, { device, query }) =>
        conversations.read(device, query),
      sessionWindow: (body, { device }) => actions.showWindow(device, body),
      sessionFolder: (body, { device }) => actions.openFolder(device, body),
      hookEvent: (event) => hooks.take(event),
      ...TEST_HANDLERS,
      hang: () => {
        setTimeout(hang, 20);
        return {};
      },
      // Not in the handler, so that it is no fault of the request. Whether the answer is out by then
      // is not certain: see crash() in test/hub-sandbox.ts.
      crash: () => {
        setTimeout(() => {
          throw new Error('MARKER in a message');
        }, 20);
        return {};
      },
      forever: () => new Promise(() => undefined),
      act: ({ ends }) => {
        // The hub works in its state folder, and Windows deletes that only when it is empty.
        fs.appendFileSync(path.join(hubStateDir(copy.kind), 'runs'), 'x');
        const runs = fs.readFileSync(
          path.join(hubStateDir(copy.kind), 'runs')
        ).length;
        return ends ? { runs } : new Promise(() => undefined);
      },
      session: (session) => {
        board.putSession(session);
        return {};
      },
    }),
  });
}

main().catch((err: Error) => {
  process.stderr.write(`${err.message}\n`, () => process.exit(1));
});
