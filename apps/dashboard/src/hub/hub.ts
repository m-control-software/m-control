// Before the contracts, and also where the kitchen sink brings this file without main.ts: see there.
import '../no-eval';
import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  CONTRACT_VERSION,
  type Notice,
  type StreamMessage,
  type StreamStart,
} from '@m-control/contracts';
import { EMPTY, apply } from './board';
import { type Act, type Acted, actOnSession } from './act-on-session';
import { BROWSER, CODE } from './browser';
import {
  type ChangeResult,
  changeSettings,
  type LimitsChange,
} from './change-settings';
import { Conversation, askConversation } from './conversation';
import { CLOSED_KEY, ClosedNotices } from './closed-notices';
import { CREDENTIAL_KEY, CredentialStore, type Kept } from './credential';
import { askHealth } from './health';
import { LoadedAgain, forInvalid, forVersion } from './loaded-again';
import { signIn } from './sign-in';
import { BEGIN_MS, type End, openStream } from './stream';
import { Now } from '../now';
import { DEMO_PAGE } from '../version';

/** The hub has answered, and this is why the page shows nothing of it. */
type Door =
  /** `wasBefore`: it has a credential, and the hub does not know that one. */
  | { is: 'not-signed-in'; wasBefore: boolean }
  | { is: 'code-refused' }
  | { is: 'sign-in-failed' }
  | { is: 'not-allowed' }
  | { is: 'full' }
  | { is: 'unfit' };

/** How things are between this page and its hub. It is always exactly one of them. */
export type HubState =
  | { is: 'starting' }
  /** `since`: when this browser was signed in, by its own clock. `device`: its id, as the hub has it. */
  | { is: 'live'; since: string; device: string }
  /** The hub does not answer. The page goes on by itself. */
  | { is: 'silent' }
  | Door;

/** A hub that hangs leaves the stream open, so only a question finds that out. */
const ASK_EVERY_MS = 5000;
const ASK_LIMIT_MS = 2000;
/** A healthy hub was heard within this time. Older than that, the page is not sure any more. */
const FRESH_MS = ASK_EVERY_MS + ASK_LIMIT_MS;
/** A timer that comes later than this has slept, and so has everything on the page. */
const LATE_MS = 2000;
/**
 * How long the page may still look as before when it has to find out first: a hub that is there
 * answers in a few milliseconds, and without this the page would flicker at every return to it.
 */
const DOUBT_MS = 300;

/** Before each new try. On this machine a refused connection costs nothing, so they stay short. */
const PAUSES_MS = [500, 1000, 2000, 4000, 5000];
const PAUSES_WHEN_FULL_MS = [5000, 10_000, 30_000];
/** A stream that ends sooner than this counts as another failure, or a fault would be a loop. */
const STEADY_MS = 5000;
/** For a credential that the hub does not know now. It may know it after its next start. */
const TRY_OLD_MS = 60_000;

/**
 * How long a tab that was just signed in lets no other tab trade its code. What it wrote into the
 * storage needs a moment to the process of another tab, and the lock can be there sooner. The other
 * tab does not wait for so long: the storage tells it, and it is signed in.
 */
const SPREAD_MS = 1000;

const SILENT: HubState = { is: 'silent' };
const STARTING: HubState = { is: 'starting' };

/**
 * The hub, as this page knows it. Nothing else in the page touches the stream, the health or what
 * the browser keeps of the sign-in.
 *
 * What the page says is computed from a few facts, each with one owner, so that two things that
 * happen at once cannot leave it with a state that nobody meant. The rules:
 *
 * - There is one stream at most. The old one is closed before a new one is opened.
 * - `live` means that the stream has begun, and that the hub was heard in the last seven seconds.
 * - A question that got no answer counts only when nothing was heard since it was asked. So it does
 *   not matter in which order answers come.
 * - Every time comes from the clock, never from adding up ticks: a machine can sleep.
 */
@Injectable({ providedIn: 'root' })
export class Hub {
  private readonly browser = inject(BROWSER);
  private readonly clock = inject(Now);
  private readonly store = new CredentialStore(this.browser.window);
  private readonly closedNotices = new ClosedNotices(this.browser.window);
  private readonly loadedAgain = new LoadedAgain(this.browser.window);

  // ----- The facts -----

  /** The browser that is signed in, from the moment when its stream has begun. */
  private readonly signedIn = signal<Kept | null>(null);
  /** The hub was asked, and has not answered since. */
  private readonly isQuiet = signal(false);
  /** The stream was lost, or none could be opened. */
  private readonly isLost = signal(false);
  /** The sign-in takes so long that the page has to say something. */
  private readonly isLate = signal(false);
  private readonly door = signal<Door | null>(null);

