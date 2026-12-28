import { expect, it } from 'vitest';
import { SessionStatus } from '@m-control/contracts';
import { STATUSES } from '@m-control/tokens';

/**
 * packages/contracts says which statuses a session can have, and packages/tokens what
 * each one looks like. Neither may import the other, so nothing else notices when a
 * status is added to only one of them.
 */
it('contracts and tokens have the same statuses', () => {
  expect([...SessionStatus.options].sort()).toEqual(
    Object.keys(STATUSES).sort()
  );
});
