import { describe, expect, it } from 'vitest';
import type { SignInState } from '../src/hub/visit';
import { Visits } from '../src/hub/visits';

/** One visit after the other, however the codes come. */

const REFUSED: SignInState = { is: 'code-refused' };
const SIGNED_IN: SignInState = { is: 'signed-in', since: 'x' };

function visiting() {
  const codes: (string | null)[] = [];
  const answers: ((state: SignInState) => void)[] = [];
  const visits = new Visits((code) => {
    codes.push(code);
    return new Promise((resolve) => answers.push(resolve));
  });
  const answer = async (state: SignInState) => {
    answers.shift()!(state);
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { visits, codes, answer };
}

describe('Visits', () => {
  it('knows nothing until the first one is over', async () => {
    const { visits, codes, answer } = visiting();
    void visits.start(null);
    expect(codes).toEqual([null]);
    expect(visits.state()).toBeNull();
    await answer(SIGNED_IN);
    expect(visits.state()).toEqual(SIGNED_IN);
  });

  it('lets a code wait while another is traded, and then uses it', async () => {
    const { visits, codes, answer } = visiting();
    void visits.start('a');
    void visits.start('b');
    expect(codes).toEqual(['a']);
    await answer(REFUSED);
    expect(codes).toEqual(['a', 'b']);
    // What the first one came to is not said: the second one is on its way.
    expect(visits.state()).toBeNull();
    await answer(SIGNED_IN);
    expect(visits.state()).toEqual(SIGNED_IN);
    expect(codes).toEqual(['a', 'b']);
  });

  it('takes the newest of those that wait', async () => {
    const { visits, codes, answer } = visiting();
    for (const code of ['a', 'b', 'c']) void visits.start(code);
    await answer(REFUSED);
    await answer(SIGNED_IN);
    expect(codes).toEqual(['a', 'c']);
  });

  it('takes one that comes after the end', async () => {
    const { visits, codes, answer } = visiting();
    void visits.start(null);
    await answer({ is: 'not-signed-in', wasBefore: false });
    void visits.start('a');
    expect(visits.state()?.is).toBe('not-signed-in');
    await answer(SIGNED_IN);
    expect(visits.state()).toEqual(SIGNED_IN);
    expect(codes).toEqual([null, 'a']);
  });
});
