import {
  type Device,
  ERROR_STATUS,
  STREAM,
  StreamHello,
  type StreamMessage,
  TOPICS,
} from '@m-control/contracts';
import { type ServerOptions, WebSocket, WebSocketServer } from 'ws';
import type { EventStream } from '../app/stream';
import { type Address, type Facts, type Verdict, decide } from '../domain/gate';

/** None of them is part of the contract: a client can be cut off at any time anyway. */
export const LIMITS = {
  /** For the first message of a client, which is the only one. */
  helloBytes: 4 * 1024,
  helloMs: 2000,
  /** Or a page that connects again and again would fill the memory, and nobody would see it. */
  streams: 64,
  /** What may wait for a client that reads slowly, such as a tab that is frozen. */
  waitingBytes: 1024 * 1024,
  /** How long a client has to answer when the hub closes its stream. */
  closeMs: 500,
};
export type StreamLimits = typeof LIMITS;

const { closeCodes } = STREAM;
/** None of the contract, so the client connects again. The log says what was wrong. */
const FAULT = 1011;

export interface StreamSocketsOptions {
  stream: EventStream;
  /** The device that a credential belongs to. */
  find(credential: string): Device | undefined;
  /** Its credential always works. Another entry of the list can have its id all the same. */
  isOfCommandLine(credential: string): boolean;
  /** A stream of this device has begun. */
  onBegun(deviceId: string): void;
  /** One is over, whoever has ended it. */
  onEnded(deviceId: string): void;
  onFault(fault: unknown): void;
  limits?: Partial<StreamLimits>;
}

/** What came in the first message. undefined: it is none that the contract allows. */
function readHello(data: unknown): StreamHello | undefined {
  if (typeof data !== 'string') return undefined;
  try {
    return StreamHello.safeParse(JSON.parse(data)).data;
  } catch {
    // The error quotes the text, and the credential is in there.
    return undefined;
  }
}

/**
 * The event stream over WebSocket. The gate has let the request in by its address and its
 * origin, so nobody knows yet who it is: that is in the first message, and nothing is sent
 * before it.
 *
 * What was sent never goes into the log, nor into the reason of a close, which stays empty.
 */
export class StreamSockets {
  /** For the adapter of Hono, which makes a WebSocket of a request that was let in. */
  readonly server: WebSocketServer;
  private readonly limits: StreamLimits;
  private readonly connections = new Set<Connection>();

  constructor(private readonly options: StreamSocketsOptions) {
    this.limits = { ...LIMITS, ...options.limits };
    const { helloBytes: maxPayload, closeMs: closeTimeout } = this.limits;
    // Its types do not know closeTimeout yet. The tests do: without it, a client that does not
    // answer keeps its connection for 30 seconds.
    const settings: ServerOptions & { closeTimeout: number } = {
      noServer: true,
      maxPayload,
      perMessageDeflate: false,
      closeTimeout,
      // Nothing that was sent goes back, and somebody could put a credential there.
      handleProtocols: () => false,
    };
    this.server = new WebSocketServer(settings);
  }

  /** How many are open, also those that have not said hello. */
  get size(): number {
    return this.connections.size;
  }

  /** How many streams each device has. One that has none is not here. */
  perDevice(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const { deviceId } of this.connections)
      if (deviceId !== undefined)
        counts.set(deviceId, (counts.get(deviceId) ?? 0) + 1);
    return counts;
  }

  /**
   * Ends every stream of a device whose credential works no more, and says how many. None can begin
   * between the two: `hello` is one step, and so is this with the removal. Those of the command line stay
   * open, also when the device had its id.
   */
  endDevice(id: string): number {
    const own = [...this.connections].filter(
      ({ deviceId, isOfCommandLine }) => deviceId === id && !isOfCommandLine
    );
    for (const connection of own) connection.end(closeCodes.NOT_SIGNED_IN);
    return own.length;
  }

  /** For one request that the gate has let in, with what it said about itself. */
  accept(address: Address, facts: Facts): Connection {
    return new Connection(this.options, this.limits, this.connections, {
      address,
      facts,
    });
  }

  /** Ends every stream, and lets none begin. It takes `closeMs` at most. */
  close(): Promise<void> {
    return new Promise((resolve) => {
      // One that has hung up by half and does not read would stay without this.
      const timer = setTimeout(() => {
        for (const socket of this.server.clients) socket.terminate();
      }, this.limits.closeMs);
      this.server.close(() => {
        clearTimeout(timer);
        resolve();
      });
      for (const connection of this.connections)
        connection.end(closeCodes.STOPPED);
    });
  }
}

