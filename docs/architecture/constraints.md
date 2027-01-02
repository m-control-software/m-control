# Architectural Constraints

The hard rules of m-control. Each one is followed by the current code; if the
code and this document disagree, one of them is a bug — fix it or amend the
rule in an ADR. `AGENTS.md`, and the one in `packages/core`,
`packages/contracts`, `packages/agents`, `packages/tokens`, `apps/hub`, `apps/kiosk`, `apps/mctl` and `tools`, carry the condensed version for day-to-day work.

---

## 1. Boundaries

- **Core is a library.** `packages/core` has no CLI concerns: no
  `process.argv`, no `process.exit`, no `console.*`. It reports through return
  values and the error hierarchy. It writes to the terminal in exactly two
  places: the `EventSink` implementations (`events.ts`), and the runner
  forwarding a tool's stderr plus its own `[runner:<id>]` diagnostics to
  stderr. A run started with `RunnerOptions.onDiagnostic` sends both to that
  callback instead, and the runner writes nothing to the terminal for it. Keep
  it that way. Its public API is exactly what `src/index.ts` exports.
- **The CLI owns the terminal.** `apps/mctl` renders tool events only through
  an `EventSink` (`createEventSink`). Its own command output (`list`, `doctor`,
  `init`, usage errors) is plain console output — that is the CLI's UI, not
  logging.
