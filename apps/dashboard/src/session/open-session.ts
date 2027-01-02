import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import type { Conversation } from '../hub/conversation';
import { Hub } from '../hub/hub';
import { Places } from '../shell/places';

/** The part of a conversation that the view reads. */
export type OpenConversation = Pick<
  Conversation,
  | 'entries'
  | 'why'
  | 'hasOlder'
  | 'isAskingOlder'
  | 'isAtEnd'
  | 'askOlder'
  | 'close'
>;

interface Open {
  id: string;
  conversation: OpenConversation;
}

/**
 * Which session is open, and how. It is no part of the address: a page that is loaded again shows the board, and no
 * history has an id.
 */
@Injectable({ providedIn: 'root' })
export class OpenSession {
  private readonly hub = inject(Hub);
  private readonly now = signal<Open | null>(null);
  private readonly whole = signal(false);
  readonly current = this.now.asReadonly();
  /** It covers the lane too. */
  readonly isWhole = this.whole.asReadonly();

  constructor() {
    const places = inject(Places);
    let at: string | null = null;
    effect(() => {
      const now = places.now();
      // Another place, such as the settings.
      if (at !== null && at !== now) untracked(() => this.close());
      at = now;
    });
    effect(() => {
      const { is } = this.hub.state();
      // Everything else is about a hub that this page has nothing of.
      if (is !== 'live' && is !== 'silent') untracked(() => this.close());
    });
  }

  open(id: string): void {
    if (this.now()?.id === id) return;
    this.now()?.conversation.close();
    this.now.set({ id, conversation: this.hub.openConversation(id) });
  }

  close(): void {
    this.now()?.conversation.close();
    this.now.set(null);
    this.whole.set(false);
  }

  fillWindow(isWhole: boolean): void {
    this.whole.set(isWhole);
  }
}
