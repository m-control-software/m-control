import { describe, expect, it } from 'vitest';
import { claudeSays } from '../src/claude-events';
import { saysOf } from '../src/hook-lists';

const ask = (kind: string, adds: boolean) => ({ is: 'asks', for: kind, adds });

describe('the events of Claude Code', () => {
  it('only names the kind of a wait with PermissionRequest, which also runs when nobody can answer', () => {
    expect(saysOf('claude', 'PermissionRequest', null)).toEqual(
      ask('permission', false)
    );
  });

  it.each([
    ['permission_prompt', 'permission'],
    ['elicitation_dialog', 'input'],
    ['agent_needs_input', 'input'],
  ])('adds a wait with the notification %s, for %s', (type, kind) => {
    expect(saysOf('claude', 'Notification', type)).toEqual(ask(kind, true));
  });

  it('has moved on only when a permission was denied', () => {
    expect(saysOf('claude', 'PermissionDenied', null)).toEqual({
      is: 'moved-on',
    });
  });

  // The end of a turn is about the main chat, and a helper of it can still wait: seen in the recording.
  it.each(['Stop', 'StopFailure', 'Interrupt', 'SubagentStop', 'PostToolUse'])(
    'takes %s for no news',
    (event) => {
      expect(saysOf('claude', event, null)).toBeNull();
      expect(claudeSays(event, null)).toBeNull();
    }
  );

  it.each([
    ['idle_prompt'],
    ['auth_success'],
    ['elicitation_complete'],
    ['constructor'],
    [null],
  ])('takes a notification of the type %s for no news', (type) =>
    expect(saysOf('claude', 'Notification', type)).toBeNull()
  );

  it.each(['constructor', 'toString', '__proto__', 'permissionrequest', 'x'])(
    'does not know %s',
    (event) => {
      expect(saysOf('claude', event, null)).toBeNull();
      expect(saysOf('claude', event, 'permission_prompt')).toBeNull();
    }
  );
});

it('knows no event of an agent without a list', () => {
  expect(saysOf('codex', 'PermissionRequest', null)).toBeNull();
});
