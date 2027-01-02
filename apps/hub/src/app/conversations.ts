import type { ConversationPart, ConversationPlace } from '@m-control/agents';
import {
  ConversationEntry,
  type ConversationQuery,
  type Device,
  type SessionConversation,
} from '@m-control/contracts';
import { mayReadConversation } from '../domain/view';
import { type WhoHasIt, itsSession } from './its-session';
import { Refused } from './refused';

/**
 * Where the conversations of this hub come from: the sources of a real one, or what a demo has made up.
 * It never throws, and says with a word of the contract why there is none.
 */
export type ReadConversation = (
  id: string,
  place: ConversationPlace
) => Promise<ConversationPart>;

/**
 * How many entries of one answer the contract refused, and of the first one which field and how. Both are words
 * of the contract, and never of a log.
 */
export interface LeftOut {
  readonly entries: number;
  readonly field: string;
  readonly is: string;
}

export interface ConversationsOptions extends WhoHasIt {
  read: ReadConversation;
  onLeftOut(why: LeftOut): void;
}

/**
 * The conversation of a session for whoever may have it. The text of it goes through here into the one
 * answer, and is kept nowhere: not in a field, not in the log, not in an error.
 */
export class Conversations {
  constructor(private readonly options: ConversationsOptions) {}

  async read(
    device: Device | null,
    { session: id, before, after }: ConversationQuery
  ): Promise<SessionConversation> {
    if (before !== undefined && after !== undefined)
      throw new Refused(
        'INVALID_REQUEST',
        'The query has both before and after. Send one of them, or none for the end of the conversation.'
      );
    const { hubId } = this.options.devices;
    this.refuseOthers(device, id);
    const part = await this.options.read(id, {
      before: before ?? null,
      after: after ?? null,
    });
    // It can have been removed, and the session can be gone, while the request waited.
    this.refuseOthers(device, id);
    return { hubId, id, ...part, entries: this.goodOf(part.entries) };
  }

  /**
   * One entry that the contract refuses would take the whole conversation away, for as long as it is in what is
   * asked for. What makes them reads hostile text, so it is left out, and the log says so.
   */
  private goodOf(entries: readonly ConversationEntry[]): ConversationEntry[] {
    const issues: { path: PropertyKey[]; code: string }[] = [];
    const good = entries.filter((entry) => {
      const { success, error } = ConversationEntry.safeParse(entry);
      if (!success) issues.push(error.issues[0]);
      return success;
    });
    if (issues.length > 0) {
      const [{ path, code }] = issues;
      this.options.onLeftOut({
        entries: issues.length,
        field: path.join('.'),
        is: code,
      });
    }
    return good;
  }

  private refuseOthers(device: Device | null, id: string): void {
    itsSession(this.options, device, id, mayReadConversation);
  }
}
