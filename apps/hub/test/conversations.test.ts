import type { ConversationPart } from '@m-control/agents';
import { type KnownDevice, SessionConversation } from '@m-control/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { Board } from '../src/app/board';
import { Conversations } from '../src/app/conversations';
import { HUB, deviceOf, idOf, knownOf, sessionOf } from './entities';

/** Who gets the conversation of a session. What is in one: packages/agents. */

const ID = idOf(1);
const part: ConversationPart = {
  readable: 'yes',
  reset: true,
  entries: [{ kind: 'note', id: '0.0', at: null, is: 'interrupted' }],
  more: false,
  older: null,
  newer: '3f9a01c2.9',
};
const browser: KnownDevice = { ...knownOf(5), scopes: ['status', 'content'] };
const asBrowser = deviceOf(5, 'this-machine', 'status', 'content');

let board: Board;
let known: KnownDevice[];
let asked: unknown[][];
/** What happens while the conversation is read. */
let meanwhile: () => void;
/** What the source gives. */
let given: ConversationPart;
let leftOut: unknown[];
let conversations: Conversations;

beforeEach(() => {
  board = new Board();
  board.putSession(sessionOf(1));
  known = [browser];
  asked = [];
  meanwhile = () => undefined;
  given = part;
  leftOut = [];
  conversations = new Conversations({
    board,
    devices: { hubId: HUB, known: () => known },
    read: async (...what) => {
      asked.push(what);
      await null;
      meanwhile();
      return given;
    },
    onLeftOut: (why) => leftOut.push(why),
  });
});

const NOT_THERE = {
  code: 'NOT_FOUND',
  message: 'There is no such session. Load the list again.',
};

it('is there for a browser of this machine, with the names of the session', async () => {
  const answer = await conversations.read(asBrowser, { session: ID });
  expect(answer).toEqual({ hubId: HUB, id: ID, ...part });
  expect(asked).toEqual([[ID, { before: null, after: null }]]);
});

it('goes on from the place that the request names', async () => {
  const [before, after] = ['3f9a01c2.1', '3f9a01c2.2'];
  await conversations.read(asBrowser, { session: ID, before });
  await conversations.read(asBrowser, { session: ID, after });
  expect(asked.map(([, place]) => place)).toEqual([
    { before, after: null },
    { before: null, after },
  ]);
});

it('is refused with two places', async () => {
  const both = { before: '3f9a01c2.1', after: '3f9a01c2.2' };
  const asking = conversations.read(asBrowser, { session: ID, ...both });
  await expect(asking).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  expect(asked).toEqual([]);
});

describe('there is no such session, and nothing is read', () => {
  it.each<[string, Partial<KnownDevice>]>([
    ['the command line', { client: 'cli' }],
    ['a browser elsewhere', { place: 'elsewhere' }],
    ['a browser without the scope of the sessions', { scopes: ['content'] }],
  ])('for %s, also when it is full', async (_, change) => {
    board.putSession(sessionOf(1, { sensitivity: 'full' }));
    known = [{ ...browser, ...change }];
    const asking = conversations.read(asBrowser, { session: ID });
    await expect(asking).rejects.toMatchObject(NOT_THERE);
    expect(asked).toEqual([]);
  });

  it('for an id that no session has, and for nobody', async () => {
    for (const asking of [
      conversations.read(asBrowser, { session: idOf(2) }),
      conversations.read(null, { session: ID }),
      conversations.read(deviceOf(6, 'this-machine', 'content'), {
        session: ID,
      }),
    ])
      await expect(asking).rejects.toMatchObject(NOT_THERE);
    expect(asked).toEqual([]);
  });

  it('for an id that two devices have, when one of them may not', async () => {
    known = [browser, { ...browser, client: 'cli' }];
    const asking = conversations.read(asBrowser, { session: ID });
    await expect(asking).rejects.toMatchObject(NOT_THERE);
  });
});

describe('what was read is thrown away', () => {
  it.each<[string, () => void]>([
    ['the device was removed', () => (known = [])],
    ['the session is gone', () => board.removeSession(HUB, ID)],
  ])('when %s meanwhile', async (_, act) => {
    meanwhile = act;
    const asking = conversations.read(asBrowser, { session: ID });
    await expect(asking).rejects.toMatchObject(NOT_THERE);
    expect(asked).toHaveLength(1);
  });
});

// A source of an agent is code that reads what a hostile text can be in, and one mistake in it is no reason
// to show nothing.
it('leaves out an entry that the contract refuses, and gives all the others', async () => {
  const MARK = 'marked text';
  const [note] = part.entries;
  const said = {
    kind: 'said',
    id: '1.0',
    at: null,
    by: 'agent',
    text: MARK,
    cut: 0,
    failed: false,
  } as const;
  const refused = [
    { ...said, text: '' },
    { ...said, at: MARK },
    { ...said, kind: MARK },
    { [MARK]: MARK },
  ] as unknown as ConversationPart['entries'];
  given = { ...part, entries: [note, ...refused, said] };
  const answer = await conversations.read(asBrowser, { session: ID });
  expect(answer).toEqual({
    ...{ hubId: HUB, id: ID },
    ...part,
    entries: [note, said],
  });
  expect(SessionConversation.parse(answer)).toEqual(answer);
  expect(leftOut).toEqual([{ entries: 4, field: 'text', is: 'too_small' }]);
  for (const entry of refused) {
    given = { ...part, entries: [entry] };
    const none = await conversations.read(asBrowser, { session: ID });
    expect(none.entries).toEqual([]);
  }
  // Not one word of the text.
  expect(leftOut).toHaveLength(5);
  expect(JSON.stringify(leftOut)).not.toContain(MARK);
});

it('says nothing of an answer that the contract takes', async () => {
  await conversations.read(asBrowser, { session: ID });
  expect(leftOut).toEqual([]);
});
