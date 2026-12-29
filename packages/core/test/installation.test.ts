import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { findRoot, hubPort, hubStateDir } from '@m-control/core';

/** The rest of installation.ts is tested through mctl: apps/mctl/test/installation.int.test.ts. */

describe('findRoot', () => {
  const root = path.join(os.tmpdir(), 'x');

  it('finds the folder above the app that it is asked for', () => {
    const bundle = path.join(root, 'apps', 'hub', 'dist', 'bundle');
    expect(findRoot('hub', bundle)).toBe(root);
    expect(findRoot('mctl', bundle)).toBeNull();
  });
});

describe('the place of a hub', () => {
  it('is another one for a checkout than for an installed version', () => {
    const home = path.dirname(hubStateDir('installed', {}));
    expect(path.basename(home)).toBe('.m-control');
    expect(hubStateDir('installed', {})).toBe(path.join(home, 'state'));
    expect(hubStateDir('checkout', {})).toBe(path.join(home, 'state-dev'));
    expect(hubPort('installed', {})).toBe(29640);
    expect(hubPort('checkout', {})).toBe(29641);
  });

  it('can be replaced: the folder and the port each on its own', () => {
    const folder = { M_CONTROL_STATE_DIR: 'here' };
    const port = { M_CONTROL_HUB_PORT: '0' };
    for (const kind of ['installed', 'checkout'] as const) {
      // Absolute: the hub has another working directory than who starts it.
      expect(hubStateDir(kind, folder)).toBe(path.resolve('here'));
      expect(hubPort(kind, folder)).toBe(hubPort(kind, {}));
      expect(hubPort(kind, port)).toBe(0);
      expect(hubStateDir(kind, port)).toBe(hubStateDir(kind, {}));
    }
  });

  it('counts an empty variable as not set', () => {
    const empty = { M_CONTROL_STATE_DIR: '', M_CONTROL_HUB_PORT: '' };
    expect(hubStateDir('checkout', empty)).toBe(hubStateDir('checkout', {}));
    expect(hubPort('checkout', empty)).toBe(29641);
  });

  it.each(['x', '-1', '1.5', '65536', ' 80', '0x50', '1e3'])(
    'refuses the port %j, and says what to do',
    (value) => {
      expect(() => hubPort('checkout', { M_CONTROL_HUB_PORT: value })).toThrow(
        /M_CONTROL_HUB_PORT .* 0 to 65535.*unset it/
      );
    }
  );
});
