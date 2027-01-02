import { type ChildProcess, execFileSync, spawn } from 'child_process';
import { once } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import type { AgentSession } from '@m-control/contracts';
import type { HubStatus } from '@m-control/core';
import { openStream } from '@m-control/test-support';
import { onTestFinished } from 'vitest';
import { WINDOWS, signIn, until } from './hub-sandbox';

/** In the folder, the title and the content of every session. None of it may get into a log. */
export const MARK = 'zebra';

/** One PowerShell for one question. On Windows only. */
export const ask = (command: string) =>
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', command],
    {
      encoding: 'utf-8',
      windowsHide: true,
      // As in a hub that was started from PowerShell 7: the module path breaks 5.1.
      env: Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) => !/^psmodulepath$/i.test(key)
        )
      ),
    }
  ).trim();
export const QUIET = '-ErrorAction SilentlyContinue';

/** The start time as the system tells it, and as Claude Code writes it. Empty: nobody has the PID. */
export function startOf(pid: number): string {
  if (WINDOWS)
    return ask(
      `$p = Get-Process -Id ${pid} ${QUIET}; if ($p) { $p.StartTime.ToFileTimeUtc() }; exit 0`
    );
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf-8');
  return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
}

/** Claude Code, as far as a hub can see it. */
export async function newClaude(config: string) {
  const child: ChildProcess = spawn(
    process.execPath,
    ['-e', 'setTimeout(() => {}, 9e4)'],
    { stdio: 'ignore' }
  );
  await once(child, 'spawn');
  const kill = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGKILL');
    await once(child, 'exit');
  };
  onTestFinished(kill);
  const pid = child.pid as number;
  const procStart = startOf(pid);
  const folder = path.join(config, 'sessions');
  fs.mkdirSync(folder, { recursive: true });
  // Nobody may open this one.
  fs.writeFileSync(path.join(folder, `${pid}.abc.key`), MARK);
  const project = path.join(config, 'projects', `${MARK}-shop`);
  return {
    pid,
    kill,
    /** One line more in the log of the chat, with a marked text in all that nobody may take. */
    writes: (type: 'user' | 'assistant', stop_reason?: string) => {
      fs.mkdirSync(project, { recursive: true });
      fs.appendFileSync(
        path.join(project, `${MARK}-session.jsonl`),
        `${JSON.stringify({
          type,
          timestamp: new Date().toISOString(),
          credential: `${MARK}-token`,
          cwd: `${MARK}-shop`,
          message: {
            role: type,
            stop_reason,
            content: [{ type: 'text', text: `${MARK} text` }],
          },
        })}\n`
      );
    },
    /** Its file can never be read. */
    breaks: () => fs.writeFileSync(path.join(folder, `${pid}.json`), '{'),
    /** As Claude Code does it: the file is emptied, and then written. */
    says: (change: Record<string, unknown>) =>
      fs.writeFileSync(
        path.join(folder, `${pid}.json`),
        JSON.stringify({
          pid,
          sessionId: `${MARK}-session`,
          cwd: path.join(config, `${MARK}-shop`),
          entrypoint: 'cli',
          name: `${MARK} title`,
          nameSource: 'user',
          token: `${MARK}-token`,
          procStart,
          statusUpdatedAt: Date.now(),
          ...change,
        })
      ),
  };
}

/** A client of the hub on this machine, that keeps the sessions as a page does. */
export async function follow(state: string, { port }: HubStatus) {
  const stream = openStream(port);
  onTestFinished(() => stream.leave());
  await stream.hello(await signIn(state, port));
  const all = () => {
    const sessions = new Map<string, AgentSession>();
    for (const message of stream.got) {
      if (message.type === 'snapshot')
        for (const session of message.sessions)
          sessions.set(session.id, session);
      if (message.type === 'changed' && message.topic === 'sessions')
        sessions.set(message.entity.id, message.entity);
      if (message.type === 'gone') sessions.delete(message.id);
    }
    return [...sessions.values()];
  };
  return {
    /** Until there are so many, and each is like this. By the label of their profile. */
    seesAll: async (
      count: number,
      change: Partial<AgentSession>,
      limitMs?: number
    ) => {
      const keys = Object.keys(change) as (keyof AgentSession)[];
      const found = await until(
        `there are ${count} sessions like ${JSON.stringify(change)}`,
        () => {
          const sessions = all();
          return (
            sessions.length === count &&
            sessions.every((one) =>
              keys.every((key) => one[key] === change[key])
            ) &&
            sessions
          );
        },
        limitMs
      );
      return new Map(found.map(({ profile, id }) => [profile, id]));
    },
    /** Every message that came. */
    got: stream.got,
    all,
    /** Until there is one session, and it is like this. */
    sees: (change: Partial<AgentSession>, limitMs?: number) =>
      until(
        `the one session is ${JSON.stringify(change)}`,
        () => {
          const [session, ...more] = all();
          return (
            more.length === 0 &&
            session &&
            Object.entries(change).every(
              ([key, value]) => session[key as keyof AgentSession] === value
            ) &&
            session
          );
        },
        limitMs
      ),
  };
}
