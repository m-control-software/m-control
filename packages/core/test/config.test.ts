import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { inspect } from 'util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  initConfig,
  globalConfigPath,
  loadConfig,
  loadUserConfig,
  projectConfigPath,
  extractToolConfig,
  declaredConfigKeys,
  resolveToolsRoots,
  resolveTimeoutMs,
  missingRequiredConfig,
  DEFAULT_TIMEOUT_MS,
} from '../src/config';
import { ConfigError } from '../src/errors';
import { MControlConfig, ToolManifest } from '../src/types';

const config: MControlConfig = {
  configVersion: 1,
  tools: {
    azdo: { token: 'pat-xxx', organization: 'myorg' },
    nested: { deep: { value: 42 } },
  },
  paths: { toolsRoots: ['/configured/tools'] },
};

describe('extractToolConfig', () => {
  it('resolves dot-paths against the tools section', () => {
    expect(
      extractToolConfig(config, ['azdo.token', 'azdo.organization'])
    ).toEqual({
      'azdo.token': 'pat-xxx',
      'azdo.organization': 'myorg',
    });
  });

  it('resolves nested paths and returns undefined for missing keys', () => {
    expect(
      extractToolConfig(config, ['nested.deep.value', 'missing.key'])
    ).toEqual({
      'nested.deep.value': 42,
      'missing.key': undefined,
    });
  });
});

describe('declaredConfigKeys', () => {
  const base: ToolManifest = {
    manifestVersion: 1,
    id: 'demo',
    version: '0.1.0',
    name: 'Demo',
    description: 'demo',
    runtime: 'node',
    entry: 'index.js',
  };

  it('includes optional keys, so a tool actually receives them', () => {
    // The regression this guards: stream-deck read profilesRoot, deviceModel
    // and backupDir but declared none of them, so under mctl they were always
    // undefined and the tool silently used its defaults.
    const manifest: ToolManifest = {
      ...base,
      requiredConfig: ['demo.profileName'],
      optionalConfig: ['demo.profilesRoot', 'demo.backupDir'],
    };

    expect(declaredConfigKeys(manifest).sort()).toEqual([
      'demo.backupDir',
      'demo.profileName',
      'demo.profilesRoot',
    ]);
  });

  it('handles either list being absent', () => {
    expect(declaredConfigKeys(base)).toEqual([]);
    expect(declaredConfigKeys({ ...base, requiredConfig: ['a.b'] })).toEqual([
      'a.b',
    ]);
    expect(declaredConfigKeys({ ...base, optionalConfig: ['c.d'] })).toEqual([
      'c.d',
    ]);
  });

  it('does not pass a key twice when both lists name it', () => {
    const manifest: ToolManifest = {
      ...base,
      requiredConfig: ['a.b'],
      optionalConfig: ['a.b'],
    };
    expect(declaredConfigKeys(manifest)).toEqual(['a.b']);
  });
});

describe('missingRequiredConfig', () => {
  const base: ToolManifest = {
    manifestVersion: 1,
    id: 'azdo',
    version: '0.1.0',
    name: 'AZDO',
    description: 'azdo',
    runtime: 'node',
    entry: 'index.js',
  };

  it('is empty when the tool declares nothing', () => {
    expect(missingRequiredConfig(base, config)).toEqual([]);
  });

  it('is empty when every declared key is supplied', () => {
    const m = { ...base, requiredConfig: ['azdo.token', 'azdo.organization'] };
    expect(missingRequiredConfig(m, config)).toEqual([]);
  });

  it('names the keys this machine does not supply', () => {
    // Nothing enforces requiredConfig at run time, so the tool would just see
    // undefined and fall back to an assumption. doctor has to say it instead.
    const m = { ...base, requiredConfig: ['azdo.token', 'azdo.project'] };
    expect(missingRequiredConfig(m, config)).toEqual(['azdo.project']);
  });

  it('treats an empty string as missing, not as a deliberate value', () => {
    const cfg: MControlConfig = {
      configVersion: 1,
      tools: { azdo: { token: '' } },
    };
    expect(
      missingRequiredConfig({ ...base, requiredConfig: ['azdo.token'] }, cfg)
    ).toEqual(['azdo.token']);
  });

  it('ignores optional keys', () => {
    const m = {
      ...base,
      requiredConfig: ['azdo.token'],
      optionalConfig: ['azdo.nowhere'],
    };
    expect(missingRequiredConfig(m, config)).toEqual([]);
  });
});

