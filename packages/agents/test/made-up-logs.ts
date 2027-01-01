import {
  ClaudeConversations,
  type ConversationFiles,
  type Sizes,
} from '../src/claude-conversations';
import type {
  ConversationAnswer,
  ConversationAsked,
} from '../src/conversation';
import { FakeClock } from './fake-clock';

/** The id that the agent gives the session of these tests. */
export const AGENT_ID = '11111111-aaaa';
export const HUB_ID = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';

/** A log that is only as large as it says: where nothing was put, it has `filler`. */
export interface BigLog {
  readonly size: number;
  readonly at: (from: number, to: number) => Buffer;
}
export interface MadeUpLog {
  content: string | Buffer | BigLog;
  changedAt?: number;
  isFile?: boolean;
}

const sizeOf = ({ content }: MadeUpLog) =>
  typeof content === 'string'
    ? Buffer.byteLength(content)
    : 'size' in content
      ? content.size
      : content.length;

/** The logs of a config folder, only in memory. It notes what is listed, looked at and read. */
export class MadeUpLogs implements ConversationFiles {
  readonly clock = new FakeClock();
  /** By folder and name. null: there is no `projects`. */
  logs: Record<string, MadeUpLog> | null = {};
  lists = 0;
  looked: string[] = [];
  /** The place and the size of each part that was read. */
  reads: [number, number][] = [];
  backs = 0;
  /** Before each answer of this, whatever a test wants. */
  before: (what: 'folders' | 'look' | 'read') => unknown = () => undefined;
  onBack: () => void = () => undefined;

  readonly of: ClaudeConversations;

  constructor(content?: MadeUpLog['content'], sizes?: Sizes) {
    this.of = new ClaudeConversations({
      files: this,
      clock: this.clock,
      giveBack: async () => {
        this.backs += 1;
        this.onBack();
      },
      sizes,
    });
    if (content !== undefined) this.put(content);
  }

  put(
    content: MadeUpLog['content'],
    folder = 'one',
    more: Partial<MadeUpLog> = {}
  ) {
    this.logs = {
      ...this.logs,
      [`${folder}/${AGENT_ID}.jsonl`]: { content, changedAt: 1, ...more },
    };
  }

  async folders() {
    await this.before('folders');
    this.lists += 1;
    return (
      this.logs && [
        ...new Set(Object.keys(this.logs).map((n) => n.split('/')[0])),
      ]
    );
  }
  async look(folder: string, name: string) {
    await this.before('look');
    this.looked.push(folder);
    const log = this.logs?.[`${folder}/${name}`];
    if (!log) return null;
    const { isFile = true, changedAt = 1 } = log;
    return { isFile, bytes: sizeOf(log), changedAt };
  }
  async readAt(folder: string, name: string, from: number, bytes: number) {
    await this.before('read');
    this.reads.push([from, bytes]);
    const log = this.logs?.[`${folder}/${name}`];
    if (!log) return null;
    const { content } = log;
    return typeof content !== 'string' && 'size' in content
      ? content.at(from, Math.min(content.size, from + bytes))
      : Buffer.from(content as string).subarray(from, from + bytes);
  }

  /** One request, as the one of a client that has nothing yet. */
  ask(
    more: Partial<ConversationAsked> = {},
    signal = new AbortController().signal
  ): Promise<ConversationAnswer> {
    this.reads = [];
    this.looked = [];
    this.backs = 0;
    return this.of.read(
      {
        hubId: HUB_ID,
        id: 'session',
        agentId: AGENT_ID,
        since: 'a',
        before: null,
        after: null,
        ...more,
      },
      signal
    );
  }
}