- **Imports follow the table** "Dependency rules" in
  [ROADMAP §3](../ROADMAP.md#3-target-architecture). `pnpm boundaries` enforces it,
  type-only imports included, and the four rules below. Tests may also import
  `test-support`, development packages and Node built-ins.
  - A package is imported by its name: `@m-control/core`, never
    `packages/core/src/…`.
  - A package is declared in the `package.json` of the code that uses it.
  - No import cycles, and no import that leads to no file.
  - A new folder under `packages/` or `apps/` needs a rule.
- **Tools are processes, not modules.** A tool depends only on Tool Protocol v1
  (`openspec/specs/tool-protocol/spec.md`) — never on core internals, never on another tool.
  Crashes stay in the tool's process.
- **Tools are not workspaces.** Nothing under `tools/` is an npm package or
  has a build step. Node tools are plain `.js`; Python tools are stdlib-only.
- **Installed is not checked out** (ADR-0016). The installed `mctl` and its
  tools are a copy of one commit. What other programs start goes through
  `~/.m-control/app/launch.js`, never through a path in a checkout or in a
  version folder.

## 2. Contracts

- **stdout is protocol.** A tool writes only NDJSON `ToolEvent` lines to
  stdout. Human text goes into `log` events or stderr. One stray `print`
  corrupts the stream.
- **stdin is read to EOF** and parsed as one `ToolRequest` before any work.
- **Exit codes mean something.** `0` success, `1` expected failure after an
  `error` event, `≥2` crash. An `error` event followed by exit 0 is invalid.
- **Options come from `input`.** mctl passes `key=value` arguments as input
  strings and consumes `--flags` itself; a tool must never parse argv.
- **Versioned schemas.** A breaking change to `ToolManifest` or
  `MControlConfig` needs a new `manifestVersion`/`configVersion` and a
  migration. Adding an optional field is not breaking. Validation fails fast
  with the file path and the fix in the message.
- **Open config schema.** Tool settings live under `tools.<section>.*`. Core
  never gains a tool-specific type or key; a tool only receives the keys its
  manifest declares (`requiredConfig` + `optionalConfig`).

## 3. Security and data

- **No secrets in output.** Tokens and keys never appear in `log`/`result`
  events, stderr, error messages, or files under version control.
- **No credentials or endpoints in code.** They come from config.
- **Never commit `config.json`** or other personal state. `.gitignore` covers
  `config.json` and `.env`.
- **Personal and client data stays out of the repo.** Specs, packs, names and
  machine paths live in directories the user points a tool at through config
  (e.g. `tools.logi-options.packDirs`, `tools.stream-deck.packDirs`). Client
  data stays in the client's own directories, never in another repo of ours
  (ADR-0009, three buckets). `pnpm leaks` finds a path with the folder of a user, a mail address and the shape of a
  token, and nothing that looks like any other word: names are for the reviewer.
  `pnpm commits` finds a mail address in the data of a commit.
- **A recording of an agent is made new, never cleaned.** The script writes stand-ins, distances in time and words of a
  list, so no raw copy exists at any moment, and nothing about a session outside of its empty folder leaves the memory:
  no line, no time, no number, not that it is there. One gap is known: a session elsewhere that gets the process
  number of one that has ended, before the script saw that end, can leave lines until its session file says where it is. A
  recording from anywhere else does not get into the repo.
- **Credentials are plaintext in `~/.m-control/config.json` today.** OS
  keychain storage is future work; don't build features that make the
  plaintext file more exposed (e.g. syncing it).
- **What was sent to the hub goes neither back nor into its log:** no value, no name of an unknown
  field, no path and no header. Its messages are written by hand, and of an error the log has the
  kind and the place, because messages quote data (`JSON.parse` does).
- **The hub keeps no credential that it issues.** A digest of it is in `devices.json`, the one of `mctl` is
  only in memory, and a one-time code too. A credential travels in `Authorization`, or in
  the first message of the event stream, and nowhere else: never in a cookie, an address, a file, a log or an argument of a process.
- **A hook sends three words and no content:** the name of the event, the id that the agent gives its session, and the type of a
  notification. The payload stays in the program (`apps/hook/report.js`), and no file gets any of it. The credential of the hooks is
  only in the memory of the hub, which hands it out over the local channel for each event. It is in no settings file of an
  agent, so there is no hook of the type `http`.
- **A settings file of an agent can hold tokens, and belongs to the user.** Only `mctl hub hooks` changes one, when he says so. What it cannot write
  back exactly it leaves alone, its copy is next to the file with the same rights, and no output has a word of it.
- **No request to the hub gets past the gate** (`apps/hub/src/domain/gate.ts`), whatever its kind, and no
  answer has a header that lets another origin in.
- **What a device sees of a session is decided in one place,** `viewOf()` in `apps/hub/src/domain/view.ts`. A
  `local-only` session, and one whose sensitivity nobody set, never leaves this machine, and nothing tells another
  device that it was left out (D-15).
- **The store of the hub holds metadata only:** no title, no branch, no body of a request, no credential or code, and
  nothing made from one. That includes what an action answers, which is kept for a day; of its body there is a digest. A notice for a client names a kind and never a path, which has the name of the user in it.
- **The hub never copies or syncs credentials.** This covers the
  credentials in the config and those that the hub reads from an agent's
  files, not the ones that the hub itself issues to its clients. The hub may
  read the config into memory, hand a tool its declared keys on stdin, and use
  a credential to sign in to the service it is for. It never writes a
  credential anywhere else, and never sends one to the dashboard, the CLI, a
  hook, another device or another hub (ADR-0009, rule 4).

## 4. Tools that change live state

Established by stream-deck and logi-options (ADR-0010, ADR-0011):

- **Offer a dry run** (`check=true`) that validates and reports what would
  change without touching anything.
- **Back up before writing**, and keep the backup location configurable.
- **Never leave a half-written target.** Either verify what the target kept
  and roll back on mismatch (logi-options decompiles the live store), or swap
  atomically with a restore path (stream-deck renames bundles aside).
- **Fit the run budget.** Declare `timeoutMs` in the manifest when the tool
  needs anything other than the 30 s default, and never leave external state
  broken if the runner kills the tool mid-way.
- **Don't parent what must outlive the run.** A guardrail stops the tool and
  every process it started (`execution-model.md`, "Runner Guardrails"). Start a
  process that must keep running (logi-options restarting the Options+ agent)
  so it isn't a descendant of the tool: on Windows through `cmd /c start`.
- **Be idempotent.** Applying the same spec twice is a no-op the second time.

## 5. Errors and messages

- **Use the error hierarchy** in `packages/` and `apps/`: `ConfigError`,
  `ManifestError`, `RunnerError`, `RunnerGuardrailError` — never a raw `Error`. The
  exception is code that may not import `core`, such as `packages/contracts`, the dashboard and the hub's `domain`:
  it cannot use these classes (ADR-0015, "Consequences").
  Inside a tool, any failure ends as an `error` event with a `code` and an
  honest `recoverable` flag.
- **Messages say what to do next**, not just what went wrong:
  `… unsupported configVersion: 2. Expected the number 1. If you upgraded m-control, update your config file manually or delete it and run 'mctl init'.`
- **Never swallow an error.** Rethrow with context, or surface it as a warning
  (as discovery does for an invalid manifest). An empty `catch {}` is a bug.

## 6. Portability

- **Windows is primary, Linux is supported, macOS should not break.** Build
  paths with `path.join`/`path.resolve`, find the home directory through
  `os.homedir()` (or `USERPROFILE` on Windows, as core does), and never
  hardcode a user's path.
- **PowerShell tools must run under Windows PowerShell 5.1**, because that is
  what the `powershell` runtime spawns on Windows.
- **Interpreters are overridable** per machine via `config.runtimes`; don't
  assume a specific install location.

## 7. Performance

- Synchronous filesystem reads are fine for small, startup-time files (config,
  manifests) — the CLI is short-lived. Use streams or async I/O for anything
  large or unbounded, and never make blocking network calls.
- Tools stream progress as `log` events during long operations; they don't go
  silent until the end.

## 8. Testing

- Vitest, from the repo root (`pnpm test`). Core is tested from TypeScript
  sources; tools are tested by spawning them as processes. Unit or integration:
  `docs/ai/CODING-GUIDELINES.md` → "Tests".
- Critical paths need tests: manifest validation, config loading and
  extraction, tools-root resolution, the runner's protocol handling and
  guardrails, and every tool's protocol behaviour.
- Test missing, empty and invalid config.
- Tests that need Windows or an installed app skip themselves elsewhere. CI runs
  on Ubuntu and Windows, with no apps installed, so keep a platform-independent
  test for anything that can be checked without them (see `tools/artifacts/logi-options/test/budget.test.ts`).

---

## Enforcement

What is actually enforced, so nobody relies on a check that doesn't exist. All
of it runs in `pnpm verify`, which CI runs verbatim, except `pnpm mutation`.

| Where | What |
|-------|------|
| TypeScript | `strict` for `packages/`, `apps/`, and (root `tsconfig.json`) every test file and `test-support/` |
| ESLint + Prettier | All TS/JS: workspaces, tests, scripts, hooks, tool and template JS. `no-explicit-any` warns; `no-console` is **off** (see §1) |
| `pnpm boundaries` (dependency-cruiser) | All TS/JS: the import rules of §1; the rules are in `scripts/boundary-rules.mjs`. It cannot see a path put together at run time, `createRequire(…)('x')`, `process.getBuiltinModule` reached in a roundabout way (the header of `scripts/boundaries.mjs` has the forms), `importScripts()`, a script started as a process, or what Python and PowerShell tools import; review covers those |
| `pnpm leaks` | Every file that git has or would add, and its name: no path with the folder of a user, no mail address, no shape of a token. Every `.jsonl` with the golden fixtures is a recording of Claude Code, with a rule for each field, or an exception. What it cannot see is in the header of `scripts/leaks-rules.mjs` |
| `pnpm commits`, `.githooks/pre-push` | Every commit since the check began, and before a push every one that it would publish: the author, the committer and the message, and those of an annotated tag in a push, have only addresses on the list in `scripts/commits-rules.mjs`. The hook has to be turned on in each checkout, and `git push --no-verify` goes around it; the step of `pnpm verify` does not depend on it |
| `test/record-claude-sessions.test.ts`, `test/record-claude-sessions.int.test.ts` | A recording is the same, byte for byte, with and without a session elsewhere; no value and no key of a file that was read is in it; no `.key` file is opened; what is on the screen has no folder of the user |
| `pnpm specs` (OpenSpec) | Every spec and open change in `openspec/` is well-formed (`openspec validate --all --strict`), and there is at least one. A test fails on an archived change with an open task. Neither compares a spec with the code: tests and review do |
| ruff | All Python: py311 target, pyflakes, pycodestyle, bugbear, pyupgrade |
| PSScriptAnalyzer | All `.ps1`: syntax, commands and types checked against Windows PowerShell 5.1; no `Write-Host` in tools |
| Discovery + schema | Manifest shape, runtime, kebab-case id, config-key shape, `timeoutMs`, `tags`; `manifest.v1.schema.json` must agree (`test/manifest-schema.test.ts`) |
| `test/conformance.int.test.ts` | Per tool: layout, README documents every config key, listed in `AGENTS.md`, smoke config; a malformed request and missing required config both end in a well-formed `error` |
| `test/docs.int.test.ts` | Relative links resolve; paths quoted in agent docs exist; a section named in quotes right after the path of a Markdown file is a heading there (history is not checked, and without an arrow only a name that starts with a capital letter or a digit is); skills are valid and indexed; each nested `AGENTS.md` has a `CLAUDE.md` that imports it and is named in the root one |
| `test-support/unit-guard.ts`, `test/test-projects.int.test.ts` | A unit test starts no process and opens no port; every test file is in exactly one Vitest project, `ng test` runs those of the dashboard, and Playwright those in `e2e/` |
| `pnpm mutation` (StrykerJS), `.github/workflows/mutation.yml` | The unit tests notice enough of the changes made to `config.ts`, `discovery.ts` and `tools-roots.ts` of core, and to `packages/agents`; the thresholds are in `stryker.config.mjs` and `stryker.agents.config.mjs`. Runs for a pull request that changes one of them. `test/mutation.int.test.ts` checks that it cannot reach the real home folder |
| Runner | Timeout, output size, and event-count guardrails |
| `scripts/smoke.mjs` | The built bundles of `mctl` and the hub end to end, in a throwaway HOME |
| `scripts/smoke-page.mjs` | The built page of the dashboard in the installed Chrome, from the built hub: the sign-in, the layouts, the settings and the look of a screen, the places, the app, and that the browser reports nothing |
| `pnpm e2e` (Playwright), `apps/dashboard/e2e/` | Journeys over the built page with the sessions of a demo hub, in three windows with touch, that `scripts/ui-shot.mjs` works, and that nothing stays behind after Ctrl+C in it or in `scripts/smoke-page.mjs` |
| `apps/hub/test/page.test.ts`, `test/hub-page.int.test.ts` | What the hub answers outside of `/api`: the page and its files, their headers, and nothing else. It goes on without its version folder |
| `apps/hub/test/gate.test.ts`, `apps/hub/test/api.test.ts`, `apps/hub/test/server.int.test.ts` | Who gets in, also over a real socket: the address, the origin, the credential, the scope. A route without a scope keeps the hub from starting, and a new public one fails `packages/contracts/test/shapes.test.ts` |
| `apps/hub/test/devices-file.test.ts` | `devices.json` after a crash, on a full disk and between two versions |
| `apps/hub/test/store.test.ts`, `apps/hub/test/store-migrations.test.ts` | `hub.db` after a kill at any moment, damaged, held or on a full disk, and that a change of its layout with `onlyAdds` takes nothing away from an older hub |
| `apps/hub/test/actions.test.ts` | An action that is sent again: the first answer, one run, one record, nothing of its body |
| `test/hub-store.int.test.ts` | The store with real hubs: a kill, also in the middle of an action, no secret in any file, what the user is told, back and forward over a newer layout |
| `test/hub-commands.int.test.ts`, `test/hub-lock.int.test.ts` | The hub as a process: start, stop, one per state folder, a crash, one that hangs, and that `mctl` ends no foreign process |
| `test/tool-dependencies.int.test.ts` | JavaScript and Python tools import only built-ins and their own files, so an installed copy is complete |
| `test/install.int.test.ts` and the `install-*.int.test.ts` next to it, `scripts/smoke-install.mjs` | An install, an update and a rollback, also interrupted and while a tool runs; installed tools do not need the checkout (ADR-0016) |
| `test/hub-switch.int.test.ts` | After a switch of the version, the hub of that version runs if one ran, and no other installed one, also when it hung (ADR-0016) |
| Review (`REVIEW.md`) | Everything else in this document |

## Changing this document

Add a rule when a real failure shows it's needed, and write it so it matches
the code. A rule that the codebase can't or won't follow is worse than no
rule: agents will either obey it and break things, or learn to ignore the
whole document.

**Last updated:** 2026-12-29
