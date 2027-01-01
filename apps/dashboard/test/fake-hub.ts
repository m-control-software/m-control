import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type AgentSession,
  CONTRACT_VERSION,
  CONVERSATION_LIMITS,
  type ConversationEntry,
  type KnownDevice,
  type Notice,
  SETTING_DEFAULTS,
  type SessionConversation,
  type SharedSettings,
  type StreamMessage,
} from '@m-control/contracts';
import { BROWSER, type Browser, CODE } from '../src/hub/browser';
import { Hub } from '../src/hub/hub';
import type { Socket } from '../src/hub/stream';

/**
 * A hub and a browser for the tests of `Hub`, all in the memory of the test and by its fake
 * timers. They do what the real ones were seen doing (design.md of B-123, "What was tried").
 */

const HUB = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const idOf = (n: number) =>
  `9b2d7f34-0c1e-4f7a-8a55-${String(n).padStart(12, '0')}`;

export const deviceOf = (n: number): KnownDevice => ({
  hubId: HUB,
  id: idOf(n),
  place: 'this-machine',
  scopes: ['status', 'content', 'admin'],
  client: 'browser',
  createdAt: '2026-12-30T08:00:00.000Z',
});
export const settingsOf = (
  alertMin: number,
  takeoverMin: number
): SharedSettings => ({ hubId: HUB, alertMin, takeoverMin });
export const sessionOf = (
  n: number,
  more: Partial<AgentSession> = {}
): AgentSession => ({
  hubId: HUB,
  id: idOf(n),
  agent: 'claude',
  profile: null,
  surface: 'terminal',
  project: 'tidepool',
  title: null,
  branch: null,
  status: 'working',
  statusSince: null,
  statusSource: 'registry',
  verified: true,
  readAt: '2026-12-30T08:00:00.000Z',
  lastStatus: null,
  sensitivity: 'local-only',
  ...more,
});

class FakeSocket extends EventTarget {
  isOpen = false;
  /** Closed by the page. */
  isClosed = false;
  /** Closed by the hub, or lost. */
  isLost = false;
  readonly sent: string[] = [];
  constructor(
    readonly address: string,
    private readonly onSent: (text: string) => void,
    private readonly onSaid: () => void
  ) {
    super();
  }
  send(text: string) {
    this.sent.push(text);
    this.onSent(text);
  }
  close() {
    this.isClosed = true;
  }
  get isThere() {
    return !this.isClosed && !this.isLost;
  }
  say(data: unknown) {
    if (!this.isThere) return;
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    this.onSaid();
    this.dispatchEvent(new MessageEvent('message', { data: text }));
  }
  hangUp(code: number) {
    if (!this.isThere) return;
    this.isLost = true;
    this.dispatchEvent(new CloseEvent('close', { code }));
  }
}

export class FakeHub {
  mode: 'up' | 'down' | 'frozen' = 'up';
  version = CONTRACT_VERSION;
  /** What the health says, when it is not the same as the stream. */
  healthVersion: number | null = null;
  notices: Notice['kind'][] = [];
  isDemo = false;
  readonly known = new Set<string>();
  readonly codes = new Set<string>();
  sessions: AgentSession[] = [];
  devices: KnownDevice[] = [];
  settings: SharedSettings = { hubId: HUB, ...SETTING_DEFAULTS };
  /** Every hello ends with this code, as long as it is set. */
  closesWith: number | null = null;
  /** It says nothing on the stream, and answers everything else. */
  isMute = false;
  /** What it does with a code that is good. */
  signsIn = true;
  /** Every change of the settings is a fault, as when they cannot be written. */
  savesNothing = false;
  latency = () => 5;
  /** How long a sign-in and a question for the health take. Without it: as everything else. */
  tradesIn: number | undefined;
  answersIn: number | undefined;
  /** How long the answer to a change takes. The stream can be faster, and slower. */
  savesIn: number | undefined;
  /** How long it reads in a log. */
  readsIn: number | undefined;
  /** What the log of each session says, by the id. Without one, it has none yet. */
  readonly logs = new Map<string, ConversationEntry[]>();
  /** Every answer of this kind until it is null again: a word of the contract, or a status of HTTP. */
  readsAs: SessionConversation['readable'] | number | null = null;
  /** How many entries one answer has. */
  entriesPerAnswer: number = CONVERSATION_LIMITS.entries;
  /** The query of each request for a conversation, and when it came. */
  readonly conversationsAsked: { at: number; query: Record<string, string> }[] =
    [];
  /** Another log: every cursor of before is none. */
  logNumber = 1;

