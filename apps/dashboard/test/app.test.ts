import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, VERSION, VISIT } from '../src/app';
import type { SignInState } from '../src/hub/visit';
import { versionOf } from '../src/version';

/** What a person reads. */

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T12:00:00Z') });
});
afterEach(() => vi.useRealTimers());

async function show(state: SignInState | 'nothing yet') {
  TestBed.configureTestingModule({
    providers: [
      { provide: VERSION, useValue: 'v1.2.3-dev' },
      {
        provide: VISIT,
        useValue: () =>
          state === 'nothing yet'
            ? new Promise(() => undefined)
            : Promise.resolve(state),
      },
    ],
  });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  return {
    page,
    says: page
      .querySelector('[role=status]')
      ?.textContent.replace(/\s+/g, ' ')
      .trim(),
  };
}

describe('the page', () => {
  it.each<[SignInState, string]>([
    [
      { is: 'signed-in', since: '2026-12-30T10:00:00Z' },
      'Signed in since 30 December.',
    ],
    [
      { is: 'signed-in', since: '2025-03-01T10:00:00Z' },
      'Signed in since 1 March 2025.',
    ],
    [{ is: 'signed-in', since: 'x' }, 'Signed in.'],
    [
      { is: 'not-signed-in', wasBefore: false },
      'Not signed in. Run mctl hub open in a terminal.',
    ],
    [
      { is: 'not-signed-in', wasBefore: true },
      'Not signed in. This browser was signed in before, but the hub does not know it now. Run mctl hub open in a terminal.',
    ],
    [
      { is: 'code-refused' },
      'That code is used up or older than a minute. Run mctl hub open again.',
    ],
    [
      { is: 'sign-in-failed' },
      'The hub could not sign this browser in. mctl hub status says why.',
    ],
    [{ is: 'no-answer' }, 'The hub does not answer. Start it: mctl hub start'],
  ])('says for %j: %s', async (state, text) => {
    expect((await show(state)).says).toBe(text);
  });

  it('has its logo and the version before it knows more, and claims nothing', async () => {
    const { page, says } = await show('nothing yet');
    expect(says).toBe('');
    expect(page.querySelector('img')?.alt).toBe('m-control');
    expect(page.textContent).toContain('v1.2.3-dev');
  });
});

describe('the version', () => {
  const pageWith = (head: string) =>
    new DOMParser().parseFromString(`<head>${head}</head>`, 'text/html');

  it('is the one that the hub has written into the page', () => {
    const page = pageWith(
      '<meta name="m-control-version" content="0.4.0-dev">'
    );
    expect(versionOf(page)).toBe('v0.4.0-dev');
  });

  it('is "dev server" when nobody has', () => {
    expect(
      versionOf(
        pageWith(
          '<meta name="m-control-version" content="%M_CONTROL_VERSION%">'
        )
      )
    ).toBe('dev server');
    expect(versionOf(pageWith(''))).toBe('dev server');
  });
});
