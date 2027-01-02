import { SessionActed } from '@m-control/contracts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { actOnSession } from '../src/hub/act-on-session';

/** What the page sends for the two buttons of an open session, and what it makes of each answer. */

const ID = '3f9a1c2e-0c1e-4f7a-8a55-1f2e3d4c5b6a';
const acted: SessionActed = {
  hubId: ID,
  id: ID,
  outcome: 'behind',
  program: 'vscode',
};
const answering = (status: number, body: unknown) =>
  vi.fn(async (..._asked: Parameters<typeof fetch>) =>
    typeof body === 'string'
      ? new Response(body, { status })
      : Response.json(body, { status })
  );
const act = (ask: typeof fetch, what: 'window' | 'folder' = 'window') =>
  actOnSession(what, ID, 'mctl_x', 'http://127.0.0.1:1/', ask);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('sends the id of the session and a new key each time, and nothing else', async () => {
  const ask = answering(200, acted);
  expect(await act(ask)).toEqual({ outcome: 'behind', program: 'vscode' });
  await act(ask, 'folder');
  const sent = ask.mock.calls.map(([to, how]) => ({
    to: String(to),
    body: JSON.parse(String(how?.body)) as Record<string, string>,
  }));
  expect(sent.map(({ to }) => new URL(to).pathname)).toEqual([
    '/api/session-window',
    '/api/session-folder',
  ]);
  for (const { body } of sent)
    expect(Object.keys(body).sort()).toEqual(['idempotencyKey', 'session']);
  expect(sent[0].body['idempotencyKey']).not.toBe(
    sent[1].body['idempotencyKey']
  );
});

const error = (code: string) => ({ code, message: 'x' });
it.each<[string, number, unknown]>([
  ['not-allowed', 401, error('NOT_SIGNED_IN')],
  ['not-allowed', 403, error('NOT_ALLOWED')],
  ['not-allowed', 404, error('NOT_FOUND')],
  ['unknown', 409, error('OUTCOME_UNKNOWN')],
  ['fault', 409, error('IDEMPOTENCY_KEY_REUSED')],
  ['fault', 500, error('INTERNAL')],
  ['fault', 200, { ...acted, outcome: 'opened' }],
  // Something between the two that is no hub.
  ['unknown', 200, '<html>'],
])('is %s for %i %j', async (outcome, status, body) => {
  expect(await act(answering(status, body))).toEqual({
    outcome,
    program: null,
  });
});

it('is unknown when no answer comes, and waits longer than a helper may take', async () => {
  const ask: typeof fetch = (_to, how) =>
    new Promise((_resolve, reject) =>
      how?.signal?.addEventListener('abort', () => reject(new Error('late')))
    );
  let came: unknown = null;
  void act(ask).then((what) => (came = what));
  await vi.advanceTimersByTimeAsync(12_500);
  expect(came).toBeNull();
  await vi.advanceTimersByTimeAsync(3000);
  expect(came).toEqual({ outcome: 'unknown', program: null });
});