describe('resolveTimeoutMs', () => {
  const manifest: ToolManifest = {
    manifestVersion: 1,
    id: 'slow-tool',
    version: '0.1.0',
    name: 'Slow',
    description: 'slow',
    runtime: 'powershell',
    entry: 'main.ps1',
  };
  const bare: MControlConfig = { configVersion: 1, tools: {} };

  it('falls back to the built-in when nothing declares a budget', () => {
    expect(resolveTimeoutMs(manifest, bare)).toBe(DEFAULT_TIMEOUT_MS);
  });

  it('uses the manifest budget over the built-in', () => {
    // The regression this guards: stream-deck's full 93-key render plus install
    // took 20.6s locally and exceeded the hardcoded 30s under mctl.
    expect(resolveTimeoutMs({ ...manifest, timeoutMs: 120_000 }, bare)).toBe(
      120_000
    );
  });

  it('lets a per-tool config entry override the manifest', () => {
    const cfg: MControlConfig = {
      configVersion: 1,
      tools: {},
      timeouts: { default: 45_000, tools: { 'slow-tool': 200_000 } },
    };
    expect(resolveTimeoutMs({ ...manifest, timeoutMs: 120_000 }, cfg)).toBe(
      200_000
    );
  });

  it('prefers a manifest budget over the configured default', () => {
    // The tool knows its own cost; the default only covers tools that are silent.
    const cfg: MControlConfig = {
      configVersion: 1,
      tools: {},
      timeouts: { default: 5_000 },
    };
    expect(resolveTimeoutMs({ ...manifest, timeoutMs: 120_000 }, cfg)).toBe(
      120_000
    );
    expect(resolveTimeoutMs(manifest, cfg)).toBe(5_000);
  });

  it('ignores values that would make every run fail instantly', () => {
    const cfg: MControlConfig = {
      configVersion: 1,
      tools: {},
      timeouts: { tools: { 'slow-tool': 0 } },
    };
    expect(resolveTimeoutMs(manifest, cfg)).toBe(DEFAULT_TIMEOUT_MS);
    expect(resolveTimeoutMs({ ...manifest, timeoutMs: -1 }, bare)).toBe(
      DEFAULT_TIMEOUT_MS
    );
    expect(resolveTimeoutMs({ ...manifest, timeoutMs: NaN }, bare)).toBe(
      DEFAULT_TIMEOUT_MS
    );
  });

  it('only applies a per-tool entry to that tool', () => {
    const cfg: MControlConfig = {
      configVersion: 1,
      tools: {},
      timeouts: { tools: { 'other-tool': 200_000 } },
    };
    expect(resolveTimeoutMs(manifest, cfg)).toBe(DEFAULT_TIMEOUT_MS);
  });
});

describe('resolveToolsRoots', () => {
  afterEach(() => {
    delete process.env['M_CONTROL_TOOLS_ROOT'];
  });

  it('uses only the env var when it is set', () => {
    process.env['M_CONTROL_TOOLS_ROOT'] = ['/env/a', '/env/b'].join(
      path.delimiter
    );
    expect(resolveToolsRoots(config, ['/own'])).toEqual([
      path.resolve('/env/a'),
      path.resolve('/env/b'),
    ]);
  });

  it('puts the own roots before those of the config', () => {
    expect(resolveToolsRoots(config, ['/own'])).toEqual([
      path.resolve('/own'),
      path.resolve('/configured/tools'),
    ]);
  });

  it('counts an own root that the config lists too once, and first', () => {
    const both: MControlConfig = {
      configVersion: 1,
      tools: {},
      paths: { toolsRoots: ['/other', '/own/'] },
    };
    expect(resolveToolsRoots(both, ['/own'])).toEqual([
      path.resolve('/own'),
      path.resolve('/other'),
    ]);
  });

  it('works with only one of the two', () => {
    const bare: MControlConfig = { configVersion: 1, tools: {} };
    expect(resolveToolsRoots(bare, ['/own'])).toEqual([path.resolve('/own')]);
    expect(resolveToolsRoots(undefined, ['/own'])).toEqual([
      path.resolve('/own'),
    ]);
    expect(resolveToolsRoots(config)).toEqual([
      path.resolve('/configured/tools'),
    ]);
  });

  it('dedupes repeated roots', () => {
    expect(resolveToolsRoots(undefined, ['/a', '/a', '/b'])).toEqual([
      path.resolve('/a'),
      path.resolve('/b'),
    ]);
  });
});

