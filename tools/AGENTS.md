# tools — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. What a tool and `mctl` can
rely on is in `openspec/specs/tool-manifest/spec.md`,
`openspec/specs/tool-protocol/spec.md` and `openspec/specs/config/spec.md`.

## Adding a tool

Follow the `add-tool` skill. An assistant that does not load skills reads
`.claude/skills/add-tool/SKILL.md`. It has the whole procedure: the design that the
user approves first, `pnpm new:tool`, implementation, tests and documents. There is
no registration step: a folder with a `manifest.json` is a tool.

## Every tool

- **A process of its own.** It imports nothing from the monorepo and no other tool,
  has no `package.json` and no build step. An installed copy has no `node_modules`
  and no `test/` folder.
- **`tools/<category>/<id>/`**, and the folder has the name of the id. `mctl` does
  not care, but `test/conformance.int.test.ts` does. A file below the manifest belongs
  to the tool, also when it is called `manifest.json`.
- **Send `started` first**, and wrap everything, so that an unexpected exception
  still ends in an `error` event. `recoverable` is `true` when the user can fix the
  cause, and `false` for a bug.
- **Check the required config yourself.** `mctl doctor` reports a missing key, but
  nothing stops the run. The templates check it for you.
- **Live state** (files of another program, a device): the rules are in
  `docs/architecture/constraints.md` §4. More than 30 seconds: declare `timeoutMs`.
- **The README documents every config key.** `mctl init` writes no tool sections, so
  nothing else tells the user.
- **Personal and client data stays outside of the repo**, in directories that a
  config key names, such as `tools.logi-options.packDirs`.
- **What another program starts** (a hook, a native messaging host) gets
  `~/.m-control/app/launch.js <path from the root>`, never a path in the tool's
  folder: that one changes with every version. A hook gets
  `launch.js --hook <path>`, so that a broken install is silent and exits with 0.

## Runtimes

- **node**: plain `.js`. No TypeScript, no dependencies. End with `process.exitCode`:
  `process.exit()` drops the events that `mctl` has not read yet.
- **python**: `main.py`, standard library only, Python 3.11 or newer.
- **powershell**: must parse and run under **Windows PowerShell 5.1**, which is what
  `powershell` starts on Windows. No ternaries, no `??`, no cmdlets of PowerShell 7.
- **dotnet**: supported by `mctl`, but no tool and no template uses it yet.

## Tests

- In `tools/<category>/<id>/test/`. A test that starts the tool is named
  `*.int.test.ts`: it uses `runTool` from `@m-control/test-support` and checks the
  events with `expectProtocol`. Any other is `*.test.ts`. The convention:
  `docs/ai/CODING-GUIDELINES.md` → "Tests".
- Tests that need Windows or an installed app skip themselves elsewhere. CI runs on
  Ubuntu and Windows with no apps installed, so keep a test that runs everywhere for
  what can be checked without them.
- A tool with `requiredConfig` ships `<tool>/test/smoke-config.json` with a value for
  each of these keys. `${toolDir}` in it becomes the folder of the tool.
