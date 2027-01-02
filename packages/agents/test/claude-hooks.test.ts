import { describe, expect, it } from 'vitest';
import { CLAUDE_EVENTS, claudeSays } from '../src/claude-events';
import {
  type HooksChange,
  type NotUnderstood,
  changeHooks,
  HOOK_PROGRAM,
} from '../src/claude-hooks';

/** The text of a settings file in, and the new one out. With real files: apps/mctl/test/hub-hooks-settings.test.ts. */

const LAUNCHER = '/home/you/.m-control/app/launch.js';
const ARGS = [LAUNCHER, '--hook', 'apps/hook/report.js', 'claude'];
const OURS = { type: 'command', command: 'node', args: ARGS, timeout: 5 };
const GROUP = { hooks: [OURS] };
const ALL = Object.fromEntries(CLAUDE_EVENTS.map((event) => [event, [GROUP]]));

const isRefused = (
  change: HooksChange | NotUnderstood
): change is NotUnderstood => typeof change === 'string';
function change(
  action: 'install' | 'remove',
  text: string | null,
  args = ARGS
): HooksChange {
  const result = changeHooks(text, args, action);
  if (isRefused(result)) throw new Error(`refused: ${result}`);
  return result;
}
const install = (text: string | null) => change('install', text);
const remove = (text: string | null) => change('remove', text);
const textOf = (settings: unknown) => JSON.stringify(settings, null, 2) + '\n';
const parsed = ({ text }: HooksChange) => JSON.parse(text ?? 'null');

/** What another tool has there. */
const OTHER = {
  type: 'command',
  command: 'say "done" && node /x/other.js --hook apps/hook/report.js',
  timeout: 60,
};
const old = (path: string) => ({
  type: 'command',
  command: `node "${path}"`,
});
const SCRIPT = 'tools/agents/agent-status/hooks/claude-session-hook.js';
const LAUNCHED = {
  type: 'command',
  command: `node "${LAUNCHER}" --hook ${SCRIPT}`,
};
const OLD_EVENTS = [
  'SessionStart',
  'UserPromptSubmit',
  'Stop',
  'Notification',
  'SessionEnd',
];

