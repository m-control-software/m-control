import { signal } from '@angular/core';
import type { SignInState } from './visit';

/**
 * The visits of this page, one after the other: the one of the load, and one for each code that comes
 * into the page later. Two at once would trade two codes, and the hub would have a device too many.
 * B-123 puts the stream in its place.
 */
export class Visits {
  /** null until it is known. That takes five seconds at most. */
  readonly state = signal<SignInState | null>(null);
  /** Not there: nothing waits. */
  private next?: { code: string | null };
  private isVisiting = false;

  constructor(
    private readonly visit: (code: string | null) => Promise<SignInState>
  ) {}

  /** While a visit runs, the code waits. Of two that wait the newer one counts. */
  async start(code: string | null) {
    this.next = { code };
    if (this.isVisiting) return;
    this.isVisiting = true;
    try {
      while (this.next) {
        const { code: one } = this.next;
        this.next = undefined;
        const state = await this.visit(one);
        // Not what a code said that a newer one follows.
        if (!this.next) this.state.set(state);
      }
    } finally {
      this.isVisiting = false;
    }
  }
}
