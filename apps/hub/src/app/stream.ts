import {
  CONTRACT_VERSION,
  type Device,
  type Notice,
  StreamMessage,
} from '@m-control/contracts';
import { type Numbered, newsFor } from '../domain/changes';
import {
  type TopicName,
  noticesFor,
  viewOf,
  wasPulledBack,
} from '../domain/view';
import type { Board } from './board';

/** What only an adapter can do: a place in the stream as a text that nobody can read. */
export interface Cursors {
  seal(number: number, device: Device): string;
  /** undefined: it is none that this run of the hub has made for this device. */
  open(cursor: string, device: Device): number | undefined;
}

/** One connection. How it gets its messages is a matter of the transport. */
export interface Client {
  send(message: StreamMessage): void;
  /** Called when a later message could not be made. Nobody else notices it. */
  fail(fault: unknown): void;
}

export interface StreamOptions {
  board: Board;
  hubId: string;
  /** When this hub was started, in UTC. */
  startedAt: string;
  /** The sessions of this hub are made up. */
  isDemo: boolean;
  /** What was wrong when this hub started. */
  notices: Notice[];
  cursors: Cursors;
  /**
   * `after`: the number in the cursor when it is too old, or when something that came after it
   * was pulled back since. null: nobody can read it.
   */
  onNotResumed(deviceId: string, after: number | null): void;
}

/**
 * The event stream, without a word about how it travels. Whoever calls it has found out before
 * which device it is: see decide().
 */
export class EventStream {
  constructor(private readonly options: StreamOptions) {}

  /**
   * Sends `start`, then what the client has missed or a snapshot, and from then on every change
   * that it may see, until the function that comes back is called.
   *
   * All of the beginning happens in one go, so no change can come in between: none is missing,
   * and none comes twice.
   */
  open(device: Device, cursor: string | null, client: Client): () => void {
    const { board, hubId, startedAt, isDemo, notices, cursors, onNotResumed } =
      this.options;
    // Everything that leaves goes through the contract, which drops what is not in it.
    const say = (message: unknown) => client.send(StreamMessage.parse(message));
    const tell = (change: Numbered) => {
      const news = newsFor(device, change);
      if (news) say({ ...news, cursor: cursors.seal(change.number, device) });
    };
    const visible = (topic: TopicName) =>
      board.all(topic).flatMap((entity) => viewOf(device, topic, entity) ?? []);

    const after = cursor === null ? undefined : cursors.open(cursor, device);
    let missed = after === undefined ? undefined : board.since(after);
    // What it missed may be more than it may see by now, such as the title of a session that is
    // local-only since. Then nothing is told again, and the snapshot has what is true now.
    const isTooMuch = (change: Numbered) =>
      newsFor(device, change)?.type === 'changed' &&
      wasPulledBack(
        device,
        change.topic,
        change.after!,
        board.now(change.topic, change.after!)
      );
    if (missed?.some(isTooMuch)) missed = undefined;
    if (cursor !== null && missed === undefined)
      onNotResumed(device.id, after ?? null);
    say({
      type: 'start',
      contractVersion: CONTRACT_VERSION,
      hubId,
      startedAt,
      demo: isDemo,
      resumed: missed !== undefined,
      notices: noticesFor(device, notices),
    });
    if (missed) missed.forEach(tell);
    else
      say({
        type: 'snapshot',
        cursor: cursors.seal(board.last, device),
        sessions: visible('sessions'),
        devices: visible('devices'),
        settings: visible('settings')[0] ?? null,
      });
    return board.listen((change) => {
      try {
        tell(change);
      } catch (err) {
        client.fail(err);
      }
    });
  }
}
