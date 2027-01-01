import type {
  AgentSession,
  Device,
  KnownDevice,
  SharedSettings,
  StreamMessage,
} from '@m-control/contracts';
import { expect, it } from 'vitest';
import { newCursors } from '../src/adapters/cursor';
import { Board } from '../src/app/board';
import { EventStream } from '../src/app/stream';
import { HUB, deviceOf, idOf, knownOf, sessionOf } from './entities';

/**
 * A hub and its clients in random order, with what goes wrong in between: lost connections,
 * messages that never arrived, cursors that are damaged, old or of another device, restarts.
 * After every step each client that is connected has exactly what it may have. It got no
 * message that told it nothing, and none with more than it may see at the moment of sending.
 *
 * What a client may have is written down here once more and in another way, so that a mistake
 * in viewOf() is found too.
 */

const STEPS = 10_000;
/** Small, so that a cursor is too old now and then. */
const RING = 12;
const STATUSES = ['working', 'idle', 'awaiting-input', 'ended'] as const;
const SENSITIVITIES = ['local-only', 'status-only', 'full', null] as const;

const DEVICES = [
  deviceOf(101, 'this-machine', 'status', 'content', 'admin'),
  deviceOf(102, 'this-machine', 'status'),
  deviceOf(103, 'elsewhere', 'status', 'content'),
  deviceOf(104, 'elsewhere', 'status', 'admin'),
];

/** mulberry32: the same numbers for the same seed, on every machine. */
function randomFrom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (n: number) => Math.floor(next() * n);
  return {
    below,
    oneOf: <T>(list: readonly T[]): T => list[below(list.length)],
  };
}

/** The rules in the words of the spec. */
function mayHave(
  device: Device,
  session: AgentSession
): AgentSession | undefined {
  const isElsewhere = device.place === 'elsewhere';
  if (isElsewhere && session.sensitivity === 'local-only') return undefined;
  if (
    device.scopes.includes('content') &&
    (!isElsewhere || session.sensitivity === 'full')
  )
    return session;
  return { ...session, profile: null, title: null, branch: null };
}

const textOf = (entities: Map<string, unknown>) =>
  JSON.stringify([...entities].sort(([a], [b]) => (a < b ? -1 : 1)));

/** It does what the contract says, and nothing else. */
class Client {
  has = new Map<string, unknown>();
  cursor: string | null = null;
  leave: (() => void) | undefined;
  resumed = 0;
  snapshots = 0;
  gone = 0;
  needless = 0;
  tooMuch = 0;

  /** `now`: the session as it is true at this moment. */
  constructor(
    readonly device: Device,
    private readonly now: (id: string) => AgentSession | undefined
  ) {}

  /** The branch is never null here, so it says whether there is content. */
  private check(sent: AgentSession) {
    const session = this.now(sent.id);
    const visible = session && mayHave(this.device, session);
    if (!visible || (visible.branch === null && sent.branch !== null))
      this.tooMuch += 1;
  }

  /** `limit`: the connection is lost after so many messages. */
  connect(stream: EventStream, cursor: string | null, limit: number) {
    let left = limit;
    this.leave = stream.open(this.device, cursor, {
      send: (message) => {
        if (left <= 0) return;
        left -= 1;
        this.take(message);
        if (left <= 0) this.lose();
      },
      fail: (fault) => {
        throw fault;
      },
    });
    if (left <= 0) this.lose();
  }

  lose() {
    this.leave?.();
    this.leave = undefined;
  }

  private take(message: StreamMessage) {
    if (message.type === 'start') {
      if (message.resumed) this.resumed += 1;
      return;
    }
    this.cursor = message.cursor;
    if (message.type === 'snapshot')
      message.sessions.forEach((one) => this.check(one));
    if (message.type === 'changed' && message.topic === 'sessions')
      this.check(message.entity);
    if (message.type === 'snapshot') {
      this.snapshots += 1;
      const { sessions, devices, settings } = message;
      this.has = new Map([...sessions, ...devices].map((one) => [one.id, one]));
      if (settings) this.has.set('settings', settings);
      return;
    }
    const before = textOf(this.has);
    if (message.type === 'gone') {
      this.gone += 1;
      this.has.delete(message.id);
    } else if (message.topic === 'settings')
      this.has.set('settings', message.entity);
    else this.has.set(message.entity.id, message.entity);
    if (textOf(this.has) === before) this.needless += 1;
  }
}

