# Coding Guidelines

Style and patterns for m-control code. The hard rules are in
`docs/architecture/constraints.md` and `AGENTS.md`; this file covers how to
write code that fits in. These are guidelines: break one when it makes the
code clearer, and say why in a comment.

## Principles

1. **Clarity over cleverness.**
2. **Fail fast** — validate at the boundary, with a message that says what to do.
3. **Explicit over implicit** — typed signatures, named constants.
4. **Comment why, not what.** Most comments in this repo explain a constraint
   or a past failure; that's the bar.

---

## TypeScript (`packages/`, `apps/`)

### Types

```typescript
// Explicit signatures on exported functions
export function resolveTimeoutMs(
  manifest: ToolManifest,
  config: MControlConfig
): number { … }

// unknown + narrowing, not any
function readTimeout(raw: unknown): number | undefined {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? raw
    : undefined;
}
```

- `any` only with a comment saying why (ESLint warns).
- Contracts live in `packages/core/src/types.ts`. A literal type
  (`manifestVersion: 1`) beats `number` when only one value is valid.
- `async`/`await` for asynchronous work; the runner exposes
  `AsyncIterable<ToolEvent>` so callers can stream.

### Errors

```typescript
import { ConfigError } from '@m-control/core';

// Actionable: what's wrong, where, and how to fix it. The type, not the value:
// a config holds tokens, and one may be in the wrong place.
throw new ConfigError(
  `${filePath}: paths.toolsRoots must be an array of strings, ` +
    `but its type is ${typeof roots}. Fix it in a text editor.`
);

// Adding context when rethrowing
try {
  raw = fs.readFileSync(filePath, 'utf-8');
} catch (err) {
  throw new ConfigError(
    `Cannot read ${filePath}: ${err instanceof Error ? err.message : String(err)}`
  );
}
```

- Pick the class by cause (`ConfigError`, `ManifestError`, `RunnerError`,
  `RunnerGuardrailError`). Never a raw `Error`; never an empty `catch`. Code that may
  not import `core` is the exception (`AGENTS.md` → "Code rules").
- When a config value has the wrong type, name the key and the type it has, not
  the value: it may be a token in the wrong place. Never pass on the message of a
  `JSON.parse` error either, which quotes the text around it.
- A folder or a command from the config may be shown once it is known to be a
  string, because the user needs it to fix the problem ("mctl not found at …").
  So may a value from `input`, which the user has just typed. A key that holds a
  secret is never shown.
- Collect-and-report beats throw-on-first when one bad item shouldn't block the
  rest — discovery returns `{ tools, errors }` instead of failing on one
  invalid manifest.

### Output

- In core: no `console.*`. Tool events go through an `EventSink`.
- In mctl commands: plain `console.log`/`console.error` for the command's own
  output; `process.stderr.write` for warnings that must not mix with stdout;
  `process.exit(1)` on failure so scripts can rely on the exit code.

### Files, names, exports

- Files and folders: `kebab-case.ts` (`process-runner.ts`, `node-runner.ts`).
- Variables and functions: `camelCase`; booleans read as questions
  (`isWindows`, `hasOptionsPlus`).
- Types, interfaces, classes: `PascalCase`.
- True constants: `UPPER_SNAKE_CASE` (`DEFAULT_TIMEOUT_MS`, `EXIT_CODES`).
  Put a number in a named constant when its meaning isn't obvious at the call
  site.
- Named exports only in libraries. New public API is re-exported from
  `packages/core/src/index.ts`.
- Import order: Node built-ins, external packages, `@m-control/core`, then
  relative imports.

### Structure

- Small functions with one job. Early returns over nested conditionals.
- Keep a function under ~50 lines unless splitting it would scatter one idea.
- Section banners (`// ----- Config -----`) are the house style for long files.

---

## Tools (`tools/`)

- Start with `pnpm new:tool`; the reference implementations are
  `tools/misc/hello-world/index.js` and `tools/misc/hello-python/main.py`.
- Keep the protocol plumbing (`emit`, `started`, `log`, `result`, `error`) in
  one small block at the top, or in a `lib/protocol.*` module once the tool
  has several files (as logi-options and stream-deck do).
- Take the tool id and the required config keys from `manifest.json` (the
  templates do), so the manifest stays the only place they are declared.