describe('initConfig', () => {
  const saved = {
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
  };
  let home: string;

  afterEach(() => {
    process.env.HOME = saved.HOME;
    process.env.USERPROFILE = saved.USERPROFILE;
    fs.rmSync(home, { recursive: true, force: true });
  });

  function useTempHome(): void {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-home-'));
    // os.homedir() reads HOME on POSIX; core prefers USERPROFILE on Windows.
    process.env.HOME = home;
    process.env.USERPROFILE = home;
  }

  it('writes a config without tool sections or tools roots', () => {
    useTempHome();
    initConfig();

    const written = JSON.parse(fs.readFileSync(globalConfigPath(), 'utf-8'));
    expect(written).toEqual({
      configVersion: 1,
      tools: {},
      paths: { toolsRoots: [] },
    });
  });

  it('never overwrites an existing config', () => {
    useTempHome();
    fs.mkdirSync(path.dirname(globalConfigPath()), { recursive: true });
    fs.writeFileSync(
      globalConfigPath(),
      '{"configVersion":1,"tools":{"x":{}}}'
    );

    initConfig();

    expect(fs.readFileSync(globalConfigPath(), 'utf-8')).toBe(
      '{"configVersion":1,"tools":{"x":{}}}'
    );
  });
});

describe('loadConfig', () => {
  const BOM = '\uFEFF';
  const FAKE_TOKEN = 'fake-token-1234567890';

  let sandbox: string;
  let cwd: string;

  beforeEach(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-load-'));
    cwd = path.join(sandbox, 'project');
    const home = path.join(sandbox, 'home');
    vi.stubEnv('HOME', home);
    vi.stubEnv('USERPROFILE', home);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  function write(file: string, content: unknown): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      typeof content === 'string' ? content : JSON.stringify(content)
    );
  }

  /** Loads a user config and, when given, a project config on top of it. */
  function load(user: unknown, project?: unknown): MControlConfig {
    write(globalConfigPath(), user);
    if (project !== undefined) write(projectConfigPath(cwd), project);
    return loadConfig(cwd);
  }

  function loadError(user: unknown, project?: unknown): ConfigError {
    try {
      load(user, project);
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      return err as ConfigError;
    }
    throw new Error('loadConfig accepted the config');
  }

  /** Everything a caller could print about an error, its cause included. */
  function everythingIn(err: ConfigError): string {
    return inspect(err, { depth: null, showHidden: true });
  }

  const valid = { configVersion: 1, tools: {} };

  const contents: Array<[string, string]> = [
    ['only the token', FAKE_TOKEN],
    ['the token without quotes', `{ "token": ${FAKE_TOKEN} }`],
    ['a missing comma', `{ "token": "${FAKE_TOKEN}" "x": 1 }`],
    ['a file cut off in the token', `{ "token": "${FAKE_TOKEN}`],
    ['only the token, as a JSON string', `"${FAKE_TOKEN}"`],
    ['the token as configVersion', `{ "configVersion": "${FAKE_TOKEN}" }`],
    [
      'the token in a list as configVersion',
      `{ "configVersion": ["${FAKE_TOKEN}"] }`,
    ],
  ];

  describe('a config it cannot use', () => {
    it.each(contents)('is named and never quoted: %s', (_what, content) => {
      const inUser = loadError(content);
      expect(inUser.message).toContain(globalConfigPath());

      const inProject = loadError(valid, content);
      expect(inProject.message).toContain(projectConfigPath(cwd));

      for (const err of [inUser, inProject]) {
        // Node shortens what it quotes, so look for the start of the token too.
        expect(everythingIn(err)).not.toMatch(/fake|token-1|567890/);
        expect(err.cause).toBeUndefined();
      }
    });

    it('says what to do about broken JSON, and where it breaks', () => {
      const err = loadError('{\n  "configVersion": 1\n  "tools": {}\n}');
      expect(err.message).toContain('line 3 column 3');
      expect(err.message).toMatch(/Fix it/);
    });

    it.each([
      [2, '2'],
      ['1', 'a string'],
      [null, 'null'],
      [[1], 'an array'],
      [{}, 'an object'],
      [true, 'a boolean'],
      [undefined, 'not set'],
    ])('says what configVersion %j is', (configVersion, shown) => {
      expect(loadError({ configVersion, tools: {} }).message).toContain(
        `unsupported configVersion: ${shown}. Expected the number 1.`
      );
    });

    // A string is iterable: "/ab" was once read as the roots "/", "a" and "b".
    it.each<[string, unknown, string]>([
      [
        'paths: a string',
        FAKE_TOKEN,
        'paths must be an object, but it is a string',
      ],
      [
        'paths: a list',
        [FAKE_TOKEN],
        'paths must be an object, but it is an array',
      ],
      ...(
        [
          ['a string', FAKE_TOKEN, 'it is a string'],
          ['a number', 1234567890, 'it is a number'],
          ['an object', { [FAKE_TOKEN]: FAKE_TOKEN }, 'it is an object'],
          [
            'a number in the list',
            [FAKE_TOKEN, 1234567890],
            'entry 2 is a number',
          ],
          ['a list in the list', [[FAKE_TOKEN]], 'entry 1 is an array'],
          ['null in the list', [FAKE_TOKEN, null], 'entry 2 is null'],
        ] as Array<[string, unknown, string]>
      ).map(([what, toolsRoots, found]): [string, unknown, string] => [
        `toolsRoots: ${what}`,
        { toolsRoots },
        `paths.toolsRoots must be an array of strings, but ${found}`,
      ]),
    ])(
      'names the key and the type, not the value: %s',
      (_what, paths, says) => {
        const inUser = loadError({ ...valid, paths });
        expect(inUser.message).toContain(globalConfigPath());

        const inProject = loadError(valid, { ...valid, paths });
        expect(inProject.message).toContain(projectConfigPath(cwd));

        for (const err of [inUser, inProject]) {
          expect(err.message).toContain(says);
          expect(everythingIn(err)).not.toMatch(/fake|567890/);
        }
      }
    );
  });

  // Merging spreads the section, and a string or an array then looks like an
  // object with the keys 0, 1, 2 … So each layer must be checked before that.
  describe('runtimes of the wrong type', () => {
    it.each<[string, unknown]>([
      ['a string', FAKE_TOKEN],
      ['a string', ''],
      ['an array', [FAKE_TOKEN]],
      ['a number', 1234567890],
      ['a number', 0],
      ['a boolean', false],
    ])('is refused in either layer and in both: %s', (type, runtimes) => {
      const wrong = { ...valid, runtimes };
      const right = { ...valid, runtimes: { python: 'py' } };
      const says = `runtimes must be an object, but it is ${type}. Fix it in a text editor.`;

      for (const [err, file] of [
        [loadError(wrong), globalConfigPath()],
        [loadError(wrong, valid), globalConfigPath()],
        [loadError(wrong, right), globalConfigPath()],
        [loadError(valid, wrong), projectConfigPath(cwd)],
        [loadError(right, wrong), projectConfigPath(cwd)],
        [loadError(wrong, wrong), globalConfigPath()],
      ] as Array<[ConfigError, string]>) {
        expect(err.message).toContain(says);
        expect(err.message).toContain(file);
        expect(everythingIn(err)).not.toMatch(/fake|567890/);
      }
    });

    it('is not null, which counts as not set', () => {
      const unset = { ...valid, runtimes: null };
      const set = { ...valid, runtimes: { python: 'py' } };
      expect(load(unset).runtimes ?? undefined).toBeUndefined();
      expect(load(unset, unset).runtimes ?? undefined).toBeUndefined();
      expect(load(set, unset).runtimes).toEqual({ python: 'py' });
      expect(load(unset, set).runtimes).toEqual({ python: 'py' });
    });
  });

  it('accepts a byte order mark in both layers', () => {
    const loaded = load(
      BOM + JSON.stringify({ ...valid, tools: { a: { x: 1 } } }),
      BOM + JSON.stringify({ ...valid, tools: { a: { y: 2 } } })
    );
    expect(loaded.tools).toEqual({ a: { x: 1, y: 2 } });
  });

  describe('timeouts', () => {
    const user = { default: 45_000, tools: { slow: 200_000, both: 1_000 } };

    it('keeps the user limits when the project config sets none', () => {
      expect(load({ ...valid, timeouts: user }, valid).timeouts).toEqual(user);
    });

    it('takes the project limits when the user config sets none', () => {
      expect(load(valid, { ...valid, timeouts: user }).timeouts).toEqual(user);
    });

    it('merges per tool, the project winning', () => {
      const project = { tools: { both: 2_000, own: 3_000 } };
      expect(
        load({ ...valid, timeouts: user }, { ...valid, timeouts: project })
          .timeouts
      ).toEqual({
        default: 45_000,
        tools: { slow: 200_000, both: 2_000, own: 3_000 },
      });
    });

    it('takes the project default and keeps the user tools', () => {
      expect(
        load(
          { ...valid, timeouts: user },
          { ...valid, timeouts: { default: 5_000 } }
        ).timeouts
      ).toEqual({ default: 5_000, tools: user.tools });
    });

    it('adds nothing when neither layer sets them', () => {
      expect(load(valid, valid)).not.toHaveProperty('timeouts');
    });

    it.each([
      ['null', null],
      ['0', 0],
      ['false', false],
      ['an empty string', ''],
      ['a number', 60_000],
      ['a string', '60000'],
      ['a list', [60_000]],
      ['null for the values in it', { default: null, tools: null }],
    ])('treats %s as not set, in either layer', (_what, empty) => {
      const set = { ...valid, timeouts: user };
      const unset = { ...valid, timeouts: empty };
      expect(load(set, unset).timeouts).toEqual(user);
      expect(load(unset, set).timeouts).toEqual(user);
      expect(() => load(unset, unset)).not.toThrow();
    });

    // As JSON text: 1e999 is how a file gets to a number that is not finite.
    it.each(['null', '0', '-1', '1e999', '"60000"', 'true', '[60000]', '{}'])(
      'keeps the user limits when the project sets %s, which no run can use',
      (value) => {
        const loaded = load(
          { ...valid, timeouts: user },
          `{ "configVersion": 1, "tools": {}, "timeouts":
             { "default": ${value}, "tools": { "slow": ${value}, "own": 3000 } } }`
        );
        expect(loaded.timeouts).toEqual({
          default: 45_000,
          tools: { slow: 200_000, both: 1_000, own: 3_000 },
        });
      }
    );
  });

  it.each([
    ['null for paths', null],
    ['null for toolsRoots', { toolsRoots: null }],
    ['an empty list', { toolsRoots: [] }],
  ])('accepts %s in either layer, as no roots', (_what, paths) => {
    vi.stubEnv('M_CONTROL_TOOLS_ROOT', '');
    const fallback = path.resolve('/fallback');
    for (const loaded of [
      load({ ...valid, paths }),
      load(valid, { ...valid, paths }),
    ]) {
      expect(resolveToolsRoots(loaded, [fallback])).toEqual([fallback]);
    }
  });

  describe('the user config alone', () => {
    const agents = { some: { profiles: [{ dir: FAKE_TOKEN }] } };

    it('has every section as it is, also one that nobody knows or that is wrong', () => {
      const all = {
        configVersion: 1,
        agents,
        paths: FAKE_TOKEN,
        runtimes: [FAKE_TOKEN],
        tools: null,
      };
      write(globalConfigPath(), `${BOM}${JSON.stringify(all)}`);
      expect(loadUserConfig()).toEqual(all);
    });

    it('is not changed by a project config, nor by the home folder as the working folder', () => {
      const user = { ...valid, agents };
      write(globalConfigPath(), user);
      write(projectConfigPath(cwd), { ...valid, agents: {}, more: 1 });
      const home = path.dirname(path.dirname(globalConfigPath()));
      for (const folder of [cwd, home]) {
        vi.spyOn(process, 'cwd').mockReturnValue(folder);
        expect(loadUserConfig()).toEqual(user);
      }
      vi.restoreAllMocks();
    });

    it('is that of the home folder that is named', () => {
      write(globalConfigPath(), valid);
      const other = path.join(sandbox, 'other');
      expect(loadUserConfig(other)).toBeNull();
      write(path.join(other, '.m-control', 'config.json'), {
        ...valid,
        agents,
      });
      expect(loadUserConfig(other)).toEqual({ ...valid, agents });
    });

    it('is null only when there is no file', () => {
      expect(loadUserConfig()).toBeNull();
      // Something is there, and it cannot be read as a file.
      fs.mkdirSync(globalConfigPath(), { recursive: true });
      expect(() => loadUserConfig()).toThrow(ConfigError);
    });

    it.each([
      ...contents,
      ['a list', `["${FAKE_TOKEN}"]`],
      ['another configVersion', `{"configVersion":2,"x":"${FAKE_TOKEN}"}`],
    ])('cannot be used and is never quoted: %s', (_what, content) => {
      write(globalConfigPath(), content);
      let thrown: unknown;
      try {
        loadUserConfig();
      } catch (err) {
        thrown = err;
      }
      expect(thrown).toBeInstanceOf(ConfigError);
      expect(everythingIn(thrown as ConfigError)).not.toMatch(
        /fake|token-1|567890/
      );
    });
  });

  it('keeps how paths and runtimes are merged', () => {
    const loaded = load(
      {
        ...valid,
        paths: { toolsRoots: ['/user'] },
        runtimes: { python: 'py', node: 'node20' },
      },
      {
        ...valid,
        paths: { toolsRoots: ['/project'] },
        runtimes: { python: 'python3.12' },
      }
    );
    expect(loaded.paths).toEqual({ toolsRoots: ['/project'] });
    expect(loaded.runtimes).toEqual({ python: 'python3.12', node: 'node20' });
  });
});
