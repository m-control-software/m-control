import { DEMO } from './demo-data';
import type { Session, Status } from './session';

const TURNS: readonly Status[] = ['working', 'idle', 'done', 'input'];

/** Stands in for the event stream of the hub: hands out a new list per change. */
export class DemoHub {
  private sessions: readonly Session[];
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private tick = 0;

  constructor(readonly size: 8 | 12 | 20) {
    this.sessions = DEMO[size];
  }

  readonly list = (): readonly Session[] => this.sessions;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  change(id: string, patch: Partial<Session>): void {
    this.publish(
      this.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  }

  start(title: string): void {
    const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    this.publish([
      ...this.sessions,
      {
        ...DEMO[8][1],
        id,
        title,
        repo: 'moss',
        status: 'starting',
        minutes: 0.1,
      },
    ]);
  }

  end(id: string): void {
    this.publish(this.sessions.filter((s) => s.id !== id));
  }

  /** One session changes per tick: its status, its age and when it was read. */
  feed(everyMs: number): void {
    this.stop();
    this.timer = setInterval(() => {
      const i = this.tick++;
      const s = this.sessions[i % this.sessions.length];
      this.change(s.id, {
        status: TURNS[i % TURNS.length],
        minutes: i % 29,
        read: `${i % 60} s`,
      });
    }, everyMs);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  private publish(sessions: readonly Session[]): void {
    this.sessions = sessions;
    for (const listener of this.listeners) listener();
  }
}

/** What the address of a demo page can set. */
export interface DemoOptions {
  size: 8 | 12 | 20;
  theme: 'dark' | 'light';
  mode: 'swap' | 'insert';
  still: boolean;
  phone: boolean;
  /** The board without the lane, as in the mockup's picture of every status. */
  alone: boolean;
  /** Shows one widget and nothing else. */
  widget: { kind: string; settings: Record<string, unknown> } | null;
}

export function demoOptions(search: string, phone: boolean): DemoOptions {
  const q = new URLSearchParams(search);
  const size = Number(q.get('size'));
  const kind = q.get('widget');
  return {
    widget: kind
      ? { kind, settings: JSON.parse(q.get('settings') ?? '{}') }
      : null,
    size: size === 12 || size === 20 ? size : 8,
    theme: q.get('theme') === 'light' ? 'light' : 'dark',
    mode: q.get('mode') === 'insert' ? 'insert' : 'swap',
    still: q.has('still'),
    phone,
    alone: phone || q.has('alone'),
  };
}

const COLUMNS = { 8: 4, 12: 6, 20: 5 } as const;

/** The columns of the board. On a phone held upright there are two, as in drag.css. */
export class Columns {
  private readonly upright = matchMedia('(max-aspect-ratio: 1/1)');

  constructor(private readonly options: DemoOptions) {}

  readonly now = (): number =>
    this.options.phone && this.upright.matches ? 2 : COLUMNS[this.options.size];

  readonly subscribe = (listener: () => void): (() => void) => {
    this.upright.addEventListener('change', listener);
    return () => this.upright.removeEventListener('change', listener);
  };
}

/** Lets the tests of both stacks play the hub. */
export function exposeHub(hub: DemoHub): void {
  Object.assign(globalThis, { demoHub: hub });
}