- Validate `input` and `context.config` first, and fail with a recoverable
  `error` event naming the key and where to set it.
- Error `code`s are `UPPER_SNAKE_CASE` and stable — scripts match on them.
- Larger tools split into `lib/`, keep reverse-engineering notes and formats in
  `docs/`, and document usage, config, and dependencies in `README.md`.

---

## Tests

This section is the one place for the test convention; other docs link here.

### Which test goes where

| Kind | File name | What it may do | Run it with |
|------|-----------|----------------|-------------|
| Unit | `*.test.ts` | Everything but the next row. Temporary files are fine. | `pnpm test:unit` |
| Integration | `*.int.test.ts` | Start a process (`git` too) or open a port. | `pnpm test:integration` |
| E2E | `*.spec.ts` | Drive a browser with Playwright. | `pnpm build`, then `pnpm e2e` |

- `unit` and `integration` are projects in `vitest.config.mts`. `pnpm test` runs
  both, and `pnpm verify` runs each as a step of its own.
- Unit and integration tests are in `packages/<pkg>/test/`, `apps/<app>/test/` or
  `tools/<category>/<id>/test/`, and repo-wide checks in `test/`. E2E tests go into
  `apps/<app>/e2e/`.
- The tests of `apps/dashboard` are unit tests that `ng test` runs, because they need the compiler of Angular.
  `pnpm test:unit` runs both.
- In a unit test, starting a process or opening a port throws an error
  (`test-support/unit-guard.ts`). Rename the file then; do not work around it.
  The guard sees only what runs: a test that skips itself on your system can
  still fail on the other one.
- `test/test-projects.int.test.ts` fails for a test file that no project runs.
- **Golden fixtures**, which are recorded input with its expected output, go into
  `test/fixtures/golden/` of the package or tool. Remove personal data and secrets
  from a recording first. Fixtures from before this rule stay where they are.
- **A recording of the sessions of Claude Code** comes from `scripts/record-claude-sessions.mjs`, which the owner runs on his
  own computer: a guide on the screen says what to do, and the header of the script what it writes. He attaches the file,
  somebody who did not write the script reads it, and only then it is committed (`REVIEW.md` → "A recording of an agent").
  Its name begins with `claude-code-sessions` and ends with `.jsonl`. Never correct one by hand. A test that needs what
  nobody can record, such as a reused PID, makes a copy whose name ends with `.made-up.jsonl` and whose first line says in
  `madeUp` what was changed. `pnpm leaks` checks both, and takes every `.jsonl` in `test/fixtures/golden/` for one: another kind
  of file there needs an exception in `scripts/leaks-rules.mjs`, with its reason.
- **A test that needs a path of a user, an address or a token** puts it together from parts, or `pnpm leaks` finds it.
- **An E2E test is a journey of a user over the built page**, with the sessions of a demo hub. It runs in three windows, so
  there are few. What a layout, a colour or the end of the hub does is measured in `scripts/smoke-page*.mjs`, and what one
  component does is a unit test. Find a session by its name, never wait for a fixed time, and test no hidden or frozen
  tab: Playwright keeps every tab awake. There are no screenshot baselines.
- **Sessions for a test of the page** come from a demo hub, `mctl hub start --demo`: `showDemo()` of core sets a scene, a
  frame and a time, and the stream has it at once. A new state is a scene in `apps/hub/src/app/demo-scenes.ts`.
  `startDemoHub()` of `test-support/demo-hub.mts` starts one for a browser. `apps/hub/test/trial-hub.ts` is for the tests of the process: a hub that hangs, crashes, or takes what no real hub would show.

### How to write one

- Vitest. `describe`/`it`, Arrange–Act–Assert, one behaviour per test.
- Tests import `@m-control/core` and `@m-control/test-support`; both resolve
  to sources, so no build is needed first.
- Tool tests spawn the tool with `runTool` and assert with `expectProtocol`.
  Use temp directories and fixtures; never touch real user state or the
  network. Skip, don't fail, when the platform or an installed app is missing.
- A rule worth writing down is usually worth a test: prefer adding a case to
  `test/conformance.int.test.ts` or `test/docs.int.test.ts` over adding prose.

---

## Before you commit

`pnpm verify`. Then the judgment calls in `REVIEW.md`.

**Last updated:** 2026-12-24
