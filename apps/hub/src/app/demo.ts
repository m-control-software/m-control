import { AgentSession, Time } from '@m-control/contracts';
import { ConfigError } from '@m-control/core';
import type { Board } from './board';
import { type MadeUp, SCENES, type Scene, type SceneName } from './demo-scenes';

/**
 * The sessions of a demo hub (`mctl hub start --demo`). In such a hub nothing else puts a session on
 * the board, and in any other hub nothing here runs: a hub is all made up or all real.
 */

/** Between two frames of a scene that plays. */
export const FRAME_MS = 5000;

/** What `--demo` and `--demo=<scene>` say. undefined: it is not there, so this is no demo. */
export function sceneIn(args: readonly string[]): SceneName | undefined {
  const [option] = args.filter((arg) => /^--demo(=|$)/.test(arg));
  if (option === undefined) return undefined;
  const name = option === '--demo' ? 'day' : option.slice('--demo='.length);
  if (!isScene(name)) throw new ConfigError(NO_SUCH_SCENE);
  return name;
}

const isScene = (name: unknown): name is SceneName =>
  typeof name === 'string' && Object.hasOwn(SCENES, name);
const NO_SUCH_SCENE = `A demo has no such scene. It has: ${Object.keys(SCENES).join(', ')}.`;

export const framesOf = ({ then = [] }: Scene): number => then.length + 1;

/** The place of a session in its scene is its id, so that it is the same in every run. */
const idOf = (place: number) =>
  `00000000-0000-4000-8000-${String(place).padStart(12, '0')}`;

/**
 * Every session of one frame, when `at` is the time of that frame. All times are counted back from it,
 * and a status that did not change since an earlier frame is as much older. It throws for what the
 * contract refuses.
 */
export function frameOf(
  hubId: string,
  { first, then = [] }: Scene,
  frame: number,
  at: Date
): AgentSession[] {
  const back = (ms: number) => new Date(at.getTime() - ms).toISOString();
  return first.flatMap((begin, i) => {
    let session: MadeUp | null = begin;
    let since = 0;
    then.slice(0, frame).forEach((changes, before) => {
      const change = changes[i + 1];
      if (change === undefined) return;
      session = change && { ...(session ?? begin), ...change };
      if (change?.status) since = before + 1;
    });
    if (session === null) return [];
    const { age, ...known } = session as MadeUp;
    const statusSince =
      age === null ? null : back((frame - since) * FRAME_MS + age * 1000);
    return AgentSession.parse({
      ...known,
      hubId,
      id: idOf(i + 1),
      statusSince,
      // Nobody has read it since.
      readAt: known.status === 'stale' ? (statusSince ?? back(0)) : back(0),
    });
  });
}

/** Makes these the sessions of the board. One that stays is changed, and never gone in between. */
export function show(board: Board, sessions: readonly AgentSession[]): void {
  const ids = new Set(sessions.map(({ id }) => id));
  for (const { hubId, id } of board.all('sessions'))
    if (!ids.has(id)) board.removeSession(hubId, id);
  for (const session of sessions) board.putSession(session);
}

export interface DemoOptions {
  board: Board;
  hubId: string;
  now(): number;
  /** Calls once after so many milliseconds, unless what comes back is called before. */
  later(act: () => void, ms: number): () => void;
}

/** What came of a command on the local channel. */
export type Shown = { shown: true } | { error: string; message: string };

export class Demo {
  private stopWaiting = () => {};

  constructor(private readonly options: DemoOptions) {}

  /** Frame after frame, and from the beginning again after the last one. */
  play(scene: Scene): void {
    this.stop();
    const { board, hubId, now, later } = this.options;
    const begin = now();
    const go = (frame: number) => {
      const at = begin + frame * FRAME_MS;
      show(board, frameOf(hubId, scene, frame, new Date(at)));
      this.stopWaiting = later(
        () => {
          const isLast = frame + 1 >= framesOf(scene);
          // Or the machine has slept, and every time would be an old one.
          const isLate = now() > at + 2 * FRAME_MS;
          if (isLast || isLate) this.play(scene);
          else go(frame + 1);
        },
        // From the clock, so that the steps stay as long as the times say.
        Math.max(0, at + FRAME_MS - now())
      );
    };
    go(0);
  }

  stop(): void {
    this.stopWaiting();
    this.stopWaiting = () => {};
  }

  /**
   * The command `demo` of the local channel. With a frame or a time it is this and stays so. When it
   * refuses something, the demo goes on as before.
   */
  command({ scene: name, frame, at }: Record<string, unknown>): Shown {
    if (!isScene(name))
      return { error: 'NO_SUCH_SCENE', message: NO_SUCH_SCENE };
    const scene: Scene = SCENES[name];
    if (frame === undefined && at === undefined) {
      this.play(scene);
      return { shown: true };
    }
    const wanted = Number(frame ?? 0);
    const count = framesOf(scene);
    if (!Number.isInteger(wanted) || wanted < 0 || wanted >= count)
      return {
        error: 'NO_SUCH_FRAME',
        message: `The scene "${name}" has the frames 0 to ${count - 1}.`,
      };
    const { board, hubId, now } = this.options;
    const time = at === undefined ? new Date(now()) : timeOf(at);
    const sessions = time && tryFrame(hubId, scene, wanted, time);
    if (!sessions)
      return {
        error: 'NO_SUCH_TIME',
        message: 'Give the time in UTC, such as 2027-01-01T12:00:00.000Z.',
      };
    this.stop();
    show(board, sessions);
    return { shown: true };
  }
}

const timeOf = (at: unknown) =>
  Time.safeParse(at).success ? new Date(at as string) : undefined;

/** undefined when a time of it cannot be written down, as one before the year 0. */
function tryFrame(hubId: string, scene: Scene, frame: number, at: Date) {
  try {
    return frameOf(hubId, scene, frame, at);
  } catch {
    // The trial of the version has made every frame, so only the time can be the reason.
    return undefined;
  }
}