  readonly sockets: FakeSocket[] = [];
  readonly traded: string[] = [];
  /** Each change of the settings that arrived, without its key, and the keys. */
  readonly changesAsked: object[] = [];
  readonly keys = new Set<string>();
  asked = 0;
  /** When it last said something that reached somebody. */
  spokeAt = 0;
  made = 0;
  private run = 1;
  private startedAt = new Date().toISOString();
  private changes: object[] = [];
  /** What a frozen process finds when it runs again. */
  private waiting: (() => void)[] = [];

  /** The sockets that the page has not closed and that were not lost. */
  get open() {
    return this.sockets.filter((socket) => socket.isThere);
  }

  // ----- What happens to it -----

  stop() {
    this.end(1001);
  }
  kill() {
    this.end(1006);
  }
  private end(code: number) {
    this.mode = 'down';
    this.waiting = [];
    for (const socket of this.open) setTimeout(() => socket.hangUp(code), 3);
    for (const fail of this.dying.splice(0)) setTimeout(fail, 3);
  }
  freeze() {
    if (this.mode === 'up') this.mode = 'frozen';
  }
  thaw() {
    if (this.mode !== 'frozen') return;
    this.mode = 'up';
    for (const act of this.waiting.splice(0)) act();
  }
  /** Another run: it knows its devices, and no cursor of the one before. */
  start() {
    if (this.mode !== 'down') this.kill();
    this.mode = 'up';
    this.run += 1;
    this.changes = [];
    this.codes.clear();
    this.startedAt = new Date().toISOString();
  }

  put(entity: AgentSession | KnownDevice) {
    const isDevice = 'client' in entity;
    const list: { id: string }[] = isDevice ? this.devices : this.sessions;
    const at = list.findIndex(({ id }) => id === entity.id);
    list.splice(at < 0 ? list.length : at, 1, entity);
    const topic = isDevice ? 'devices' : 'sessions';
    this.tell({ type: 'changed', topic, entity });
  }
  /** Another screen has changed them, or this one. */
  change(change: Partial<SharedSettings>) {
    this.settings = { ...this.settings, ...change };
    this.tell({ type: 'changed', topic: 'settings', entity: this.settings });
  }
  remove(n: number) {
    const id = idOf(n);
    this.sessions = this.sessions.filter((one) => one.id !== id);
    this.tell({ type: 'gone', topic: 'sessions', hubId: HUB, id });
  }
  /** With `mctl hub devices remove`. The browser that has the credential is not told. */
  removeDevice(n: number, credential?: string) {
    const id = idOf(n);
    if (credential !== undefined) this.known.delete(credential);
    for (const socket of this.open)
      if (credential !== undefined && socket.sent[0]?.includes(credential))
        socket.hangUp(4401);
    this.devices = this.devices.filter((one) => one.id !== id);
    this.tell({ type: 'gone', topic: 'devices', hubId: HUB, id });
  }
  private tell(change: object) {
    this.changes.push(change);
    const message = { ...change, cursor: this.cursorAt(this.changes.length) };
    for (const socket of this.open)
      if (socket.isOpen && this.greeted.has(socket))
        this.act(() => socket.say(message), this.inOrder());
  }

  // ----- What it answers -----

  connect = (address: string): Socket => {
    const socket = new FakeSocket(
      address,
      (text) => this.act(() => this.greet(socket, JSON.parse(text))),
      () => (this.spokeAt = Date.now())
    );
    this.sockets.push(socket);
    if (this.mode === 'down') setTimeout(() => socket.hangUp(1006), 3);
    else
      this.act(() => {
        if (!socket.isThere) return;
        socket.isOpen = true;
        socket.dispatchEvent(new Event('open'));
      });
    return socket as unknown as Socket;
  };

  fetch = ((address: URL, init: RequestInit = {}) =>
    new Promise<Response>((resolve, reject) => {
      const fail = () => reject(new TypeError('Failed to fetch'));
      init.signal?.addEventListener('abort', () =>
        reject(new DOMException('x', 'AbortError'))
      );
      if (this.mode === 'down') return void setTimeout(fail, 3);
      if (address.pathname === '/api/session-conversation')
        this.conversationsAsked.push({
          at: Date.now(),
          query: Object.fromEntries(address.searchParams),
        });
      const { run } = this;
      this.dying.push(fail);
      this.act(
        () => {
          if (this.run === run) resolve(this.answer(address, init));
        },
        address.pathname === '/api/session-conversation'
          ? this.readsIn
          : address.pathname === '/api/sign-in'
            ? this.tradesIn
            : address.pathname === '/api/settings'
              ? this.savesIn
              : this.answersIn
      );
    })) as unknown as typeof fetch;
  /** The requests that a hub which ends leaves without an answer. */
  private readonly dying: (() => void)[] = [];