describe('install', () => {
  it('writes the hooks into a file that is not there', () => {
    expect(install(null)).toEqual({
      text: textOf({ hooks: ALL }),
      found: 0,
      added: CLAUDE_EVENTS.length,
      taken: 0,
      old: 0,
      isOff: false,
    });
  });

  it('writes one for each event that says something, and for no other', () => {
    const { hooks } = parsed(install('{}'));
    expect(Object.keys(hooks)).toEqual(['PermissionRequest', 'Notification']);
    const kinds = [null, 'permission_prompt'];
    for (const event of [...Object.keys(hooks), ...OLD_EVENTS, 'PreToolUse'])
      expect([event, kinds.some((kind) => claudeSays(event, kind))]).toEqual([
        event,
        Object.hasOwn(hooks, event),
      ]);
  });

  it('keeps every key of before, in its place, also one that nobody knows', () => {
    const settings = {
      model: 'x',
      hooks: { Stop: [{ hooks: [OTHER] }] },
      fromTheFuture: { a: [1, null, { b: 'ł\u0007"' }], hooks: [] },
      env: { TOKEN: 'secret' },
    };
    const result = install(textOf(settings));
    expect(result.text).toBe(
      textOf({ ...settings, hooks: { ...settings.hooks, ...ALL } })
    );
  });

  it('puts its own behind the hooks of others in the same event', () => {
    const group = { matcher: 'idle_prompt', hooks: [OTHER], more: 1 };
    const result = install(textOf({ hooks: { Notification: [group] } }));
    expect(parsed(result).hooks.Notification).toEqual([group, GROUP]);
  });

  it('changes nothing the second time', () => {
    const first = install(textOf({ model: 'x' })).text;
    expect(install(first)).toEqual({
      text: null,
      found: CLAUDE_EVENTS.length,
      added: 0,
      taken: 0,
      old: 0,
      isOff: false,
    });
  });

  it('takes its own hook for right when the agent wrote its keys in another order, or next to another one', () => {
    const { type, ...more } = OURS;
    const hooks = {
      PermissionRequest: [{ hooks: [OTHER, { ...more, type }] }],
      Notification: [GROUP],
    };
    expect(install(textOf({ hooks })).text).toBeNull();
  });

  it.each([
    ['another time limit', { hooks: [{ ...OURS, timeout: 60 }] }],
    ['a field of its own', { hooks: [{ ...OURS, async: true }] }],
    [
      'the folder of before',
      { hooks: [{ ...OURS, args: ['C:\\old\\launch.js', ...ARGS.slice(1)] }] },
    ],
    [
      'no folder',
      { hooks: [{ ...OURS, args: ['launch.js', ...ARGS.slice(1)] }] },
    ],
    ['a group that lets only some through', { ...GROUP, matcher: 'x' }],
  ])('replaces a hook of its own with %s, and says so', (_, group) => {
    const hooks = { ...ALL, Notification: [{ hooks: [OTHER] }, group] };
    const result = install(textOf({ hooks }));
    expect(result).toMatchObject({ found: 2, added: 0, taken: 1, old: 0 });
    expect(parsed(result).hooks).toEqual({
      ...ALL,
      Notification: [{ hooks: [OTHER] }, GROUP],
    });
  });

  it('keeps one where there are two, and takes those out of an event that it does not use any more', () => {
    const hooks = {
      PermissionDenied: [GROUP],
      PermissionRequest: [GROUP, GROUP],
      Notification: [GROUP],
    };
    const result = install(textOf({ hooks }));
    expect(result).toMatchObject({ found: 4, added: 0, taken: 2 });
    expect(parsed(result).hooks).toEqual(ALL);
  });

  it('counts an event that had none as added when another one was edited', () => {
    const edited = { hooks: [{ ...OURS, timeout: 1 }] };
    const result = install(textOf({ hooks: { Notification: [edited] } }));
    expect(result).toMatchObject({ found: 1, added: 1, taken: 1 });
  });

  it.each([
    ['through the launcher', LAUNCHED],
    ['in a checkout', old(`/work/m-control/${SCRIPT}`)],
    ['in a checkout on Windows', old(`C:\\m\\${SCRIPT.replace(/\//g, '\\')}`)],
    ['in a folder with a sign of a shell', old(`/work/R&D/${SCRIPT}`)],
    ['after an edit', { command: `node.exe ${SCRIPT}`, timeout: 9 }],
  ])('takes out the five hooks of agent-status %s', (_, handler) => {
    const hooks = Object.fromEntries(
      OLD_EVENTS.map((event) => [event, [{ hooks: [handler] }]])
    );
    const result = install(textOf({ hooks }));
    expect(result).toMatchObject({ found: 0, old: 5, taken: 0, added: 2 });
    expect(parsed(result).hooks).toEqual(ALL);
  });
});

describe('remove', () => {
  it.each([null, '{}', textOf({ hooks: { Stop: [{ hooks: [OTHER] }] } })])(
    'changes nothing where nothing of m-control is: %j',
    (text) =>
      expect(remove(text)).toMatchObject({ text: null, taken: 0, old: 0 })
  );

  it('takes its hooks out, and nothing else', () => {
    const before = textOf({
      a: 1,
      hooks: {
        Notification: [{ hooks: [OTHER] }, { matcher: '' }, 'x'],
        Stop: [],
      },
      z: 1,
    });
    const result = remove(install(before).text);
    expect(result).toMatchObject({ text: before, taken: 2, old: 0 });
  });

  it('takes an edited one out, also from a group that it shares', () => {
    const edited = { ...OURS, timeout: 99, args: [...ARGS, 'more'] };
    const hooks = { Stop: [{ matcher: 'x', hooks: [OTHER, edited] }] };
    expect(parsed(remove(textOf({ hooks }))).hooks).toEqual({
      Stop: [{ matcher: 'x', hooks: [OTHER] }],
    });
  });

  it('leaves no empty group, event or "hooks" behind, and no hole in an empty one of somebody else', () => {
    expect(remove(textOf({ hooks: ALL, z: 1 })).text).toBe(textOf({ z: 1 }));
    const hooks = { ...ALL, Stop: [], PreToolUse: [{ hooks: [] }] };
    expect(parsed(remove(textOf({ hooks }))).hooks).toEqual({
      Stop: [],
      PreToolUse: [{ hooks: [] }],
    });
  });

  it('takes out the hooks of agent-status', () => {
    const hooks = { Stop: [{ hooks: [LAUNCHED, OTHER] }] };
    const result = remove(textOf({ hooks }));
    expect(result).toMatchObject({ old: 1, taken: 0 });
    expect(parsed(result).hooks).toEqual({ Stop: [{ hooks: [OTHER] }] });
  });
});

