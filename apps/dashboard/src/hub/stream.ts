import {
  CONTRACT_VERSION,
  STREAM,
  type StreamHello,
  StreamMessage,
} from '@m-control/contracts';
import { versionIn } from './health';

export type Socket = Pick<WebSocket, 'addEventListener' | 'send' | 'close'>;

/** Why a stream ended. `invalid`: page and hub have the same version, and one cannot read the other. */
export type End =
  | 'not-signed-in'
  | 'not-allowed'
  | 'full'
  | 'stopped'
  | 'lost'
  | 'invalid'
  | { version: number };

/**
 * How long the hub may take until the page knows what is true: `start`, and the snapshot when one
 * follows. A page that was just loaded has to say within five seconds that the hub does not answer,
 * and Angular needs a part of them.
 */
export const BEGIN_MS = 4500;

const { closeCodes } = STREAM;
const ENDS: Record<number, End> = {
  [closeCodes.INVALID_REQUEST]: 'invalid',
  [closeCodes.TOO_LARGE]: 'invalid',
  [closeCodes.NOT_SIGNED_IN]: 'not-signed-in',
  [closeCodes.NOT_ALLOWED]: 'not-allowed',
  [closeCodes.TOO_MANY]: 'full',
  [closeCodes.STOPPED]: 'stopped',
};

export interface StreamOptions {
  /** The hub is where the page came from, also behind a dev server. */
  pageAddress: string;
  connect(address: string): Socket;
  credential: string;
  cursor: string | null;
  onMessage(message: StreamMessage): void;
  /** What came so far is all that the hub knows. From now on there are only changes. */
  onBegun(): void;
  /** Once, and nothing comes after it. Not when the page itself closed the stream. */
  onEnd(why: End): void;
}

/** One connection to the event stream of the hub, from its hello to its end. */
export function openStream({
  pageAddress,
  connect,
  credential,
  cursor,
  onMessage,
  onBegun,
  onEnd,
}: StreamOptions): { close(): void } {
  const address = new URL(STREAM.path, pageAddress);
  address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = connect(address.href);
  let isOver = false;
  let hasStarted = false;
  let hasBegun = false;

  const close = () => {
    isOver = true;
    clearTimeout(limit);
    socket.close();
  };
  const end = (why: End) => {
    if (isOver) return;
    close();
    onEnd(why);
  };
  const limit = setTimeout(() => end('lost'), BEGIN_MS);

  socket.addEventListener('open', () => {
    if (isOver) return;
    const hello: StreamHello = { type: 'hello', credential, cursor };
    socket.send(JSON.stringify(hello));
  });
  socket.addEventListener('message', ({ data }) => {
    if (isOver) return;
    const sent = parse(data);
    if (!hasStarted) {
      const version = versionIn(sent);
      if (version !== null && version !== CONTRACT_VERSION)
        return end({ version });
    }
    const message = StreamMessage.safeParse(sent).data;
    // `start` comes first and once. There is nothing to go on from without a cursor.
    if (!message || (message.type === 'start') === hasStarted)
      return end('invalid');
    if (message.type === 'start' && message.resumed && cursor === null)
      return end('invalid');
    hasStarted = true;
    onMessage(message);
    if (hasBegun || (message.type === 'start' && !message.resumed)) return;
    if (message.type !== 'start' && message.type !== 'snapshot') return;
    hasBegun = true;
    clearTimeout(limit);
    onBegun();
  });
  // After an error too: the browser says `error` and then this.
  socket.addEventListener('close', ({ code }) => end(ENDS[code] ?? 'lost'));
  return { close };
}

/** undefined for what is no JSON. The error quotes the text, so nobody gets it. */
function parse(data: unknown): unknown {
  try {
    return JSON.parse(String(data));
  } catch {
    return undefined;
  }
}
