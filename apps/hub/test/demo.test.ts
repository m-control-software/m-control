import { AgentSession, SessionStatus } from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { Board } from '../src/app/board';
import {
  Demo,
  FRAME_MS,
  frameOf,
  framesOf,
  sceneIn,
  show,
} from '../src/app/demo';
import { SCENES, type Scene } from '../src/app/demo-scenes';
import { HUB, idOf, sessionOf } from './entities';

/** What a demo hub shows. The hub itself: test/hub-demo.int.test.ts. */

const AT = new Date('2027-01-01T12:00:00.000Z');
const scenes = Object.entries<Scene>(SCENES);
const before = (ms: number, at = AT) =>
  new Date(at.getTime() - ms).toISOString();
const MIN = 60_000;

const everyFrame = scenes.flatMap(([name, scene]) =>
  Array.from({ length: framesOf(scene) }, (_, frame) => ({
    name: `${name}, frame ${frame}`,
    sessions: frameOf(HUB, scene, frame, AT),
  }))
);
const statusesOf = (frame: number) =>
  frameOf(HUB, SCENES.day, frame, AT).map(({ status }) => status);

describe('every frame of every scene', () => {
  it.each(everyFrame)(
    'has sessions of the contract, and the same each time: $name',
    ({ name, sessions }) => {
      for (const session of sessions)
        expect(AgentSession.parse(session)).toEqual(session);
      expect(everyFrame.find((one) => one.name === name)?.sessions).toEqual(
        sessions
      );
      // By their place, and without a gap: so a board that was at any other frame has them in the
      // same order.
      expect(sessions.map(({ id }) => id)).toEqual(
        sessions.map((_, i) => idOf(i + 1))
      );
    }
  );

  it('claims no reading that is newer than its status when that one was lost', () => {
    const lost = everyFrame
      .flatMap(({ sessions }) => sessions)
      .filter(({ status }) => status === 'stale');
    expect(lost.length).toBeGreaterThan(5);
    for (const { readAt, statusSince } of lost)
      expect(readAt).toBe(statusSince);
  });
});

describe('the scenes', () => {
  it('have as many sessions as their names say', () => {
    const counts = scenes.map(([name, { first }]) => [name, first.length]);
    expect(Object.fromEntries(counts)).toMatchObject({
      day: 8,
      one: 1,
      twenty: 20,
      empty: 0,
    });
    // The design has no place for more.
    for (const [name, count] of counts)
      expect(count, `${name}`).toBeLessThan(21);
  });

  it('show every status, and every field that can be missing', () => {
    const sessions = frameOf(HUB, SCENES['every-status'], 0, AT);
    const all = (field: keyof AgentSession) =>
      new Set(sessions.map((session) => session[field]));
    expect(all('status')).toEqual(new Set(SessionStatus.options));
    expect(all('agent')).toEqual(new Set(AgentSession.shape.agent.options));
    expect(all('surface')).toEqual(
      new Set([...AgentSession.shape.surface.unwrap().options, null])
    );
    const known = AgentSession.shape.lastStatus.unwrap().options;
    const lost = sessions.filter(({ status }) => status === 'stale');
    expect(new Set(lost.map(({ lastStatus }) => lastStatus))).toEqual(
      new Set([...known, null])
    );
    expect(all('verified')).toEqual(new Set([true, false]));
    for (const field of [
      'profile',
      'project',
      'title',
      'branch',
      'statusSince',
    ] as const)
      expect(all(field), field).toContain(null);
  });

  it('are named by --demo, and nothing else is', () => {
    expect(sceneIn([])).toBeUndefined();
    expect(sceneIn(['--check', '--demonstration'])).toBeUndefined();
    expect(sceneIn(['--demo'])).toBe('day');
    expect(sceneIn(['x', '--demo=every-status'])).toBe('every-status');
    for (const name of ['', 'nope', 'toString', '__proto__'])
      expect(() => sceneIn([`--demo=${name}`]), name).toThrow(
        'day, one, twenty, empty, every-status, long-names, open-session'
      );
  });
});

describe('the times of a frame', () => {
  it('are counted back from the given one', () => {
    const [first, second] = frameOf(HUB, SCENES.day, 0, AT);
    expect(first).toMatchObject({
      status: 'awaiting-permission',
      statusSince: before(2 * MIN),
      readAt: AT.toISOString(),
    });
    expect(second.statusSince).toBe(before(12 * MIN));
  });

  it('leave a status that did not change as old as it is', () => {
    for (let frame = 1; frame < framesOf(SCENES.day); frame++) {
      const at = new Date(AT.getTime() + FRAME_MS);
      const earlier = frameOf(HUB, SCENES.day, frame - 1, AT);
      const now = frameOf(HUB, SCENES.day, frame, at);
      for (const [i, session] of now.entries()) {
        const isSame = session.status === earlier[i].status;
        expect(session.statusSince, `${frame}, ${i}`).toBe(
          isSame ? earlier[i].statusSince : at.toISOString()
        );
      }
    }
  });
});

describe('show', () => {
  it('leaves exactly these on the board, and takes none away that stays', () => {
    const board = new Board();
    board.putSession(sessionOf(1, { hubId: HUB }));
    board.putSession(sessionOf(99));
    const seen: string[] = [];
    board.listen(({ topic, after, before }) => {
      if (topic !== 'sessions') return;
      const { id } = (after ?? before)!;
      seen.push(`${after ? 'put' : 'gone'} ${Number(id.slice(-12))}`);
    });
    const sessions = frameOf(HUB, SCENES.day, 0, AT).slice(0, 2);
    show(board, sessions);
    expect(board.all('sessions')).toEqual(sessions);
    expect(seen).toEqual(['gone 99', 'put 1', 'put 2']);
    show(board, sessions);
    expect(seen).toHaveLength(3);
  });
});