  private answer(
    { pathname: path, searchParams }: URL,
    { body, headers }: RequestInit
  ): Response {
    this.spokeAt = Date.now();
    if (path === '/api/health') {
      this.asked += 1;
      const contractVersion = this.healthVersion ?? this.version;
      return Response.json({ status: 'ok', contractVersion });
    }
    const given = new Headers(headers).get('authorization') ?? '';
    const isKnown = this.known.has(given.replace('Bearer ', ''));
    if (path === '/api/session-conversation') {
      if (!isKnown) return Response.json({}, { status: 401 });
      return this.read(Object.fromEntries(searchParams));
    }
    const content = JSON.parse(String(body));
    if (path === '/api/settings') {
      if (!isKnown) return Response.json({}, { status: 401 });
      const { idempotencyKey, ...change } = content;
      this.keys.add(idempotencyKey);
      this.changesAsked.push(change);
      if (this.savesNothing) return Response.json({}, { status: 500 });
      const next = { ...this.settings, ...change };
      if (next.alertMin >= next.takeoverMin)
        return Response.json({}, { status: 400 });
      this.change(change);
      return Response.json(next);
    }
    const { code } = content;
    this.traded.push(code);
    if (!this.signsIn) return Response.json({}, { status: 500 });
    if (!this.codes.delete(code)) return Response.json({}, { status: 401 });
    this.made += 1;
    const credential = `mctl_${this.made}`;
    this.known.add(credential);
    const { hubId, id, place, scopes } = deviceOf(100 + this.made);
    this.put(deviceOf(100 + this.made));
    const device = { hubId, id, place, scopes };
    return Response.json({ credential, device });
  }

  /** A part of a log, as the real one gives it: from its end, before a place, or after one. */
  private read({ session, before, after }: Record<string, string>): Response {
    const { readsAs, entriesPerAnswer: most } = this;
    if (typeof readsAs === 'number')
      return Response.json({}, { status: readsAs });
    if (!this.sessions.some(({ id }) => id === session))
      return Response.json({}, { status: 404 });
    const log = this.logs.get(session);
    const readable = readsAs ?? (log ? 'yes' : 'not-yet');
    const answer = (more: Partial<SessionConversation>) =>
      Response.json({
        hubId: HUB,
        id: session,
        readable,
        reset: false,
        entries: [],
        more: false,
        older: null,
        newer: null,
        ...more,
      } satisfies SessionConversation);
    if (!log || readable !== 'yes') return answer({});
    const run = String(this.logNumber).padStart(8, '0');
    const placeOf = (cursor: string | undefined) => {
      const [digest, at] = (cursor ?? '').split('.');
      return digest === run && Number(at) <= log.length ? Number(at) : null;
    };
    const part = (from: number, to: number) => ({
      entries: log.slice(from, to),
      older: from === 0 ? null : `${run}.${from}`,
      newer: `${run}.${to}`,
    });
    const [to, from] = [placeOf(before), placeOf(after)];
    if (to !== null) return answer(part(Math.max(0, to - most), to));
    if (from !== null) {
      const end = Math.min(log.length, from + most);
      return answer({ ...part(from, end), more: end < log.length });
    }
    return answer({
      ...part(Math.max(0, log.length - most), log.length),
      reset: true,
    });
  }

  private readonly greeted = new Set<FakeSocket>();
  private greet(
    socket: FakeSocket,
    { credential, cursor }: { credential: string; cursor: string | null }
  ) {
    if (this.isMute) return;
    if (this.closesWith !== null) return socket.hangUp(this.closesWith);
    if (!this.known.has(credential)) return socket.hangUp(4401);
    this.greeted.add(socket);
    const [run, at] = (cursor ?? '').split('.').map(Number);
    const resumed = run === this.run;
    socket.say({
      type: 'start',
      contractVersion: this.version,
      hubId: HUB,
      startedAt: this.startedAt,
      demo: this.isDemo,
      resumed,
      notices: this.notices.map((kind) => ({ kind })),
    });
    if (resumed)
      this.changes
        .slice(at)
        .forEach((change, i) =>
          socket.say({ ...change, cursor: this.cursorAt(at + i + 1) })
        );
    else
      socket.say({
        type: 'snapshot',
        cursor: this.cursorAt(this.changes.length),
        sessions: this.sessions,
        devices: this.devices,
        settings: this.settings,
      } satisfies StreamMessage);
  }
  private readonly cursorAt = (n: number) => `${this.run}.${n}`;

  /** A message never overtakes the one before it. */
  private inOrder(): number {
    const now = Date.now();
    this.lastSaid = Math.max(now + this.latency(), this.lastSaid);
    return this.lastSaid - now;
  }
  private lastSaid = 0;

  /** Now, or when a frozen process runs again. A process that ends does nothing more. */
  private act(what: () => void, ms = this.latency()) {
    const { run } = this;
    setTimeout(() => {
      if (this.run !== run || this.mode === 'down') return;
      if (this.mode === 'frozen') this.waiting.push(what);
      else what();
    }, ms);
  }
}

