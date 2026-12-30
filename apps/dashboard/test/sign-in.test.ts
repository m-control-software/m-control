import { describe, expect, it, vi } from 'vitest';
import { signIn } from '../src/hub/sign-in';

/** The trade of a code, with an answer that the test makes up. */

const ANSWER = {
  credential: 'mctl_x',
  device: {
    hubId: '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11',
    id: '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a',
    place: 'this-machine',
    scopes: ['status'],
  },
};

const trade = (answer: () => Promise<Response>) => {
  const ask = vi.fn<typeof fetch>(answer);
  const { signal } = new AbortController();
  const result = signIn('a-code', signal, 'http://127.0.0.1:1/#x', ask);
  return { ask, result };
};
const say = (status: number, body: string) => async () =>
  new Response(body, { status });

describe('signIn', () => {
  it('sends the code in the body, and not in the address', async () => {
    const { ask, result } = trade(say(200, JSON.stringify(ANSWER)));
    expect(await result).toEqual({ is: 'signed-in', answer: ANSWER });
    const [address, init] = ask.mock.calls[0];
    expect(String(address)).toBe('http://127.0.0.1:1/api/sign-in');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"a-code"}',
    });
  });

  it.each([
    ['a code that is used up', say(401, '{}'), 'refused'],
    ['a list of devices that cannot be opened', say(503, '{}'), 'failed'],
    ['a fault of the hub', say(500, 'x'), 'failed'],
    ['an answer of another form', say(200, '{"credential":""}'), 'failed'],
    ['an answer that is no JSON', say(200, '<html>'), 'failed'],
    [
      'nobody there',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'no-answer',
    ],
    [
      'no answer in time',
      () => Promise.reject(new DOMException('x', 'AbortError')),
      'no-answer',
    ],
  ])('says of %s: %s', async (_what, answer, is) => {
    expect(await trade(answer).result).toEqual({ is });
  });
});
