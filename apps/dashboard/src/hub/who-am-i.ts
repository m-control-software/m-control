import { STREAM, type StreamHello } from '@m-control/contracts';

/** What the hub says about a credential. `no-answer`: nothing in time, or nobody is there. */
export type Known = 'known' | 'unknown' | 'no-answer';

type Socket = Pick<WebSocket, 'addEventListener' | 'send' | 'close'>;

/**
 * Asks the hub whether it knows this credential: it opens the event stream, and closes it with the
 * first answer. B-123 replaces this with a stream that stays open.
 *
 * @param pageAddress the hub is where the page came from, also behind a dev server
 */
export function whoAmI(
  credential: string,
  signal: AbortSignal,
  pageAddress: string,
  connect: (address: string) => Socket = (address) => new WebSocket(address)
): Promise<Known> {
  const address = new URL(STREAM.path, pageAddress);
  address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
  return new Promise((resolve) => {
    const socket = connect(address.href);
    const finish = (known: Known) => {
      signal.removeEventListener('abort', giveUp);
      socket.close();
      resolve(known);
    };
    const giveUp = () => finish('no-answer');
    signal.addEventListener('abort', giveUp);
    if (signal.aborted) giveUp();
    socket.addEventListener('open', () => {
      const hello: StreamHello = { type: 'hello', credential, cursor: null };
      socket.send(JSON.stringify(hello));
    });
    socket.addEventListener('message', ({ data }) =>
      finish(isStart(data) ? 'known' : 'no-answer')
    );
    // After a lost connection too: the browser says `error` and then this.
    socket.addEventListener('close', ({ code }) =>
      finish(code === STREAM.closeCodes.NOT_SIGNED_IN ? 'unknown' : 'no-answer')
    );
  });
}

/**
 * Only a device that the hub knows gets this message. The rest of it is not read: a hub of another
 * version may have other fields there, and what to do then is a matter of B-123.
 */
function isStart(data: unknown): boolean {
  try {
    return JSON.parse(String(data))?.type === 'start';
  } catch {
    return false;
  }
}
