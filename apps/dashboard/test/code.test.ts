import { beforeEach, describe, expect, it } from 'vitest';
import { takeCode } from '../src/hub/code';

/** The code after `#`, which `mctl hub open` puts there. */

const at = (address: string) => history.replaceState(null, '', address);

beforeEach(() => at('/'));

describe('takeCode', () => {
  it('gives the code, and leaves an address without it', () => {
    const before = history.length;
    at('/#code=a_B-9');
    expect(takeCode(window)).toBe('a_B-9');
    expect(location.hash).toBe('');
    expect(location.href).not.toContain('#');
    // No step back leads to it.
    expect(history.length).toBe(before);
    expect(takeCode(window)).toBeNull();
  });

  it.each(['/', '/#', '/?code=x', '/#/settings', '/#encode=x'])(
    'finds none in %s, and leaves it as it is',
    (address) => {
      at(address);
      const { href } = location;
      expect(takeCode(window)).toBeNull();
      expect(location.href).toBe(href);
    }
  );

  it.each(['#code=', '#code=%zz', '#code=a&b'])(
    'takes away what looks like one: %s',
    (hash) => {
      at(`/${hash}`);
      takeCode(window);
      expect(location.hash).toBe('');
    }
  );
});
