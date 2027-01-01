import {
  type Device,
  ERROR_STATUS,
  type ErrorCode,
  type KnownDevice,
} from '@m-control/contracts';
import type { AuditEntry } from './audit';
import { Refused } from './refused';

/** What a client gets, as it is kept for a request that comes again. */
export interface Answer {
  status: number;
  /** JSON. It names ids and states, never a title, a branch or a text: it is kept for a day. */
  content: string;
  outcome: 'ok' | ErrorCode;
}

export const refusal = (code: ErrorCode, message: string): Answer => ({
  status: ERROR_STATUS[code],
  content: JSON.stringify({ code, message }),
  outcome: code,
});

export interface ActionRequest {
  /** A key belongs to the device. The same one of another device is another request. */
  device: AuditEntry['device'];
  key: string;
  /** The name of the route. */
  action: string;
  /** What it is about, for the audit: names from the contract, and nothing of the body. */
  subject: string;
  /** Of the body, which itself is never kept. */
  digest: string;
}

export interface KnownAction {
  action: string;
  digest: string;
  /** null: it began, and nobody knows how it ended. */
  answer: Pick<Answer, 'status' | 'content'> | null;
}

/** What is known of actions after a restart. Everything is on the disk when a call returns. */
export interface ActionLog {
  find(deviceId: string, key: string): KnownAction | undefined;
  /** Writes the key and the record for the audit, both or none. Gives the number of the record. */
  begin(request: ActionRequest, at: Date): number;
  /**
   * Writes the answer next to the key and the outcome into the record, both or none. Throws also
   * when the key is not there any more.
   */
  finish(request: ActionRequest, record: number, answer: Answer): void;
  /** The answer for an action that a hub has begun which is not there any more. */
  giveUp(deviceId: string, key: string, answer: Answer): void;
}

export interface ActionsOptions {
  log: ActionLog;
  digest(text: string): string;
  clientOf(deviceId: string): KnownDevice['client'];
  /** The client gets its answer, but the next hub will not know it. */
  onNotSaved(action: string, fault: unknown): void;
}

type Known = Pick<KnownAction, 'action' | 'digest'>;

/**
 * Runs each action once, however often its request comes. The key is on the disk before the
 * action begins, so a request that comes again finds it, also after a crash.
 */
export class Actions {
  /** Those that this hub has begun and that are not saved in full. */
  private readonly running = new Map<
    string,
    Known & { answer: Promise<Answer> }
  >();

  constructor(private readonly options: ActionsOptions) {}

  /**
   * The answer of `act`, which never rejects, or the one of an earlier request with this key.
   * Until the key is written, nothing here waits, so two requests at once cannot both be the
   * first one. Rejects when the key could not be written: nothing ran then.
   */
  async run(
    { id, place, scopes }: Device,
    { action, subject }: Pick<ActionRequest, 'action' | 'subject'>,
    body: { idempotencyKey: string },
    act: () => Promise<Answer>
  ): Promise<Pick<Answer, 'status' | 'content'>> {
    const { log, digest, clientOf, onNotSaved } = this.options;
    const key = body.idempotencyKey;
    const request: ActionRequest = {
      device: { id, place, scopes, client: clientOf(id) },
      key,
      action,
      subject,
      digest: digest(inFixedOrder(body)),
    };
    const name = `${id} ${key}`;
    const running = this.running.get(name);
    const known = running ?? log.find(id, key);
    if (known) {
      if (known.action !== action || known.digest !== request.digest)
        throw new Refused(
          'IDEMPOTENCY_KEY_REUSED',
          'This idempotencyKey belongs to another request of this device. Nothing was done. Make a new key for each new request.'
        );
      if (known.answer) return known.answer;
      const unknown = refusal(
        'OUTCOME_UNKNOWN',
        'The hub stopped while this ran, so nobody knows whether it was done. It was not done again. Look at how things are, and send it with a new key if it is still needed.'
      );
      try {
        log.giveUp(id, key, unknown);
      } catch (err) {
        // It stays as unknown as it was, and the next request hears the same.
        onNotSaved(action, err);
      }
      return unknown;
    }

    const record = log.begin(request, new Date());
    const answer = act();
    this.running.set(name, { action, digest: request.digest, answer });
    const given = await answer;
    try {
      log.finish(request, record, given);
      this.running.delete(name);
    } catch (err) {
      // It stays in memory: for as long as this hub runs, the answer is known.
      onNotSaved(action, err);
    }
    return given;
  }
}

/** The body as a text that is the same whatever the order of its fields was. */
const inFixedOrder = (body: unknown): string =>
  JSON.stringify(body, (_name, value: unknown) =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))
        )
      : value
  );