  private readonly board = signal(EMPTY);
  private readonly reported = signal<{
    startedAt: string;
    kinds: Notice['kind'][];
  } | null>(null);
  private readonly closed = signal<readonly string[]>([]);
  private readonly lastHeard = signal<number | null>(null);
  private readonly isMadeUp = signal(inject(DEMO_PAGE));

  // ----- What the page shows -----

  readonly state = computed<HubState>(() => {
    if (this.isQuiet() || this.isLost() || this.isLate()) return SILENT;
    const signedIn = this.signedIn();
    if (signedIn) {
      const { since, device } = signedIn;
      return { is: 'live', since, device };
    }
    return this.door() ?? STARTING;
  });
  /** What the page still has is from `heard()` then. */
  readonly isOld = computed(() => this.state().is !== 'live');
  /** When the hub was last heard, by the clock of this browser. null: not in this visit. */
  readonly heard = this.lastHeard.asReadonly();
  readonly sessions = computed(() => this.board().sessions);
  readonly devices = computed(() => this.board().devices);
  /** What all screens share. null: the hub has said none, or not to this browser. */
  readonly settings = computed(() => this.board().settings);
  /**
   * The sessions are made up, and the page has to say so as long as this is true. It stays as the hub
   * said it last, also while that one does not answer.
   */
  readonly isDemo = this.isMadeUp.asReadonly();
  /** What was wrong when the hub was started, without what the user has closed. */
  readonly notices = computed(
    () =>
      this.reported()?.kinds.filter((kind) => !this.closed().includes(kind)) ??
      [],
    // Every connection says them again, and that is no news.
    { equal: (a, b) => a.join() === b.join() }
  );

  // ----- What goes on -----

  private stream: { close(): void } | null = null;
  /** When the stream of now has begun. null: it has not, or there is none. */
  private begunAt: number | null = null;
  /** A code that was not traded yet. */
  private code = inject(CODE);
  private isTrading = false;
  /** The credential that this hub does not know, or that may see nothing. */
  private refused: string | null = null;
  /** The one that was refused once. The hub also does that when `hello` came too late. */
  private doubted: string | null = null;
  private unfitVersion: number | null = null;
  /** Of the view that is open, or of the last one: that one has no text any more. */
  private conversation: Conversation | null = null;
  private losses = 0;
  private timesFull = 0;
  /** How often the hub was heard. */
  private hearings = 0;
  private lastTick = Date.now();
  /** The page is gone, or loads itself again. */
  private isOver = false;