describe('a demo', () => {
  let board: Board;
  let demo: Demo;
  let clock: number;
  let waiting: { act: () => void; at: number }[];

  beforeEach(() => {
    board = new Board();
    clock = AT.getTime();
    waiting = [];
    demo = new Demo({
      board,
      hubId: HUB,
      now: () => clock,
      later: (act, ms) => {
        const one = { act, at: clock + ms };
        waiting.push(one);
        return () => {
          waiting = waiting.filter((other) => other !== one);
        };
      },
    });
  });
  /** Lets the time pass, and gives how often the demo did something. */
  const pass = (ms: number): number => {
    const end = clock + ms;
    let count = 0;
    while (waiting[0]?.at <= end) {
      const [{ act, at }] = waiting.splice(0, 1);
      clock = at;
      act();
      count += 1;
    }
    clock = end;
    return count;
  };
  const statuses = () => board.all('sessions').map(({ status }) => status);

  it('plays one frame after the other, and then all of them again', () => {
    demo.play(SCENES.day);
    const count = framesOf(SCENES.day);
    for (let round = 0; round < 3; round++)
      for (let frame = 0; frame < count; frame++) {
        expect(statuses(), `${round}, ${frame}`).toEqual(statusesOf(frame));
        const ids = board.all('sessions').map(({ id }) => id);
        expect(ids).toEqual([...ids].sort());
        expect(pass(FRAME_MS)).toBe(1);
      }
    expect(waiting).toHaveLength(1);
  });

  it('changes something each time', () => {
    for (let frame = 1; frame < framesOf(SCENES.day); frame++)
      expect(statusesOf(frame)).not.toEqual(statusesOf(frame - 1));
  });

  it('keeps a scene without other frames fresh, and its waits as they are', () => {
    demo.play(SCENES.one);
    pass(60 * MIN);
    const [session] = board.all('sessions');
    const now = new Date(clock);
    expect(session.readAt).toBe(now.toISOString());
    expect(session.statusSince).toBe(before(2 * MIN, now));
  });

  it('begins anew when the machine has slept, and shows no old time', () => {
    demo.play(SCENES.day);
    // The timer comes only now.
    clock += 8 * 60 * MIN;
    waiting.splice(0, 1)[0].act();
    expect(statuses()).toEqual(statusesOf(0));
    expect(board.all('sessions')[0].readAt).toBe(new Date(clock).toISOString());
  });

  it('shows one frame on command, and changes nothing after that', () => {
    demo.play(SCENES.day);
    const at = '2030-05-05T05:05:05.000Z';
    expect(demo.command({ scene: 'day', frame: 2, at })).toEqual({
      shown: true,
    });
    expect(board.all('sessions')).toEqual(
      frameOf(HUB, SCENES.day, 2, new Date(at))
    );
    expect(pass(60 * MIN)).toBe(0);
  });

  it('stands still with a frame or a time alone, and plays with neither', () => {
    demo.command({ scene: 'day', frame: 1 });
    expect(statuses()).toEqual(statusesOf(1));
    expect(board.all('sessions')[0].readAt).toBe(AT.toISOString());
    expect(waiting).toHaveLength(0);
    demo.command({ scene: 'twenty', at: AT.toISOString() });
    expect(statuses()).toHaveLength(20);
    expect(waiting).toHaveLength(0);
    demo.command({ scene: 'day' });
    expect(statuses()).toEqual(statusesOf(0));
    expect(pass(FRAME_MS)).toBe(1);
  });

  it.each([
    ['NO_SUCH_SCENE', {}],
    ['NO_SUCH_SCENE', { scene: 'nope' }],
    ['NO_SUCH_SCENE', { scene: ['day'] }],
    ['NO_SUCH_FRAME', { scene: 'day', frame: 6 }],
    ['NO_SUCH_FRAME', { scene: 'day', frame: -1 }],
    ['NO_SUCH_FRAME', { scene: 'day', frame: 0.5 }],
    ['NO_SUCH_FRAME', { scene: 'day', frame: 'x' }],
    ['NO_SUCH_FRAME', { scene: 'one', frame: 1 }],
    ['NO_SUCH_TIME', { scene: 'day', at: 'now' }],
    ['NO_SUCH_TIME', { scene: 'day', at: 5 }],
    ['NO_SUCH_TIME', { scene: 'day', at: '2027-01-01T12:00:00+01:00' }],
    // Two minutes before it there is no year to write.
    ['NO_SUCH_TIME', { scene: 'day', at: '0000-01-01T00:00:00Z' }],
  ])('answers %s to %j, and goes on as before', (error, request) => {
    demo.play(SCENES.day);
    expect(demo.command(request)).toEqual({
      error,
      message: expect.any(String),
    });
    expect(statuses()).toEqual(statusesOf(0));
    expect(pass(FRAME_MS)).toBe(1);
    expect(statuses()).toEqual(statusesOf(1));
  });

  it('ends when the hub stops', () => {
    demo.play(SCENES.day);
    demo.stop();
    expect(waiting).toHaveLength(0);
  });
});