describe('a hook of somebody else', () => {
  it.each([
    [{ ...OURS, args: ['/x/other.js', '--hook', HOOK_PROGRAM] }],
    [{ ...OURS, args: [LAUNCHER, '--hook', 'apps/hook/report.js.old'] }],
    [{ ...OURS, args: [`${LAUNCHER}.old`, '--hook', HOOK_PROGRAM] }],
    [{ ...OURS, args: [LAUNCHER, HOOK_PROGRAM] }],
    [{ ...OURS, args: ['--hook', HOOK_PROGRAM] }],
    [{ ...OURS, args: [1, '--hook', HOOK_PROGRAM] }],
    [{ ...OURS, args: [`/x/my-launch.js`, '--hook', HOOK_PROGRAM] }],
    [{ command: `node "/x/my-claude-session-hook.js"` }],
    [{ command: `node "/x/claude-session-hook.js"` }],
    [
      {
        command: `node "/x/my-${SCRIPT.slice(SCRIPT.indexOf('agent-status'))}"`,
      },
    ],
    [{ command: `node "/x/${SCRIPT}.bak"` }],
    [{ command: `say done && node "/x/${SCRIPT}"` }],
    [{ command: `node "/x/${SCRIPT}"; say done` }],
    [{ command: `(say done | node "/x/${SCRIPT}"` }],
    [{ command: `say done\nnode "/x/${SCRIPT}"` }],
    [{ command: [`node "/x/${SCRIPT}"`] }],
    [{ command: 'node', args: [`/x/${SCRIPT}`] }],
    [{ type: 'http', url: 'http://127.0.0.1/' }],
    [null],
    ['text'],
  ])('is not taken for one of m-control: %j', (handler) => {
    const text = textOf({ hooks: { Stop: [{ hooks: [handler] }] } });
    expect(remove(text).text).toBeNull();
    expect(install(text)).toMatchObject({ found: 0, taken: 0, old: 0 });
  });

  it('can have a form that nobody knows', () => {
    const Stop = [null, 1, [], { hooks: {} }, { matcher: 'x' }, { hooks: [1] }];
    const text = textOf({ hooks: { Stop } });
    expect(remove(text).text).toBeNull();
    expect(parsed(install(text)).hooks.Stop).toEqual(Stop);
  });
});

describe('the form of the file', () => {
  const settings = { a: { b: [1] }, hooks: { Stop: [{ hooks: [OTHER] }] } };

  it.each([
    ['tabs', JSON.stringify(settings, null, '\t') + '\n'],
    ['four spaces', JSON.stringify(settings, null, 4) + '\n'],
    ['no last line', JSON.stringify(settings, null, 2)],
    ['the line ends of Windows', textOf(settings).replaceAll('\n', '\r\n')],
    ['a mark at its start', '\uFEFF' + textOf(settings)],
    ['a mark in a text', textOf({ ...settings, b: 'x\uFEFF' })],
  ])('stays as it is with %s', (_, before) => {
    const { text } = install(before);
    expect(text).not.toBeNull();
    expect(remove(text).text).toBe(before);
    expect(install(text).text).toBeNull();
  });

  it('gets two spaces when there is no line to learn from', () => {
    expect(install('{"a":1}').text).toBe(
      JSON.stringify({ a: 1, hooks: ALL }, null, 2)
    );
  });
});

