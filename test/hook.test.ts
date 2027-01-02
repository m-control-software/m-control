import { createRequire } from 'module';
import * as path from 'path';
import { HookEvent } from '@m-control/contracts';
import { hubStateDir } from '@m-control/core';
import { describe, expect, it } from 'vitest';

/**
 * What the program for hooks takes out of a payload. It is no TypeScript and may import nothing, so the contract
 * and core are compared with it here. What it does as a process is in hook.int.test.ts.
 */

interface Program {
  eventIn(
    harness: string,
    text: string,
    env: NodeJS.ProcessEnv
  ): HookEvent | null;
  stateDirOf(root: string, env: NodeJS.ProcessEnv, home: string): string;
}
/** It has no name to import it by: an agent starts it by its path. */
const program = createRequire(__filename)(
  path.resolve(__dirname, '../apps/hook/report.js')
) as Program;

const MARK = 'zebra';
/** As Claude Code sends it, with a marked text wherever one of the user can be. */
const payload = {
  session_id: '5f1c0a52-7a5e-4a50-9d3a-5b1f0a7c9e11',
  transcript_path: `/home/${MARK}/.claude/projects/x/y.jsonl`,
  cwd: `/work/${MARK}`,
  permission_mode: 'default',
  hook_event_name: 'PermissionRequest',
  tool_name: `mcp__${MARK}__send`,
  tool_input: { command: `rm -r ${MARK}`, description: MARK },
  prompt: `Write to ${MARK}`,
  last_assistant_message: MARK,
};
const eventIn = (
  change: object | string = {},
  env: NodeJS.ProcessEnv = {},
  harness = 'claude'
) =>
  program.eventIn(
    harness,
    typeof change === 'string'
      ? change
      : JSON.stringify({ ...payload, ...change }),
    env
  );

describe('what is sent', () => {
  it('is the harness, the event and the session, and nothing else of the payload', () => {
    const event = eventIn();
    expect(event).toEqual({
      harness: 'claude',
      event: 'PermissionRequest',
      sessionId: payload.session_id,
      kind: null,
    });
    expect(HookEvent.parse(event)).toEqual(event);
    expect(JSON.stringify(event)).not.toContain(MARK);
  });

  it('is the type too, for a notification', () => {
    const event = eventIn({
      hook_event_name: 'Notification',
      notification_type: 'permission_prompt',
      message: `${MARK} needs your permission`,
    });
    expect(event).toMatchObject({
      event: 'Notification',
      kind: 'permission_prompt',
    });
    expect(HookEvent.parse(event)).toEqual(event);
  });

  it('is the same with a field that nobody has seen before', () => {
    expect(eventIn({ [MARK]: { [MARK]: MARK } })).toEqual(eventIn());
  });

  it.each([
    ['a sentence', `${MARK} is a name`],
    ['a path', `/home/${MARK}`],
    ['a mail address', `${MARK}@example.com`],
    ['a list', [MARK]],
    ['an object', { event: MARK }],
    ['a number', 7],
    ['nothing', ''],
    ['a word that is too long', MARK.repeat(26)],
    ['two lines', `Stop\n${MARK}`],
    ['a word and the end of a line', 'Stop\n'],
    ['no value', undefined],
  ])('is nothing when the name of the event is %s', (_what, name) => {
    expect(eventIn({ hook_event_name: name })).toBeNull();
    // And null for the other two.
    const other = eventIn({ session_id: name, notification_type: name });
    expect(other).toMatchObject({ sessionId: null, kind: null });
    expect(HookEvent.parse(other)).toEqual(other);
  });

  it.each(['', '{', 'null', '[]', '7', '"Stop"', MARK, `{"a":${MARK}}`])(
    'is nothing for %j',
    (text) => expect(eventIn(text)).toBeNull()
  );
});

describe('the harness', () => {
  it.each([
    ['Grok Build, by the name of the event', {}, { GROK_HOOK_EVENT: 'x' }],
    ['Grok Build, by its session', {}, { GROK_SESSION_ID: 'x' }],
    ['Cursor, by its variable', {}, { CURSOR_VERSION: '3.0' }],
    ['Cursor, by its payload', { cursor_version: '3.0' }, {}],
    // As its Agents window sends it.
    ['the fields of Cursor', { cursor_version: null }, {}],
  ])('is not claude when it is %s', (_who, change, env) => {
    expect(eventIn(change, env)).toBeNull();
  });

  it('has the fields of Claude Code: those of another agent give nothing', () => {
    const { hook_event_name, session_id, ...more } = payload;
    const text = JSON.stringify({
      ...more,
      hookEventName: hook_event_name,
      sessionId: session_id,
    });
    expect(eventIn(text)).toBeNull();
  });

  it.each(['codex', 'constructor', '__proto__', ''])(
    'is none of this version when it is called %j',
    (harness) => expect(eventIn({}, {}, harness)).toBeNull()
  );

  it('is a trial also in a terminal of another agent', () => {
    expect(eventIn({}, { GROK_SESSION_ID: 'x' }, 'test')).toMatchObject({
      harness: 'test',
    });
  });
});

describe('the state folder', () => {
  const home = path.resolve('/home/x');
  it('is the one of core, for a checkout', () => {
    const root = path.resolve(__dirname, '..');
    const ours = program.stateDirOf(root, {}, home);
    expect(path.basename(ours)).toBe(
      path.basename(hubStateDir('checkout', {}))
    );
    expect(path.dirname(ours)).toBe(path.join(home, '.m-control'));
  });

  it('is the one that the variable names, and never that of a demo', () => {
    for (const named of [path.resolve('/other'), 'below/x/']) {
      const env = { M_CONTROL_STATE_DIR: named };
      expect(program.stateDirOf('/x', env, home)).toBe(
        hubStateDir('installed', env)
      );
    }
  });
});
