import type { SignedIn } from '@m-control/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { Kept } from '../src/hub/credential';
import type { SignInResult } from '../src/hub/sign-in';
import { type SignInState, visit } from '../src/hub/visit';
import type { Known } from '../src/hub/who-am-i';

/** The order in which the page does things when it is loaded, and what it keeps. */

const OLD: Kept = { credential: 'old', device: 'd1', since: '2026-12-01' };
const NOW = '2026-12-30T10:00:00.000Z';
const answer = {
  credential: 'new',
  device: { id: 'd2' },
} as SignedIn;
const NEW: Kept = { credential: 'new', device: 'd2', since: NOW };

interface Case {
  what: string;
  kept?: Kept;
  code?: boolean;
  known?: Known;
  trade?: SignInResult['is'];
  storage?: 'off' | 'full';
  says: SignInState;
  keeps?: Kept;
  /** Whether the code was spent. */
  trades: boolean;
}

const CASES: Case[] = [
  {
    what: 'the first visit, with a code',
    code: true,
    trade: 'signed-in',
    says: { is: 'signed-in', since: NOW },
    keeps: NEW,
    trades: true,
  },
  {
    what: 'a visit without anything',
    says: { is: 'not-signed-in', wasBefore: false },
    trades: false,
  },
  {
    what: 'a later visit',
    kept: OLD,
    known: 'known',
    says: { is: 'signed-in', since: OLD.since },
    keeps: OLD,
    trades: false,
  },
  {
    what: 'a later visit with a code, which is not spent',
    kept: OLD,
    code: true,
    known: 'known',
    says: { is: 'signed-in', since: OLD.since },
    keeps: OLD,
    trades: false,
  },
  {
    what: 'a hub that does not know the credential',
    kept: OLD,
    known: 'unknown',
    says: { is: 'not-signed-in', wasBefore: true },
    keeps: OLD,
    trades: false,
  },
  {
    what: 'the same with a code',
    kept: OLD,
    code: true,
    known: 'unknown',
    trade: 'signed-in',
    says: { is: 'signed-in', since: NOW },
    keeps: NEW,
    trades: true,
  },
  {
    what: 'a code that is used up',
    code: true,
    trade: 'refused',
    says: { is: 'code-refused' },
    trades: true,
  },
  {
    what: 'a code that is used up, with an old credential',
    kept: OLD,
    code: true,
    known: 'unknown',
    trade: 'refused',
    says: { is: 'code-refused' },
    keeps: OLD,
    trades: true,
  },
  {
    what: 'a hub that signs nobody in',
    kept: OLD,
    code: true,
    known: 'unknown',
    trade: 'failed',
    says: { is: 'sign-in-failed' },
    keeps: OLD,
    trades: true,
  },
  {
    what: 'a hub that is gone, and the code is for later',
    kept: OLD,
    code: true,
    known: 'no-answer',
    says: { is: 'no-answer' },
    keeps: OLD,
    trades: false,
  },
  {
    what: 'a hub that goes while the code is traded',
    kept: OLD,
    code: true,
    known: 'unknown',
    trade: 'no-answer',
    says: { is: 'no-answer' },
    keeps: OLD,
    trades: true,
  },
  {
    what: 'a browser that keeps nothing: the code makes no device',
    code: true,
    storage: 'off',
    says: { is: 'not-signed-in', wasBefore: false },
    trades: false,
  },
  {
    what: 'a storage that is full when it counts',
    code: true,
    trade: 'signed-in',
    storage: 'full',
    says: { is: 'not-signed-in', wasBefore: false },
    trades: true,
  },
];

describe('visit', () => {
  it.each(CASES)('$what', async (c) => {
    let kept: Kept | null = c.kept ?? null;
    const whoAmI = vi.fn(async () => c.known ?? 'no-answer');
    const signIn = vi.fn(async () => ({ is: c.trade, answer }) as SignInResult);
    const state = await visit({
      code: c.code ? 'a-code' : null,
      store: {
        read: () => kept,
        canKeep: () => c.storage !== 'off',
        keep: (next) => {
          if (c.storage) return false;
          kept = next;
          return true;
        },
      },
      whoAmI,
      signIn,
      now: () => new Date(NOW),
    });
    expect(state).toEqual(c.says);
    expect(kept).toEqual(c.keeps ?? null);
    expect(signIn).toHaveBeenCalledTimes(c.trades ? 1 : 0);
    if (c.trades) expect(signIn).toHaveBeenCalledWith('a-code');
    expect(whoAmI.mock.calls).toEqual(c.kept ? [[c.kept.credential]] : []);
  });
});