it.each([1, 2, 3])('a board is never wrong, with the seed %d', (seed) => {
  const { below, oneOf } = randomFrom(seed);
  /** What is true, kept apart from the board. */
  const sessions = new Map<string, AgentSession>();
  const clients = DEVICES.map(
    (device) => new Client(device, (id) => sessions.get(id))
  );
  const devices = new Map<string, KnownDevice>();
  let settings: SharedSettings = { hubId: HUB, alertMin: 10, takeoverMin: 30 };
  /** Cursors that a client may not go on from, each with whose it was and in which run. */
  const cursors = [
    { cursor: null as string | null, of: '', run: 0 },
    { cursor: 'made up', of: '', run: 0 },
  ];
  let run = 0;

  const start = () => {
    const board = new Board(RING);
    for (const session of sessions.values()) board.putSession(session);
    for (const device of devices.values()) board.putDevice(device);
    board.putSettings(settings);
    const stream = new EventStream({
      board,
      hubId: HUB,
      startedAt: '2026-12-30T08:00:00.000Z',
      isDemo: false,
      notices: [],
      cursors: newCursors(),
      onNotResumed: () => undefined,
    });
    return { board, stream };
  };
  let hub = start();

  const changeSession = () => {
    const id = idOf(below(5));
    const known = sessions.get(id);
    if (known && below(12) === 0) {
      sessions.delete(id);
      hub.board.removeSession(HUB, id);
      return;
    }
    const next = { ...(known ?? sessionOf(0)), id };
    const sensitivity =
      !known || below(4) === 0 ? oneOf(SENSITIVITIES) : next.sensitivity;
    if (below(2) === 0) next.status = oneOf(STATUSES);
    if (below(2) === 0) next.title = oneOf(['one', 'two', null]);
    // First, so that it is true when the messages come.
    sessions.set(id, { ...next, sensitivity: sensitivity ?? 'local-only' });
    hub.board.putSession({ ...next, sensitivity });
  };

  for (let step = 0; step < STEPS; step += 1) {
    const client = oneOf(clients);
    const what = below(1000);
    if (what < 5) {
      for (const each of clients) each.lose();
      hub = start();
      run += 1;
    } else if (what < 15) {
      // A few of them come again as they are, and that is no news.
      const device = knownOf(200 + below(10));
      devices.set(device.id, device);
      hub.board.putDevice(device);
    } else if (what < 22) {
      const id = idOf(200 + below(10));
      devices.delete(id);
      hub.board.removeDevice(HUB, id);
    } else if (what < 40) {
      // One in four is as before, and that is no news either.
      settings = { ...settings, alertMin: 10 + below(4) };
      hub.board.putSettings(settings);
    } else if (what < 150) {
      client.lose();
    } else if (what < 400) {
      if (client.leave) continue;
      const { id } = client.device;
      cursors.push({ cursor: client.cursor, of: id, run });
      const isOdd = below(10) === 0;
      const odd = cursors.filter((one) => one.of !== id || one.run !== run);
      const { resumed } = client;
      const limit = below(5) === 0 ? 1 + below(4) : Infinity;
      client.connect(
        hub.stream,
        isOdd ? oneOf(odd).cursor : client.cursor,
        limit
      );
      if (isOdd) expect(client.resumed, `step ${step}`).toBe(resumed);
    } else changeSession();

    for (const { device, has, leave } of clients) {
      if (!leave) continue;
      const right = new Map<string, unknown>(
        device.scopes.includes('admin') ? devices : []
      );
      for (const [id, session] of sessions) {
        const visible = mayHave(device, session);
        if (visible) right.set(id, visible);
      }
      right.set('settings', settings);
      if (textOf(has) !== textOf(right))
        expect(has, `step ${step}, device ${device.id}`).toEqual(right);
    }
  }
  for (const { needless, tooMuch, resumed, snapshots, gone } of clients) {
    expect({ needless, tooMuch }).toEqual({ needless: 0, tooMuch: 0 });
    // Or this would show nothing.
    expect(Math.min(resumed, snapshots, gone)).toBeGreaterThan(20);
  }
});
