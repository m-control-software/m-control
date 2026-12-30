import { InjectionToken } from '@angular/core';
import type { Socket } from './stream';

/** Everything of the browser that the page needs to talk to its hub. A test gives its own. */
export interface Browser {
  /** Its storages, its address, its events and those of its document. */
  window: Window;
  connect(address: string): Socket;
  fetch: typeof fetch;
  /** undefined: this page may not use them, so two tabs that sign in at once are two devices. */
  locks: Pick<LockManager, 'request'> | undefined;
  /** Loads the page again. The hub lets nothing be cached, so it is the page of the hub that runs. */
  reload(): void;
}

export const BROWSER = new InjectionToken<Browser>('the browser', {
  providedIn: 'root',
  factory: () => ({
    window,
    connect: (address) => new WebSocket(address),
    fetch: (...request) => fetch(...request),
    locks: navigator.locks as LockManager | undefined,
    reload: () => location.reload(),
  }),
});

/** The one-time code that the page was opened with. main.ts takes it out of the address. */
export const CODE = new InjectionToken<string | null>('the code', {
  providedIn: 'root',
  factory: () => null,
});
