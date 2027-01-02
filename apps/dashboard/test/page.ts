import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import {
  computed,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withHashLocation } from '@angular/router';
import type {
  ConversationEntry,
  Notice,
  SharedSettings,
} from '@m-control/contracts';
import { vi } from 'vitest';
import { App } from '../src/app';
import type { Acted } from '../src/hub/act-on-session';
import type { ChangeResult, LimitsChange } from '../src/hub/change-settings';
import type { Reason } from '../src/hub/conversation';
import { Hub, type HubState } from '../src/hub/hub';
import { ROUTES } from '../src/shell/routes';
import { VERSION } from '../src/version';
import { deviceOf, sessionOf, settingsOf } from './fake-hub';
import { fakeLayout } from './fake-layout';

/** What jsdom does not have. The page only wants to know when the system changes. */
export function fakeSystem() {
  const system = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', () => system);
  return system;
}

export function resizeTo(width: number, height: number) {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  window.dispatchEvent(new Event('resize'));
}

/** A conversation that is as the test says. */
export function conversationOf(entries: readonly ConversationEntry[] = []) {
  const all = signal(entries);
  return {
    entries: all,
    why: signal<Reason | null>(entries.length > 0 ? null : 'reading'),
    hasOlder: signal(false),
    isAskingOlder: signal(false),
    isAtEnd: true,
    askOlder: vi.fn(),
    close: vi.fn(() => all.set([])),
  };
}

/** A hub that is as the test says. */
export function hubOf(state: HubState) {
  const notices = signal<Notice['kind'][]>([]);
  const now = signal(state);
  /** Ends each change of the settings that is on its way, the oldest first. */
  const answers: ((result: ChangeResult) => void)[] = [];
  /** The same for what an open session asks for. */
  const acts: ((acted: Acted) => void)[] = [];
  const act = (_id: string) =>
    new Promise<Acted>((resolve) => acts.push(resolve));
  return {
    state: now,
    isOld: computed(() => now().is !== 'live'),
    settings: signal<SharedSettings | null>(settingsOf(10, 30)),
    answers,
    acts,
    showSession: vi.fn(act),
    openFolder: vi.fn(act),
    changeSettings: vi.fn(
      (_change: LimitsChange) =>
        new Promise<ChangeResult>((resolve) => answers.push(resolve))
    ),
    heard: signal<number | null>(null),
    sessions: signal([sessionOf(1)].slice(1)),
    devices: signal([deviceOf(1), deviceOf(2)]),
    isDemo: signal(false),
    notices,
    /** One that reads for ever, until a test gives another one. */
    openConversation: vi.fn((_id: string) => conversationOf()),
    close: vi.fn((kind: Notice['kind']) =>
      notices.update((all) => all.filter((one) => one !== kind))
    ),
  };
}

export const SIGNED_IN: Extract<HubState, { is: 'live' }> = {
  is: 'live',
  since: '2026-12-30T10:00:00Z',
  device: '3f9a1c2e-0c1e-4f7a-8a55-1f2e3d4c5b6a',
};

/** As it is read: a block ends a line, and here a space does. */
export const textOf = (element: Element | null | undefined) =>
  element?.innerHTML
    .replace(/<!--[^]*?-->/g, '')
    .replace(/<\/(?:p|h2|dt|div|section|button)>/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The whole page as main.ts starts it, with a hub that says what the test wants. */
export async function openPage({
  at = '/',
  state = SIGNED_IN as HubState,
  size = [1920, 1080] as [number, number],
} = {}) {
  const system = fakeSystem();
  const layout = fakeLayout();
  resizeTo(...size);
  history.replaceState(null, '', at);
  const hub = hubOf(state);
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideRouter(ROUTES, withHashLocation()),
      // The address of jsdom, and not one that Angular makes up for tests.
      { provide: PlatformLocation, useClass: BrowserPlatformLocation },
      { provide: VERSION, useValue: 'v1.2.3-dev' },
      { provide: Hub, useValue: hub },
    ],
  });
  const fixture = TestBed.createComponent(App);
  const router = TestBed.inject(Router);
  router.initialNavigation();
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  document.body.append(page);
  return {
    page,
    hub,
    system,
    layout,
    router,
    settle: () => fixture.whenStable(),
    textOf: (selector: string) => textOf(page.querySelector(selector)),
    async click(selector: string) {
      page.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    },
    async press(key: string, more: KeyboardEventInit = {}) {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...more,
      });
      (document.activeElement ?? document.body).dispatchEvent(event);
      await fixture.whenStable();
      return event;
    },
  };
}
