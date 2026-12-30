import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  findRoot,
  hubDemoMark,
  hubPort,
  hubPortVariable,
  hubStateDir,
  whyNotThisFolder,
  withDemoCommands,
} from '@m-control/core';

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

describe('the place of a demo hub', () => {
  it('is inside of the state folder that the same copy has, wherever that is', () => {
    for (const kind of ['installed', 'checkout'] as const)
      for (const env of [{}, { M_CONTROL_STATE_DIR: 'here' }])
        expect(hubStateDir(kind, env, true)).toBe(
          path.join(hubStateDir(kind, env), 'demo')
        );
  });

  it('has a port of its own, and never the one of the real hub', () => {
    const real = { M_CONTROL_HUB_PORT: '1234' };
    expect(hubPort('installed', real, true)).toBe(29642);
    expect(hubPort('checkout', real, true)).toBe(29643);
    const demo = { M_CONTROL_DEMO_PORT: '1234' };
    expect(hubPort('checkout', demo, true)).toBe(1234);
    expect(hubPort('checkout', demo)).toBe(29641);
  });

  it('names its own variable when the port is wrong', () => {
    expect(hubPortVariable(true)).toBe('M_CONTROL_DEMO_PORT');
    expect(hubPortVariable(false)).toBe('M_CONTROL_HUB_PORT');
    expect(() =>
      hubPort('installed', { M_CONTROL_DEMO_PORT: 'x' }, true)
    ).toThrow(/^M_CONTROL_DEMO_PORT .* use port 29642\.$/);
  });
});

describe('whyNotThisFolder', () => {
  let state: string;
  beforeEach(() => {
    state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub place-'));
  });
  afterEach(() => {
    fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
  });
  const has = (name: string) => fs.writeFileSync(path.join(state, name), '');

  it('lets both into a folder without a state, or without a folder', () => {
    has('hub.json');
    for (const folder of [state, path.join(state, 'none')])
      for (const isDemo of [true, false])
        expect(whyNotThisFolder(folder, isDemo)).toBeUndefined();
  });

  it.each(['devices.json', 'hub.db'])(
    'lets only a real hub into one with %s',
    (name) => {
      has(name);
      expect(whyNotThisFolder(state, false)).toBeUndefined();
      const why = whyNotThisFolder(state, true);
      expect(why).toContain('no demo');
      expect(why).toContain(name);
      expect(why).toContain('M_CONTROL_STATE_DIR');
    }
  );

  it('lets only a demo into one with its mark, whatever else is there', () => {
    fs.writeFileSync(hubDemoMark(state), '');
    has('devices.json');
    has('hub.db');
    expect(whyNotThisFolder(state, true)).toBeUndefined();
    expect(whyNotThisFolder(state, false)).toContain('belongs to a demo hub');
  });
});

describe('withDemoCommands', () => {
  it('leads every command to the demo, and none of them twice', () => {
    expect(
      withDemoCommands(
        "'mctl hub stop' ends it. Then: mctl hub start\nor mctl hub open --at=x, mctl hub status --demo"
      )
    ).toBe(
      "'mctl hub stop --demo' ends it. Then: mctl hub start --demo\nor mctl hub open --demo --at=x, mctl hub status --demo"
    );
    const devices =
      'mctl hub devices, or mctl hub devices --demo\nmctl hub devices remove <id>, or mctl hub devices remove --demo <id>';
    expect(withDemoCommands(devices)).toBe(
      'mctl hub devices --demo, or mctl hub devices --demo\nmctl hub devices remove --demo <id>, or mctl hub devices remove --demo <id>'
    );
    expect(withDemoCommands('mctl rollback, the mctl hub')).toBe(
      'mctl rollback, the mctl hub'
    );
  });
});
