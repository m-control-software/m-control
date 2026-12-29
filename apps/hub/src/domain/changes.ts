import type { Device, StreamMessage } from '@m-control/contracts';
import { type Entities, type TopicName, viewOf } from './view';

/** One entity before and after. undefined: there was none, or there is none any more. */
export type ChangeOf<Topic extends TopicName> = {
  topic: Topic;
  before: Entities[Topic] | undefined;
  after: Entities[Topic] | undefined;
};
export type Change = { [Topic in TopicName]: ChangeOf<Topic> }[TopicName];
export type Numbered = Change & { number: number };

/**
 * The latest changes, each with its number in this run of the hub. In memory only, because
 * every start begins a new history: a number says nothing in another one.
 */
export class Ring {
  private readonly changes: Numbered[] = [];
  /** The number of the latest change. 0: there was none yet. */
  last = 0;

  constructor(private readonly size: number) {}

  get length(): number {
    return this.changes.length;
  }

  push(change: Change): Numbered {
    this.last += 1;
    const numbered = { ...change, number: this.last };
    this.changes.push(numbered);
    if (this.changes.length > this.size) this.changes.shift();
    return numbered;
  }

  /** Every change after this one, in order. undefined: some of them are not here any more. */
  since(number: number): Numbered[] | undefined {
    const missed = this.last - number;
    if (missed < 0 || missed > this.changes.length) return undefined;
    return this.changes.slice(this.changes.length - missed);
  }
}

type News = Extract<StreamMessage, { type: 'changed' | 'gone' }>;
/** A message that has no cursor yet. */
type WithoutCursor<Message> = Message extends unknown
  ? Omit<Message, 'cursor'>
  : never;

/**
 * What one change means for one device, and undefined when that is nothing. It is decided from
 * this change alone, so it is the same at the moment itself and when a client comes back later.
 *
 * A device never learns of what it may not see, not even that something was left out.
 */
export function newsFor(
  device: Device,
  { topic, before, after }: Change
): WithoutCursor<News> | undefined {
  const see = (entity: Entities[TopicName] | undefined) =>
    entity && viewOf(device, topic, entity);
  const [had, has] = [see(before), see(after)];
  if (has === undefined) {
    if (had === undefined) return undefined;
    const { hubId, id } = had;
    // Only a session can go today: the contract has no such message for a device, so sending
    // one fails. Whoever lets a device go adds it there.
    return { type: 'gone', topic, hubId, id } as WithoutCursor<News>;
  }
  if (JSON.stringify(had) === JSON.stringify(has)) return undefined;
  return { type: 'changed', topic, entity: has } as WithoutCursor<News>;
}
