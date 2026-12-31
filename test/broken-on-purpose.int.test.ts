import { expect, it } from 'vitest';

// Taken back in one of the next commits: it shows what a part that fails does to
// the common result of its system, and that the other system does not mind.
it('fails on Ubuntu', () => {
  expect(process.platform).not.toBe('linux');
});
