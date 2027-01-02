import type { HookSays } from './hook-facts';

// What the hook events of Claude Code say. Recorded with 2.1.358 on Linux: the recording is next to the others
// in test/fixtures/golden. An event that is not here changes nothing.
//
// What is not here, on purpose:
// - `Stop`, `StopFailure` and `Interrupt`. They are about the turn of the main chat, and a helper of it can go on
//   waiting: `Stop` came a moment after the `PermissionRequest` of a helper that nobody had answered.
// - `PermissionDenied`, for the same reason: it is about one call, and a helper can wait for another one. Where
//   a person was asked, the files say that it is over.
// - `PostToolUse`. It comes when the tool has finished, not when the permission was given, and costs a process for
//   each call.
// - the notifications `idle_prompt` and `agent_completed`: nobody is asked anything then.

/** Seconds after the agent began to wait, and only when somebody can answer. So these may add a wait. */
const NOTIFICATIONS = {
  permission_prompt: 'permission',
  elicitation_dialog: 'input',
  agent_needs_input: 'input',
} as const;

const isNotification = (type: string): type is keyof typeof NOTIFICATIONS =>
  Object.hasOwn(NOTIFICATIONS, type);

export function claudeSays(
  event: string,
  kind: string | null
): HookSays | null {
  switch (event) {
    // At once, and also when nobody is asked: in `claude -p` the call is refused by itself, and no event says so.
    // It runs for a question of the agent too. The files say "input needed" then, and they count.
    case 'PermissionRequest':
      return { is: 'asks', for: 'permission', adds: false };
    case 'Notification':
      return kind !== null && isNotification(kind)
        ? { is: 'asks', for: NOTIFICATIONS[kind], adds: true }
        : null;
    default:
      return null;
  }
}
