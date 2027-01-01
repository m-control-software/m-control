import {
  AgentSession,
  KnownDevice,
  SharedSettings,
} from '@m-control/contracts';
import { type Change, type Numbered, Ring } from '../domain/changes';
import type { Entities, TopicName } from '../domain/view';

/** How many changes a client can miss and still go on. A megabyte at most. */
export const RING_SIZE = 1000;

/** A session as somebody has seen it. null: nobody has said who may see it. */
export type SeenSession = Omit<AgentSession, 'sensitivity'> & {
  sensitivity: AgentSession['sensitivity'] | null;
};

/** An entity by its names. The settings have no id: a hub has one of them. */
interface Named {
  hubId: string;
  id?: string;
}

const keyOf = ({ hubId, id = '' }: Named) => `${hubId} ${id}`;

/**
 * What the hub shows right now, whole and for nobody in particular: who may see what of it is
 * decided in viewOf(). In memory only. Every start of the hub begins with an empty one.
 */
export class Board {
  private readonly entities: {
    [Topic in TopicName]: Map<string, Entities[Topic]>;
  } = { sessions: new Map(), devices: new Map(), settings: new Map() };
  private readonly ring: Ring;
  private readonly waiting = new Set<(change: Numbered) => void>();

  constructor(ringSize = RING_SIZE) {
    this.ring = new Ring(ringSize);
  }

  /**
   * The one way for a session onto the board, with all that is known of it: a new one, and one
   * that has changed. One whose sensitivity nobody set stays on this machine. It throws for
   * what is no session, and a field that the contract does not have is left out.
   */
  putSession(session: SeenSession): void {
    const sensitivity = session.sensitivity ?? 'local-only';
    this.put('sessions', AgentSession.parse({ ...session, sensitivity }));
  }

  /** The hub does not show this session any more. One that has ended is still shown. */
  removeSession(hubId: string, id: string): void {
    this.remove('sessions', hubId, id);
  }

  putDevice(device: KnownDevice): void {
    this.put('devices', KnownDevice.parse(device));
  }

  /** Its own streams have to be closed before: it is not told that it is gone. */
  removeDevice(hubId: string, id: string): void {
    this.remove('devices', hubId, id);
  }

  /** Before anybody listens, and then after every change. They are never taken off. */
  putSettings(settings: SharedSettings): void {
    this.put('settings', SharedSettings.parse(settings));
  }

  /** The entity as it is now. undefined: it is not shown any more. */
  now<Topic extends TopicName>(
    topic: Topic,
    named: Named
  ): Entities[Topic] | undefined {
    return this.entities[topic].get(keyOf(named));
  }

  all<Topic extends TopicName>(topic: Topic): Entities[Topic][] {
    return [...this.entities[topic].values()];
  }

  /** The number of the latest change. */
  get last(): number {
    return this.ring.last;
  }

  /** Every change after this one. undefined: the board does not have all of them any more. */
  since(number: number): Numbered[] | undefined {
    return this.ring.since(number);
  }

  /** Calls for every change from now on, in order. Whoever listens must not throw. */
  listen(listener: (change: Numbered) => void): () => void {
    this.waiting.add(listener);
    return () => this.waiting.delete(listener);
  }

  get listeners(): number {
    return this.waiting.size;
  }

  private put<Topic extends TopicName>(
    topic: Topic,
    after: Entities[Topic]
  ): void {
    const entities = this.entities[topic];
    const key = keyOf(after);
    const before = entities.get(key);
    // Both went through the schema, so their fields are in the same order.
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    entities.set(key, after);
    this.tell({ topic, before, after } as Change);
  }

  private remove(topic: TopicName, hubId: string, id: string): void {
    const key = keyOf({ hubId, id });
    const before = this.entities[topic].get(key);
    if (before === undefined) return;
    this.entities[topic].delete(key);
    this.tell({ topic, before, after: undefined } as Change);
  }

  private tell(change: Change): void {
    const numbered = this.ring.push(change);
    for (const listener of this.waiting) listener(numbered);
  }
}
