import { describe, expect, it } from 'vitest';
import { whoAmI } from '../src/hub/who-am-i';

/** The one question on the stream, with a socket that does what the test says. */

class FakeSocket extends EventTarget {
  readonly sent: string[] = [];
  isClosed = false;
  constructor(readonly address: string) {
    super();
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.isClosed = true;
  }
}

function ask(page = 'http://127.0.0.1:29640/#x') {
  const limit = new AbortController();
  let socket!: FakeSocket;
  const known = whoAmI('mctl_x', limit.signal, page, (address) => {
    socket = new FakeSocket(address);
    return socket as unknown as WebSocket;
  });
  return {
    socket,
    known,
    giveUp: () => limit.abort(),
    open: () => socket.dispatchEvent(new Event('open')),
    say: (data: string) =>
      socket.dispatchEvent(new MessageEvent('message', { data })),
    hangUp: (code: number) =>
      socket.dispatchEvent(new CloseEvent('close', { code })),
  };
}

describe('whoAmI', () => {
  it('sends the credential in the first message, and nowhere else', async () => {
    const { socket, open, say, known } = ask();
    expect(socket.address).toBe('ws://127.0.0.1:29640/api/stream');
    expect(socket.sent).toEqual([]);
    open();
    expect(socket.sent.map((text) => JSON.parse(text))).toEqual([
      { type: 'hello', credential: 'mctl_x', cursor: null },
    ]);
    say('{"type":"start"}');
    expect(await known).toBe('known');
    expect(socket.isClosed).toBe(true);
  });

  it.each([
    [4401, 'unknown'],
    [1006, 'no-answer'],
    [1001, 'no-answer'],
    [1013, 'no-answer'],
    [4400, 'no-answer'],
  ])('takes a close with %i for: %s', async (code, answer) => {
    const { socket, open, hangUp, known } = ask();
    open();
    hangUp(code);
    expect(await known).toBe(answer);
    expect(socket.isClosed).toBe(true);
  });

  it.each(['', 'x', 'null', '{}', '{"type":"snapshot"}'])(
    'does not take %j for an answer of the hub',
    async (data) => {
      const { open, say, known } = ask();
      open();
      say(data);
      expect(await known).toBe('no-answer');
    }
  );

  it('gives up on a hub that is silent, before and after the connection', async () => {
    for (const isOpen of [false, true]) {
      const { socket, open, giveUp, known } = ask();
      if (isOpen) open();
      giveUp();
      expect(await known).toBe('no-answer');
      expect(socket.isClosed).toBe(true);
    }
  });

  it('asks where the page came from', () => {
    expect(ask('http://localhost:4200/').socket.address).toBe(
      'ws://localhost:4200/api/stream'
    );
    expect(ask('https://hub.test/').socket.address).toBe(
      'wss://hub.test/api/stream'
    );
  });
});
