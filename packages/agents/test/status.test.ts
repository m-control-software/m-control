import { describe, expect, it } from 'vitest';
import { PROCESS, TURN } from '../src/facts';
import { type Facts, statusOf } from '../src/status';

/**
 * The table of decision 3 of B-201 a second time, as data and in the words of its columns. In the
 * product it is a chain of conditions in which the first one wins. Here each row names all of its
 * conditions, so that a combination that fits two rows, or none, is found.
 */

const over = (f: Facts) =>
  f.process === 'gone' || f.process === 'replaced' || f.ended;
const has = (f: Facts, kind: string) =>
  f.requests?.some((r) => r === kind) ?? false;
const waits = (f: Facts) =>
  has(f, 'permission') || has(f, 'input') || has(f, 'unknown');
const menu = (f: Facts) => has(f, 'menu') && !waits(f);
const live = (f: Facts) => f.fresh && !over(f);
const quiet = (f: Facts) => live(f) && !waits(f);
const turn = (f: Facts, ...turns: Facts['turn'][]) => turns.includes(f.turn);

/** "A": what the source said is no guess, and it is about this process. */
const A = (f: Facts) => f.verified && f.process !== 'unchecked';
const never = () => true;
const always = () => false;

const TABLE: {
  row: number;
  fits: (f: Facts) => boolean;
  status: string;
  verified: (f: Facts) => boolean;
}[] = [
  { row: 1, fits: (f) => f.fresh && over(f), status: 'ended', verified: never },
  // Row 2, `stale`, has a test of its own: it depends on the others.
  {
    row: 3,
    fits: (f) => live(f) && has(f, 'permission'),
    status: 'awaiting-permission',
    verified: A,
  },
  {
    row: 4,
    fits: (f) => live(f) && !has(f, 'permission') && has(f, 'input'),
    status: 'awaiting-input',
    verified: A,
  },
  {
    row: 5,
    fits: (f) =>
      live(f) && !has(f, 'permission') && !has(f, 'input') && has(f, 'unknown'),
    status: 'awaiting-input',
    verified: always,
  },
  {
    row: 6,
    fits: (f) => quiet(f) && turn(f, 'failed'),
    status: 'failed',
    verified: A,
  },
  {
    row: 7,
    fits: (f) => quiet(f) && turn(f, 'starting'),
    status: 'starting',
    verified: A,
  },
  {
    row: 8,
    fits: (f) => quiet(f) && turn(f, 'running', 'over') && f.requests === null,
    status: 'unknown',
    verified: never,
  },
  {
    row: 9,
    fits: (f) => quiet(f) && turn(f, 'running', 'over', null) && menu(f),
    status: 'idle',
    verified: always,
  },
  {
    row: 10,
    fits: (f) => quiet(f) && turn(f, 'running') && f.requests?.length === 0,
    status: 'working',
    verified: A,
  },
  {
    row: 11,
    fits: (f) =>
      quiet(f) && turn(f, 'over') && f.requests?.length === 0 && f.unread,
    status: 'done',
    verified: A,
  },
  {
    row: 12,
    fits: (f) =>
      quiet(f) && turn(f, 'over') && f.requests?.length === 0 && !f.unread,
    status: 'idle',
    verified: A,
  },
  {
    row: 13,
    fits: (f) => quiet(f) && turn(f, null) && !menu(f),
    status: 'unknown',
    verified: never,
  },
];

const YES_OR_NO = [true, false];
const REQUESTS: Facts['requests'][] = [
  null,
  [],
  ['permission'],
  ['input'],
  ['unknown'],
  ['menu'],
  ['input', 'permission'],
  ['menu', 'input'],
];

const EVERY: Facts[] = [...PROCESS, null].flatMap((process) =>
  YES_OR_NO.flatMap((ended) =>
    YES_OR_NO.flatMap((fresh) =>
      [...TURN, null].flatMap((turn) =>
        REQUESTS.flatMap((requests) =>
          YES_OR_NO.flatMap((unread) =>
            YES_OR_NO.map((verified) => ({
              process,
              ended,
              fresh,
              turn,
              requests,
              unread,
              verified,
            }))
          )
        )
      )
    )
  )
);
const FRESH = EVERY.filter((f) => f.fresh);
const OLD = EVERY.filter((f) => !f.fresh);

/** One message for all, and not 3,200 tests. */
const wrong = (list: Facts[], expected: (f: Facts) => unknown) =>
  list
    .map((facts) => ({ facts, is: statusOf(facts), expected: expected(facts) }))
    .filter((c) => JSON.stringify(c.is) !== JSON.stringify(c.expected));

const rowOf = (f: Facts) => {
  const rows = TABLE.filter((row) => row.fits(f));
  expect(rows, JSON.stringify(f)).toHaveLength(1);
  return rows[0];
};

describe('the table', () => {
  it('has 3,200 combinations, and every row is hit', () => {
    expect(EVERY).toHaveLength(3200);
    expect(new Set(EVERY.map((f) => statusOf(f).row)).size).toBe(13);
  });

  it('gives every fresh reading the one row that fits', () => {
    expect(
      wrong(FRESH, (f) => {
        const { row, status, verified } = rowOf(f);
        return { row, status, verified: verified(f), lastStatus: null };
      })
    ).toEqual([]);
  });

  it('gives every old reading `stale`, with what it was', () => {
    expect(
      wrong(OLD, (f) => {
        const { status, verified } = rowOf({ ...f, fresh: true });
        return {
          row: 2,
          status: 'stale',
          verified: verified({ ...f, fresh: true }),
          lastStatus:
            status === 'unknown' || status === 'ended' ? null : status,
        };
      })
    ).toEqual([]);
  });
});

describe('what must hold in every combination', () => {
  const CALM = ['idle', 'done', 'working'];

  it('never hides a wait of a session that lives', () => {
    for (const f of EVERY.filter((f) => waits(f) && !over(f))) {
      const is = statusOf(f);
      expect(f.fresh ? is.status : is.lastStatus, JSON.stringify(f)).toMatch(
        /^awaiting-/
      );
    }
  });

  it('is never calm when the source cannot see requests', () => {
    for (const f of EVERY.filter((f) => f.requests === null)) {
      const { status, lastStatus } = statusOf(f);
      expect(CALM, JSON.stringify(f)).not.toContain(status);
      expect(CALM, JSON.stringify(f)).not.toContain(lastStatus);
    }
  });

  it('is never calm with an old reading', () => {
    for (const f of OLD) expect(statusOf(f).status).toBe('stale');
  });

  it('never calls "unknown" and "ended" a guess', () => {
    for (const f of EVERY) {
      const { status, verified } = statusOf(f);
      if (status === 'unknown' || status === 'ended')
        expect(verified, JSON.stringify(f)).toBe(true);
    }
  });
});