  private again: Timer;
  private grace: Timer;
  private lateness: Timer;
  private readonly watch = setInterval(() => this.tick(), ASK_EVERY_MS);
  private readonly listening = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.leave());
    this.listen();
    this.expectSoon();
    this.ask();
    this.proceed();
  }

  /** Closes one notice, for this browser and for as long as this hub runs. */
  close(kind: Notice['kind']): void {
    const startedAt = this.reported()?.startedAt;
    if (startedAt === undefined) return;
    this.closedNotices.close(startedAt, kind);
    this.readClosed();
  }

  /** Asks for other settings. What they are then comes on the stream, as for every other screen. */
  async changeSettings(change: LimitsChange): Promise<ChangeResult> {
    const signedIn = this.signedIn();
    if (!signedIn) return 'not-signed-in';
    const { fetch } = this.browser;
    const { credential } = signedIn;
    const result = await changeSettings(
      change,
      credential,
      this.pageAddress,
      fetch
    );
    if (result !== 'no-answer' && !this.isOver) this.hears();
    return result;
  }

  /** Has the hub bring the window of this session to the front of its computer. */
  showSession(id: string): Promise<Acted> {
    return this.act('window', id);
  }

  /** Has the hub open the folder of this session in the file manager of its computer. */
  openFolder(id: string): Promise<Acted> {
    return this.act('folder', id);
  }

  private async act(act: Act, id: string): Promise<Acted> {
    const signedIn = this.signedIn();
    if (!signedIn) return { outcome: 'not-allowed', program: null };
    const { credential } = signedIn;
    const { fetch } = this.browser;
    const acted = await actOnSession(
      act,
      id,
      credential,
      this.pageAddress,
      fetch
    );
    if (acted.outcome !== 'unknown' && !this.isOver) this.hears();
    return acted;
  }

  /**
   * Begins to read the conversation of this session, and ends the one before. Nothing of it is asked for without
   * this. Whoever has asked closes it: until then the page has its text.
   */
  openConversation(session: string): Conversation {
    this.conversation?.close();
    return untracked(
      () =>
        (this.conversation = new Conversation(session, {
          ask: async (query) => {
            const signedIn = this.signedIn();
            if (!signedIn) return 'no-answer';
            const answer = await askConversation(
              query,
              signedIn.credential,
              this.pageAddress,
              this.browser.fetch
            );
            if (answer !== 'no-answer' && !this.isOver) this.hears();
            return answer;
          },
          canAsk: () =>
            this.state().is === 'live' &&
            this.browser.window.document.visibilityState !== 'hidden',
          session: () =>
            this.sessions().find(({ id }) => id === session) ?? null,
        }))
    );
  }

  /** For a code that reaches a page which is open already. One that is signed in needs none. */
  offerCode(code: string): void {
    if (this.isOver || this.begunAt !== null) return;
    this.code = code;
    // Whoever is at it now finds the code when it is needed.
    if (this.stream || this.isTrading || this.unfitVersion !== null) return;
    this.proceed();
  }

  // ----- Asking the hub: is it there, and which version is it? -----

  private tick(): void {
    const now = Date.now();
    const hasSlept = now - this.lastTick > ASK_EVERY_MS + LATE_MS;
    this.lastTick = now;
    this.clock.read();
    if (hasSlept) this.wakeUp();
    else this.ask();
  }

  /** The page is shown again, or runs again: what it has may be old, and nobody has said so. */
  private wakeUp(): void {
    if (this.isOver) return;
    const heard = this.lastHeard();
    this.clock.read();
    this.ask(heard !== null && Date.now() - heard > FRESH_MS);
    this.goOn();
    this.conversation?.changed();
  }

  private ask(isInDoubt = false): void {
    const before = this.hearings;
    const askedAt = Date.now();
    const stop = new AbortController();
    const noAnswer = () => {
      if (this.isOver || this.hearings !== before) return;
      this.clock.read();
      this.isQuiet.set(true);
    };
    const limit = setTimeout(() => {
      stop.abort();
      // The machine slept meanwhile, so this says nothing about the hub.
      if (Date.now() - askedAt > ASK_LIMIT_MS + LATE_MS) this.wakeUp();
      else noAnswer();
    }, ASK_LIMIT_MS);
    if (isInDoubt) setTimeout(noAnswer, DOUBT_MS);
    void askHealth(this.pageAddress, stop.signal, this.browser.fetch).then(
      (version) => {
        clearTimeout(limit);
        if (this.isOver || stop.signal.aborted) return;
        if (version === null) noAnswer();
        else this.answered(version);
      }
    );
  }

  private answered(version: number): void {
    const wasAway = this.isQuiet();
    this.hears();
    if (version !== CONTRACT_VERSION) return this.doesNotFit(version);
    const wasUnfit = this.unfitVersion !== null;
    this.unfitVersion = null;
    // Stream and health have both said so. One alone is not enough, or this would be a loop.
    if (this.begunAt !== null) this.loadedAgain.fits();
    if (wasAway || wasUnfit) this.goOn();
    if (wasAway) this.conversation?.changed();
  }

  private hears(): void {
    this.hearings += 1;
    this.lastHeard.set(Date.now());
    // A clock that is still a second behind would make what the hub says now younger than it is.
    this.clock.read();
    this.isQuiet.set(false);
  }

  // ----- The way to a stream -----

  /** Tries again now, whatever the pause, unless something is on its way already. */
  private goOn(): void {
    if (this.isOver || this.stream || this.isTrading) return;
    if (this.unfitVersion !== null || this.door()?.is === 'not-allowed') return;
    this.refused = null;
    this.doubted = null;
    this.proceed();
  }

  private goOnIn(ms: number): void {
    clearTimeout(this.again);
    this.again = setTimeout(() => this.goOn(), ms);
  }

  /**
   * The one place that decides what comes next. The storage is read each time: another tab may have
   * signed this browser in meanwhile.
   *
   * @param otherwise what is true when there is nothing left to try
   */
  private proceed(otherwise?: Door): void {
    const kept = this.store.read();
    if (kept && kept.credential !== this.refused) this.connect(kept);
    else if (this.code !== null && this.store.canKeep()) void this.trade();
    else
      this.stayOutside(
        otherwise ?? { is: 'not-signed-in', wasBefore: kept !== null }
      );
  }

  private connect(kept: Kept): void {
    this.closeStream();
    this.stream = openStream({
      pageAddress: this.pageAddress,
      connect: this.browser.connect,
      credential: kept.credential,
      cursor: this.board().cursor,
      onMessage: (message) => this.take(message),
      onBegun: () => this.begin(kept),
      onEnd: (why) => {
        this.stream = null;
        this.ended(why, kept);
      },
    });
  }

  private take(message: StreamMessage): void {
    this.hears();
    if (message.type !== 'start') {
      this.board.update((board) => apply(board, message));
      return this.tellConversation(message);
    }
    const { startedAt, notices, demo } = message;
    if (demo !== this.isMadeUp()) {
      // Another kind of hub is at this address now. What is left of the one before it is not of this one.
      this.empty();
      this.isMadeUp.set(demo);
    }
    this.reported.set({ startedAt, kinds: notices.map(({ kind }) => kind) });
    this.readClosed();
  }

  /** What was just said, if it is about the session that is open. */
  private tellConversation(message: Exclude<StreamMessage, StreamStart>): void {
    const { conversation } = this;
    if (!conversation) return;
    if (message.type !== 'snapshot') {
      if (message.topic !== 'sessions') return;
      const { id } = message.type === 'gone' ? message : message.entity;
      if (id !== conversation.session) return;
    }
    if (this.sessions().some(({ id }) => id === conversation.session))
      conversation.changed();
    else conversation.gone();
  }

  /** Nothing that is left is of this hub, or for this browser. */
  private empty(): void {
    this.board.set(EMPTY);
    this.conversation?.gone();
  }

  private begin(kept: Kept): void {
    this.settle();
    this.signedIn.set(kept);
    this.door.set(null);
    this.begunAt = Date.now();
    this.code = null;
    this.refused = null;
    this.doubted = null;
    this.timesFull = 0;
    this.conversation?.changed();
  }

  private ended(why: End, { credential }: Kept): void {
    if (typeof why === 'object') return this.doesNotFit(why.version);
    switch (why) {
      case 'invalid':
        return this.doesNotFit();
      case 'stopped':
      case 'lost':
        return this.lose(why);
      case 'full':
        // Or a code that comes before the next try would be taken for one that nobody needs.
        this.begunAt = null;
        this.settle();
        this.signedIn.set(null);
        this.conversation?.gone();
        this.door.set({ is: 'full' });
        return this.goOnIn(pauseAfter(this.timesFull++, PAUSES_WHEN_FULL_MS));
      case 'not-signed-in':
        if (this.doubted !== credential) {
          this.doubted = credential;
          return this.proceed();
        }
        this.refused = credential;
        return this.proceed({ is: 'not-signed-in', wasBefore: true });
      case 'not-allowed':
        this.refused = credential;
        return this.proceed({ is: 'not-allowed' });
    }
  }

  private lose(why: 'stopped' | 'lost'): void {
    const wasSteady =
      this.begunAt !== null && Date.now() - this.begunAt >= STEADY_MS;
    this.begunAt = null;
    if (wasSteady) this.losses = 0;
    // A tab that was frozen loses its stream when it runs again, and the hub is there.
    if (wasSteady && why === 'lost') {
      this.grace = setTimeout(() => this.sayLost(), DOUBT_MS);
      return this.proceed();
    }
    this.sayLost();
    this.goOnIn(pauseAfter(this.losses++, PAUSES_MS));
  }

  private sayLost(): void {
    this.settle();
    this.clock.read();
    this.isLost.set(true);
  }

  // ----- The sign-in -----

  /** One tab at a time, so that tabs that open together are one device. */
  private async trade(): Promise<void> {
    if (this.isTrading) return;
    this.isTrading = true;
    this.expectSoon();
    let goOn: () => void;
    try {
      goOn = await this.inTurn(() => this.tradeNow());
    } finally {
      this.isTrading = false;
    }
    // A stream: another tab was signed in meanwhile, and this one has seen it.
    if (!this.isOver && !this.stream) goOn();
  }

  /** Gives what `act` gives, as soon as it is there. The next tab has to wait longer. */
  private inTurn<T>(act: () => Promise<T>): Promise<T> {
    const { locks } = this.browser;
    if (!locks) return act();
    return new Promise((resolve, reject) => {
      locks
        .request('m-control.sign-in', async () => {
          const before = this.store.read()?.credential;
          resolve(await act());
          if (this.store.read()?.credential !== before)
            await new Promise((next) => setTimeout(next, SPREAD_MS));
        })
        .catch(reject);
    });
  }

  /** Gives what to do next. */
  private async tradeNow(): Promise<() => void> {
    const { code } = this;
    const before = this.store.read();
    const isKnown = before !== null && before.credential !== this.refused;
    if (isKnown || code === null || this.isOver) return () => this.proceed();

    this.code = null;
    const result = await signIn(code, this.pageAddress, this.browser.fetch);
    if (result.is !== 'no-answer') this.hears();
    switch (result.is) {
      case 'signed-in': {
        const { credential, device } = result.answer;
        const since = new Date().toISOString();
        return this.store.keep({ credential, device: device.id, since })
          ? () => this.proceed()
          : () =>
              this.stayOutside({
                is: 'not-signed-in',
                wasBefore: before !== null,
              });
      }
      case 'refused':
        return () => this.proceed({ is: 'code-refused' });
      case 'failed':
        return () => this.proceed({ is: 'sign-in-failed' });
      case 'no-answer':
        // Whether the hub got it is not known. If it did, it says so the next time.
        this.code ??= code;
        return () => this.lose('stopped');
    }
  }

  // ----- When it goes no further -----

  /** Not signed in, and nothing left to try but an old credential. */
  private stayOutside(door: Door): void {
    this.closeStream();
    this.settle();
    this.signedIn.set(null);
    this.empty();
    this.reported.set(null);
    // What came of the code says more, until a stream has begun.
    const before = this.door()?.is;
    const saysMore = before === 'code-refused' || before === 'sign-in-failed';
    if (!(saysMore && door.is === 'not-signed-in')) this.door.set(door);
    if (this.store.read()) this.goOnIn(TRY_OLD_MS);
  }

  /** @param version the one of the hub. Without it: a message that this page cannot read */
  private doesNotFit(version?: number): void {
    if (this.unfitVersion !== null && this.unfitVersion === version) return;
    this.closeStream();
    this.settle();
    this.signedIn.set(null);
    this.empty();
    this.reported.set(null);
    this.door.set(null);
    const reason =
      version === undefined
        ? forInvalid(CONTRACT_VERSION)
        : forVersion(version);
    if (this.loadedAgain.note(reason)) {
      this.leave();
      this.browser.reload();
      return;
    }
    this.door.set({ is: 'unfit' });
    this.unfitVersion = version ?? null;
    // With another version the health says when it is worth to try again.
    if (version === undefined) this.goOnIn(TRY_OLD_MS);
  }

  // ----- Small things -----

  private get pageAddress(): string {
    return this.browser.window.location.href;
  }

  /** For a sign-in: when nothing is known in time, the page says so, and the sign-in goes on. */
  private expectSoon(): void {
    this.lateness ??= setTimeout(() => {
      this.clock.read();
      this.isLate.set(true);
    }, BEGIN_MS);
  }

  /** Something is known now, so whatever was waited for is over. */
  private settle(): void {
    clearTimeout(this.again);
    clearTimeout(this.grace);
    clearTimeout(this.lateness);
    this.lateness = undefined;
    this.isLate.set(false);
    this.isLost.set(false);
  }

  private closeStream(): void {
    this.stream?.close();
    this.stream = null;
    this.begunAt = null;
    clearTimeout(this.again);
  }

  private readClosed(): void {
    const startedAt = this.reported()?.startedAt;
    if (startedAt !== undefined)
      this.closed.set(this.closedNotices.of(startedAt));
  }

  private listen(): void {
    const { window } = this.browser;
    const { document } = window;
    const { signal } = this.listening;
    const wakeUp = () => this.wakeUp();
    document.addEventListener(
      'visibilitychange',
      () => document.visibilityState === 'visible' && wakeUp(),
      { signal }
    );
    document.addEventListener('resume', wakeUp, { signal });
    window.addEventListener('online', wakeUp, { signal });
    window.addEventListener(
      'pageshow',
      ({ persisted }) => persisted && wakeUp(),
      { signal }
    );
    window.addEventListener('storage', ({ key }) => this.onStorage(key), {
      signal,
    });
  }

  /** Another tab of this browser has written something. */
  private onStorage(key: string | null): void {
    // No key: it has emptied the storage.
    if (key === CLOSED_KEY || key === null) this.readClosed();
    if (key !== CREDENTIAL_KEY || this.begunAt !== null) return;
    if (this.unfitVersion !== null) return;
    const kept = this.store.read();
    if (kept && kept.credential !== this.refused) this.connect(kept);
  }

  private leave(): void {
    this.isOver = true;
    this.conversation?.close();
    clearInterval(this.watch);
    this.listening.abort();
    this.closeStream();
    this.settle();
  }
}

type Timer = ReturnType<typeof setTimeout> | undefined;

const pauseAfter = (failures: number, pauses: readonly number[]): number =>
  pauses[Math.min(failures, pauses.length - 1)];
