import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import {
  provideZonelessChangeDetection,
  signal,
  type WritableSignal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withHashLocation } from '@angular/router';
import { vi } from 'vitest';
import { App } from '../src/app';
import type { SignInState } from '../src/hub/visit';
import { Visits } from '../src/hub/visits';
import { ROUTES } from '../src/shell/routes';
import { VERSION } from '../src/version';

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

export const SIGNED_IN: SignInState = {
  is: 'signed-in',
  since: '2026-12-30T10:00:00Z',
};

/** The whole page as main.ts starts it, with a hub that says what the test wants. */
export async function openPage({
  at = '/',
  state = SIGNED_IN as SignInState | null,
  size = [1920, 1080] as [number, number],
} = {}) {
  fakeSystem();
  resizeTo(...size);
  history.replaceState(null, '', at);
  const known: WritableSignal<SignInState | null> = signal(state);
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideRouter(ROUTES, withHashLocation()),
      // The address of jsdom, and not one that Angular makes up for tests.
      { provide: PlatformLocation, useClass: BrowserPlatformLocation },
      { provide: VERSION, useValue: 'v1.2.3-dev' },
      { provide: Visits, useValue: { state: known } },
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
    known,
    router,
    settle: () => fixture.whenStable(),
    textOf: (selector: string) =>
      page.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim(),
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
