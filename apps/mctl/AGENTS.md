# apps/mctl — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. What the commands promise
to people and scripts, exit codes and `--json` included, is in
`openspec/specs/cli/spec.md`. To change that, use the `change-contract` skill.

## Rules

- Tool events are shown only through an `EventSink` (`createEventSink`), never with
  a `console.log` of your own. With `--json`, stdout carries events and nothing else.
- The output of `mctl` itself (`list`, `doctor`, `init`, usage errors) is plain
  console output. That is the UI of the CLI, not logging.
- `mctl run` reads `--flags` itself and never passes them on. Pairs `key=value`
  become the tool's `input`, as strings.
- It may import `core`, `contracts`, `agents` and Node built-ins, nothing else: no
  npm package (`docs/ROADMAP.md` §3, "Dependency rules"). Import `core` as
  `@m-control/core`, never by a path into it.
- The CLI never imports the hub: `mctl hub start` runs it as a process (ADR-0015), and the
  local channel in `packages/core/src/hub-channel.ts` is the way to talk to it. No command
  loads zod or Hono; `pnpm smoke` checks the bundle.
- `mctl hub start --after-switch` and `mctl hub stop --after-switch` are for `scripts/launcher/` and
  not in the usage text. Nothing else may depend on them. `launch.js` calls the second one of an
  older version too, so it stays as long as `endHub()` there.
- `mctl hub open` leads the browser through a file, because other users can read a command line. The code in it is never
  printed, and never an argument. What opens the file is `launchOf()` in `apps/mctl/src/commands/hub-open.ts`; on Windows
  with the full path and `windowsHide`. `mctl` does that and never the hub, which runs in the background.
- `mctl hub devices` says of the file of the devices only what the hub has said: written, not written and why, or not known. Its
  words and the look for an id are in `apps/mctl/src/commands/hub-devices.ts`, and `hub.ts` asks and prints.
- `--demo` is taken out of the arguments before `apps/mctl/src/commands/hub.ts` looks the command up, and decides the state
  folder. Print only with `say()` and `fail()` there: they write `--demo` behind every `mctl hub …` of a message, so no
  message leads from the demo to a command that ends the real hub. `isOfOtherKind()` there keeps both apart the other way too:
  no command without `--demo` touches the folder of a demo, and a new one asks it before it does anything. A new command of `mctl hub` goes into
  `withDemoCommands()` of core too.
- `mctl hub hooks try` starts the program of `apps/hook` as an agent does, through the launcher in an installed copy, and asks the hub whether its count of trials has grown: the
  program itself must say nothing. It has no demo, so it is not in `withDemoCommands()`. `commandOf()` in `apps/mctl/src/commands/hub-hooks.ts` is what goes into the settings of an agent.
- `mctl hub hooks install`, `remove` and `status` change the settings of Claude Code: the words are in `apps/mctl/src/commands/hub-hooks-settings.ts`, the text in `packages/agents`.
  Their output has no path, no text of the file and no message of an error, which has both. A label is allowed there, and nowhere else.
- **A file of another program is changed only through `apps/mctl/src/foreign-file.ts`:** a copy, a new file next to it, one look, one rename. It knows no agent and no
  format, and has to stay so. It deletes only what it made itself. `apps/mctl/test/foreign-file.test.ts` lets every single call fail, and ends after each: a new call is in that test by itself
  when its name is in `CALLS` there.
- `mctl autostart` writes one value below `HKEY_CURRENT_USER` with reg.exe, and its text has no name of a user in it. Nothing else may write there, and a test
  gives a key of its own (`M_CONTROL_AUTOSTART_KEY`). What `mctl doctor` says of it has no path.
- The program of the autostart reads what `mctl hub status` prints: see `HubState` in `apps/kiosk/src/Rules.cs` before you change those words.
- Every wait for the hub has a limit, and the message says what was waited for.
- No command may depend on a checkout: the same bundle runs from an installed
  version (ADR-0016). `packages/core/src/installation.ts` tells the two apart.
- `mctl rollback` lives in `scripts/launcher/`, so that it works when the current
  version does not start.

## Building and testing

- `pnpm build` compiles `core` and `contracts` first, then bundles this package into one file,
  `apps/mctl/dist/bundle/index.js`.
- Try a change with the bundle of the checkout:
  `node apps/mctl/dist/bundle/index.js <command>`.
- `pnpm smoke` runs that bundle end to end in a throwaway HOME.