/** One client, from the moment in which it is connected. Its functions are those of Hono. */
class Connection {
  private socket: WebSocket | undefined;
  private timer: NodeJS.Timeout | undefined;
  private hasSaidHello = false;
  /** Whose stream this is. undefined: it has not begun, or it is over. */
  deviceId: string | undefined;
  isOfCommandLine = false;
  /** Ends what stream.open() began. */
  private leave: (() => void) | undefined;

  constructor(
    private readonly options: StreamSocketsOptions,
    private readonly limits: StreamLimits,
    private readonly all: Set<Connection>,
    private readonly request: { address: Address; facts: Facts }
  ) {}

  onOpen = (_event: unknown, { raw }: { raw?: unknown }): void => {
    this.socket = raw as WebSocket;
    if (this.all.size >= this.limits.streams)
      return this.end(closeCodes.TOO_MANY);
    this.all.add(this);
    this.timer = setTimeout(
      () => this.end(closeCodes.NOT_SIGNED_IN),
      this.limits.helloMs
    );
  };

  onMessage = ({ data }: { data: unknown }): void => {
    // It is closed already, and more was on its way.
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    if (this.hasSaidHello) return this.end(closeCodes.INVALID_REQUEST);
    this.hasSaidHello = true;
    clearTimeout(this.timer);
    try {
      const hello = readHello(data);
      if (!hello) return this.end(closeCodes.INVALID_REQUEST);
      const verdict = this.admit(hello.credential);
      if (!verdict.passed) return this.end(4000 + ERROR_STATUS[verdict.code]);
      const device = verdict.device as Device;
      this.deviceId = device.id;
      this.isOfCommandLine = this.options.isOfCommandLine(hello.credential);
      this.leave = this.options.stream.open(device, hello.cursor, {
        send: this.send,
        fail: this.fail,
      });
      this.options.onBegun(device.id);
    } catch (err) {
      this.fail(err);
    }
  };

  /** The socket closes by itself then, for one, with 1009 for a message that is too large. */
  onError = (): void => this.release();

  onClose = (): void => {
    this.release();
    this.all.delete(this);
  };

  end(code: number): void {
    this.release();
    this.socket?.close(code);
  }

  /** The gate again, now with the credential: a device needs the scope of one topic. */
  private admit(credential: string): Verdict {
    const { address, facts } = this.request;
    const all = Object.values(TOPICS).map((topic) =>
      decide(
        address,
        { ...facts, authorization: `Bearer ${credential}` },
        topic,
        this.options.find
      )
    );
    return all.find(({ passed }) => passed) ?? all[0];
  }

  private send = (message: StreamMessage): void => {
    const { socket } = this;
    if (!socket) return;
    if (
      socket.readyState === WebSocket.OPEN &&
      socket.bufferedAmount <= this.limits.waitingBytes
    ) {
      socket.send(JSON.stringify(message));
      return;
    }
    // It has left, or it does not keep up. It goes on from its cursor when it comes back.
    this.release();
    socket.terminate();
  };

  private fail = (fault: unknown): void => {
    this.options.onFault(fault);
    this.end(FAULT);
  };

  private release(): void {
    const { deviceId } = this;
    clearTimeout(this.timer);
    this.leave?.();
    this.leave = undefined;
    this.deviceId = undefined;
    if (deviceId !== undefined) this.options.onEnded(deviceId);
  }
}