/** A storage that can be turned off, or take nothing more. */
export class FakeStorage {
  is: 'on' | 'off' | 'full' = 'on';
  private readonly texts = new Map<string, string>();
  get length() {
    return this.texts.size;
  }
  getItem(key: string) {
    return this.texts.get(key) ?? null;
  }
  setItem(key: string, text: string) {
    if (this.is === 'full') throw new DOMException('x', 'QuotaExceededError');
    this.texts.set(key, text);
  }
  removeItem(key: string) {
    this.texts.delete(key);
  }
  clear() {
    this.texts.clear();
  }
}

/** One browser: its tabs share the storage and the locks. */
export class FakeBrowser {
  readonly storage = new FakeStorage();
  readonly tabs: Tab[] = [];
  hasLocks = true;
  /**
   * How long a text that one tab has written needs to the others: each has a process of its own. A
   * lock can be quicker, and was in 3 of 60 tries with a real Chrome.
   */
  spreadsIn = 30;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(readonly hub: FakeHub) {}

  /** A browser that this hub knows. */
  signedIn(credential = 'mctl_old'): this {
    this.hub.known.add(credential);
    this.keeps(credential);
    return this;
  }
  keeps(credential: string) {
    const since = '2026-12-01T10:00:00.000Z';
    this.storage.setItem(
      'm-control.credential',
      JSON.stringify({ credential, device: idOf(1), since })
    );
  }
  get credential(): string | null {
    const text = this.storage.getItem('m-control.credential');
    return text && JSON.parse(text).credential;
  }
  readonly locks = {
    request: (_name: string, act: () => Promise<unknown>) => {
      const mine = this.queue.then(act);
      this.queue = mine.catch(() => undefined);
      return mine;
    },
  };
  open(code: string | null = null): Tab {
    const tab = new Tab(this, code);
    this.tabs.push(tab);
    return tab;
  }
}

export class Tab {
  readonly session = new FakeStorage();
  /** What this tab still reads, because the news has not reached it. */
  readonly stale = new Map<string, string>();
  readonly window: EventTarget;
  readonly document = Object.assign(new EventTarget(), {
    visibilityState: 'visible',
  });
  page!: Hub;
  loads = 0;
  /** How often the page has loaded itself again. */
  get reloads() {
    return this.loads - 1;
  }
  private injector: EnvironmentInjector | undefined;

  constructor(
    private readonly browser: FakeBrowser,
    code: string | null
  ) {
    const { storage } = browser;
    const local = Object.create(storage) as Storage;
    local.getItem = (key) => this.stale.get(key) ?? storage.getItem(key);
    // Every other tab has it a moment later, and gets the event then.
    local.setItem = (key, text) => {
      const before = storage.getItem(key);
      storage.setItem(key, text);
      if (before === text) return;
      for (const tab of browser.tabs) {
        if (tab === this) continue;
        tab.stale.set(key, before ?? 'null');
        setTimeout(() => {
          tab.stale.delete(key);
          tab.window.dispatchEvent(new StorageEvent('storage', { key }));
        }, browser.spreadsIn);
      }
    };
    this.window = Object.defineProperties(new EventTarget(), {
      document: { value: this.document },
      location: { value: { href: 'http://127.0.0.1:29640/' } },
      localStorage: {
        get: () => {
          if (browser.storage.is !== 'off') return local;
          throw new DOMException('denied', 'SecurityError');
        },
      },
      sessionStorage: {
        get: () => {
          if (this.session.is !== 'off') return this.session;
          throw new DOMException('denied', 'SecurityError');
        },
      },
    });
    this.load(code);
  }

  load(code: string | null = null) {
    this.injector?.destroy();
    this.loads += 1;
    if (this.loads > 100) throw new Error('the page loads itself in a loop');
    const { hub } = this.browser;
    const browser: Browser = {
      window: this.window as unknown as Window,
      connect: hub.connect,
      fetch: hub.fetch,
      locks: this.browser.hasLocks
        ? (this.browser.locks as unknown as Browser['locks'])
        : undefined,
      reload: () => void setTimeout(() => this.load()),
    };
    this.injector = createEnvironmentInjector(
      [
        { provide: BROWSER, useValue: browser },
        { provide: CODE, useValue: code },
        Hub,
      ],
      TestBed.inject(EnvironmentInjector)
    );
    this.page = this.injector.get(Hub);
  }
  close() {
    this.injector?.destroy();
    this.injector = undefined;
  }

  get is() {
    return this.page.state().is;
  }
  hide() {
    this.document.visibilityState = 'hidden';
    this.document.dispatchEvent(new Event('visibilitychange'));
  }
  show() {
    this.document.visibilityState = 'visible';
    this.document.dispatchEvent(new Event('visibilitychange'));
  }
  resume() {
    this.document.dispatchEvent(new Event('resume'));
  }
}
