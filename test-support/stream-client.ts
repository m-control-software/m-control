import type { StreamMessage } from '@m-control/contracts';
import * as net from 'net';

/** Clients of the stream for the tests: one that keeps to the rules, and one that does not. */

const WAIT_MS = 10_000;

export function within<T>(what: string, promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Waited ${WAIT_MS / 1000} s in vain for ${what}`)),
      WAIT_MS
    );
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** The WebSocket that Node has, as a page uses it. */
export function openStream(port: number | null, query = '') {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/stream${query}`);
  const got: StreamMessage[] = [];
  let wake = () => {};
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    socket.addEventListener('close', ({ code, reason }) => {
      resolve({ code, reason });
      wake();
    });
  });
  socket.addEventListener('message', ({ data }) => {
    got.push(JSON.parse(String(data)));
    wake();
  });
  const opened = new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => resolve());
    socket.addEventListener('error', () => reject(new Error('not opened')));
  });
  // Whoever waits for one of them does not wait for the other, and a stream can live for longer.
  opened.catch(() => undefined);
  const closedInTime = within('the stream to close', closed);
  closedInTime.catch(() => undefined);

  return {
    got,
    opened: within('the stream to open', opened),
    closed: closedInTime,
    /** After it is open. */
    async say(message: unknown) {
      await this.opened;
      socket.send(
        typeof message === 'string' || message instanceof Uint8Array
          ? message
          : JSON.stringify(message)
      );
    },
    async hello(credential: string, cursor: string | null = null) {
      await this.say({ type: 'hello', credential, cursor });
      return this;
    },
    /** Resolves when it has so many messages, and gives all of them. */
    async until(count: number): Promise<StreamMessage[]> {
      const enough = (async () => {
        while (got.length < count) {
          if (socket.readyState === WebSocket.CLOSED)
            throw new Error(`closed after ${got.length} of ${count} messages`);
          await new Promise<void>((resolve) => (wake = resolve));
        }
      })();
      await within(`message ${count}, with ${got.length} there`, enough);
      return got;
    },
    /** The last cursor that it got. */
    cursor: () =>
      got.reduce<string | null>(
        (last, message) => ('cursor' in message ? message.cursor : last),
        null
      ),
    leave: () => socket.close(),
  };
}
export type Stream = ReturnType<typeof openStream>;

const UPGRADE = [
  'Upgrade: websocket',
  'Connection: Upgrade',
  'Sec-WebSocket-Version: 13',
  'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
];

export const upgradeRequest = (line: string, ...headers: string[]) =>
  [line, ...headers, ...UPGRADE, '', ''].join('\r\n');

/** One frame as a client sends it, with a mask that changes nothing. */
export function frame(text: string, { opcode = 1, length = -1 } = {}): Buffer {
  const content = Buffer.from(text);
  const size = length < 0 ? content.length : length;
  const head =
    size < 126
      ? Buffer.from([0x80 | opcode, 0x80 | size])
      : Buffer.from([0x80 | opcode, 0x80 | 126, size >> 8, size & 0xff]);
  return Buffer.concat([head, Buffer.alloc(4), content]);
}

/** A socket that sends what it is told. It never hangs up by itself, and reads until paused. */
export function rawSocket(port: number | null, ...parts: (string | Buffer)[]) {
  const socket = net.connect({
    port: port as number,
    host: '127.0.0.1',
    // Or it would answer the end of the other side with its own.
    allowHalfOpen: true,
  });
  let received = '';
  let wake = () => {};
  socket.on('data', (chunk) => {
    received += chunk.toString('latin1');
    wake();
  });
  // A connection that is cut can end with an error here.
  socket.on('error', () => undefined);
  const ended = new Promise<string>((resolve) => {
    // The end of the hub, however it comes.
    socket.once('end', () => resolve(received));
    socket.once('close', () => resolve(received));
  });
  socket.once('connect', () => parts.forEach((part) => socket.write(part)));
  return {
    socket,
    received: () => received,
    /** Everything that came, when the hub has closed the connection. */
    ended: within('the hub to close the connection', ended),
    async until(text: string) {
      const there = (async () => {
        while (!received.includes(text))
          await new Promise<void>((resolve) => (wake = resolve));
      })();
      await within(`"${text}"`, there);
    },
  };
}