describe('a file that is refused', () => {
  const refused = (text: string) => [
    changeHooks(text, ARGS, 'install'),
    changeHooks(text, ARGS, 'remove'),
  ];

  it.each([
    ['', 'not-json'],
    ['{ "a": 1, }', 'not-json'],
    ['{ // a comment\n "a": 1 }', 'not-json'],
    ['{"a":', 'not-json'],
    ['\uFEFF\uFEFF{}', 'not-json'],
    ['[]', 'no-object'],
    ['null', 'no-object'],
    ['"x"', 'no-object'],
    ['{"hooks":null}', 'hooks'],
    ['{"hooks":[]}', 'hooks'],
    ['{"hooks":{"Stop":{}}}', 'hooks'],
    ['{"hooks":{"Stop":[],"Notification":null}}', 'hooks'],
  ])('because of what it is: %j', (text, why) =>
    expect(refused(text)).toEqual([why, why])
  );

  it.each([
    ['a name that is there twice', '{"a":1,"a":2}'],
    ['the same, written in two ways', '{"a":1,"\\u0061":1}'],
    ['two lists of hooks', `{"hooks":{},"hooks":{}}`],
    ['a number with more digits than fit', '{"a":12345678901234567890}'],
    ['a number that is too large', '{"a":1e999}'],
    ['a number below zero that is none', '{"a":-0}'],
    ['names that are numbers, which would change places', '{"b":1,"1":1}'],
    ['the same, deep in a list', '{"x":[{"b":1,"1":1}]}'],
  ])('because it cannot be written back exactly: %s', (_, text) =>
    expect(refused(text)).toEqual(['not-exact', 'not-exact'])
  );

  it('because it is too deep to be written', () => {
    const deep = `{"a":${'['.repeat(50_000)}${']'.repeat(50_000)}}`;
    expect(['not-json', 'not-exact']).toContain(refused(deep)[0]);
  });

  it('but not for a text that only looks like that, or is written in another way', () => {
    const text =
      '{"a":"{\\"b\\":1,\\"b\\":2} // 1e999","\\u0062":"\\u00e9\\/\\ud800","__proto__":{"hooks":1},"1":1,"c":[ 1 , 1.5 ] }';
    const settings = JSON.parse(text.replace('"1":1,', ''));
    expect(refused(text)).toContain('not-exact');
    const change = install(text.replace('"1":1,', ''));
    expect(parsed(change)).toEqual(
      JSON.parse(
        JSON.stringify(settings).replace(
          /}$/,
          `,"hooks":${JSON.stringify(ALL)}}`
        )
      )
    );
    expect(Object.keys(parsed(change))).toContain('__proto__');
  });

  it('not when it only has a large text', () => {
    const text = textOf({ a: 'x\\"'.repeat(300_000) });
    expect(remove(install(text).text).text).toBe(text);
  });
});

it('says when the file itself switches every hook off', () => {
  expect(install('{"disableAllHooks":true}').isOff).toBe(true);
  expect(install('{"disableAllHooks":"true"}').isOff).toBe(false);
});

describe('with random settings', () => {
  /** The same numbers in every run. */
  function random(seed: number) {
    let state = seed;
    return (below: number) => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((state / 2_147_483_648) * below);
    };
  }
  const EVENTS = ['Stop', 'Notification', 'PermissionRequest', '__proto__'];
  const HANDLERS = [OTHER, { type: 'http', url: 'x' }, null, 7, { args: [] }];

  function madeUp(below: (n: number) => number): string {
    const some = <T>(make: () => T) => Array.from({ length: below(4) }, make);
    // Not empty: an empty list that m-control puts something into does not come back. It has nothing in it.
    const groups = () => [
      { matcher: 'x', hooks: some(() => HANDLERS[below(HANDLERS.length)]) },
      ...some(() => [1, 'x', { hooks: [OTHER] }, {}][below(4)]),
    ];
    const events = some(() => [EVENTS[below(EVENTS.length)], groups()]);
    const values = [1.5, 'ł', null, { b: [{}] }, [], false];
    const entries = [
      ...some(() => [`k${below(99)}`, values[below(values.length)]]),
      ...(events.length > 0 ? [['hooks', Object.fromEntries(events)]] : []),
      ...some(() => [`z${below(99)}`, values[below(values.length)]]),
    ];
    const indent = [2, 4, '\t'][below(3)];
    const text = JSON.stringify(Object.fromEntries(entries), null, indent);
    const ended = text + (below(2) ? '\n' : '');
    return below(2) ? ended.replaceAll('\n', '\r\n') : ended;
  }

  it('remove gives back every byte of before install, and a second install does nothing', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const before = madeUp(random(seed));
      const installed = install(before);
      expect(installed.found, before).toBe(0);
      expect(install(installed.text).text, before).toBeNull();
      const removed = remove(installed.text);
      expect(removed.text).toBe(before);
      expect(remove(removed.text).text).toBeNull();
    }
  });
});
