import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CredentialStore } from '../src/hub/credential';

/** What the page keeps in the browser. */

const KEPT = {
  credential: 'mctl_x',
  device: '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a',
  since: '2026-12-30T10:00:00.000Z',
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('CredentialStore', () => {
  it('keeps one, under one key', () => {
    const store = new CredentialStore(window);
    expect(store.read()).toBeNull();
    expect(store.keep(KEPT)).toBe(true);
    expect(new CredentialStore(window).read()).toEqual(KEPT);
    expect(Object.keys(localStorage)).toEqual(['m-control.credential']);
  });

  it.each(['', 'x', 'null', '[]', '{"credential":5}', '{"credential":""}'])(
    'finds none in %j, and leaves it there',
    (text) => {
      localStorage.setItem('m-control.credential', text);
      expect(new CredentialStore(window).read()).toBeNull();
      expect(localStorage.getItem('m-control.credential')).toBe(text);
    }
  );

  it('has none where the storage is turned off, and says that it keeps none', () => {
    const closed = {
      get localStorage(): Storage {
        throw new DOMException('denied', 'SecurityError');
      },
    };
    const store = new CredentialStore(closed);
    expect(store.canKeep()).toBe(false);
    expect(store.read()).toBeNull();
    expect(store.keep(KEPT)).toBe(false);
  });

  it('notices a storage that takes nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(new CredentialStore(window).canKeep()).toBe(false);
  });

  it('leaves nothing behind when it is asked whether it can keep one', () => {
    expect(new CredentialStore(window).canKeep()).toBe(true);
    expect(localStorage.length).toBe(0);
  });
});
