# Contributing to m-control

This document describes how to work with the m-control project: branching, CI, commits, releases. Coding rules and contracts live in `AGENTS.md`.

## Project philosophy

**This is a personal tool that keeps evolving, not a finished library.**
- MVP first, optimize later
- Ship fast, iterate based on real usage
- Document decisions (ADRs), not just code
- AI-assisted development is the default

## Getting started

### Prerequisites

- Node.js 24.15 or newer
- pnpm 10 or newer. It switches to the version pinned in `package.json`
  (`packageManager`) by itself. If you have none, run `npx get-pnpm` in the
  checkout: it goes into a folder of its own, not into Node.js
- Git
- Python 3.11+ (for Python tools and their tests)
- Optional, for the full `pnpm verify`: PowerShell 7 (`pwsh`); then
  `pnpm setup:linters` installs ruff and PSScriptAnalyzer at the pinned versions

### Setup

```bash
git clone <repo>
cd m-control
pnpm install
pnpm build
git config core.hooksPath .githooks
```

The last line turns on the hook that checks the mail addresses of commits before each push, once per
checkout. It works for every branch while the one that is checked out has `.githooks/`. Everybody can
read the address of a commit, so use the one that GitHub gives you for that: it is at
<https://github.com/settings/emails>, where "Keep my email addresses private" has to be on too, because
GitHub makes commits in your name when it merges. Then `git config user.email <address>`.

### Development workflow

The commands are in `AGENTS.md` → "Commands"; what `pnpm verify` runs is under
"CI pipeline" below.
`pnpm verify` passing is the bar before anything reaches `main`.

## Branching strategy

Trunk-based on `main` (ADR-0012, superseding ADR-0005):

1. `main` is the only long-lived branch. Work on a short-lived branch (coding
   agents create `claude/<topic>`), or commit small changes directly. An item of
   `BACKLOG.md` goes through a pull request.
2. Run `pnpm verify` before anything reaches `main`; CI runs the same script on
   every push and PR to `main`.
3. A red `main` gets fixed before new work lands.
4. The known-good state is the latest release tag `vX.Y.Z`, not the tip of
   `main`. To install a proven version on another machine, check out the tag
   and run the installer.
5. `develop` is retired: don't branch from it or merge it.

## A change from somebody else

Ask first, before you write it. The code is under PolyForm Shield, and before a change of yours can be merged, you have to allow
the owner to license it in other ways too
([ADR-0019](docs/adr/0019-the-code-is-under-the-polyform-shield-licence.md)).

## Commit conventions

No strict format enforced yet, but aim for:

```
<type>: <short description>

<body — why, not what>
```

Common types: `feat`, `fix`, `refactor`, `docs`, `chore`, `test`

Example:
```
feat: add AZDO PR review tool

Implements the first real tool using the Claude API.
Reads PR diff from stdin, calls Claude, emits review as result event.
```

## CI pipeline

GitHub Actions runs on every push and pull request targeting `main`. The
workflow `.github/workflows/ci.yml` runs `scripts/verify.mjs` and nothing
else, so `pnpm verify` locally is the same check. On each system, several jobs share the
steps. `Ubuntu, checks` runs every step but `test-integration`. On Windows, `Windows, checks` leaves out the three smokes that open windows
on the real screen too, and `Windows, desktop` runs those: `smoke-kiosk`, `smoke-front` and `smoke-install`, after a build of its own.
`Ubuntu, tests 1 of 2` and `2 of 2` run half of its files each, and `Windows, tests 1 of 3` to
`3 of 3` a third. `pnpm verify` is the common result of Ubuntu and `pnpm verify (Windows)` the one
of Windows: each passes only when all jobs of its system ran and passed. A new step needs
no change there, unless it opens windows: then it goes into `Windows, desktop`. A job that takes longer than 10 minutes is
stopped, and GitHub shows it as cancelled: that is the CI budget
([ROADMAP §7.5](docs/ROADMAP.md#75-moderation-the-ci-budget)).
The steps, in order:

| Step | What it checks |
|------|----------------|
| `install` | Installs with `--frozen-lockfile`: the lockfile matches every `package.json` |
| `build-core` | `core`, `contracts` and `agents` compile. `typecheck` and the builds of `mctl` and the hub need their `dist/`, and `smoke`, `smoke-page`, `e2e` and `smoke-install` run that build. `test-unit` needs that of `contracts`. The other steps do not need it |
| `typecheck` | The workspaces, and every test file through the root `tsconfig.json`. `apps/dashboard` checks its own tests, with the types of a browser |
| `lint` | ESLint and Prettier on all TS/JS, tools and scripts included. Also the rules of Angular in `apps/dashboard` |
| `boundaries` | dependency-cruiser checks every import against the table in [ROADMAP §3](docs/ROADMAP.md#3-target-architecture). A new folder under `packages/` or `apps/` fails until it has a rule in `scripts/boundary-rules.mjs` |
| `raw-values` | No component writes down a colour, a text size, a weight, a font, a space, a radius, a line width or a duration: they come from `packages/tokens`. It reads CSS, HTML, Angular templates and TSX, in every app but the hub and `mctl` |
| `leaks` | No file has a path with the folder of a user, a mail address or something with the shape of a token, in its text or in its name. Of pictures and fonts it reads only the name. In a recording of Claude Code, each field has a rule for what it may hold. A finding shows only the first letter of what is secret. An exception is a line in `scripts/leaks-rules.mjs` with its reason |
| `commits` | No commit since the check began has a mail address of a person in it: as the author, as the committer or in the message. The addresses that are allowed, the start and the exceptions are in `scripts/commits-rules.mjs`. It needs the history back to the start, and fails without it. The hook `.githooks/pre-push` checks the same before a push. In CI for a pull request it also reads the merge that GitHub made to test it, which has the address that the real merge would get |
| `specs` | `openspec validate --all --strict`. No spec at all fails too |
| `lint-python` | ruff (`ruff.toml`) |
| `lint-powershell` | PSScriptAnalyzer checks every `.ps1` against Windows PowerShell 5.1 |
| `test-unit` | Vitest, the `*.test.ts` files: no processes and no ports. One of them fails when a generated file of `packages/contracts` is stale. Then `ng test`, the tests of `apps/dashboard` |
| `test-integration` | Vitest, the `*.int.test.ts` files: tools, scripts and `git` as real processes. Which test goes where: [CODING-GUIDELINES](docs/ai/CODING-GUIDELINES.md#tests) |
| `build` | The page of the dashboard, and the bundles of `mctl` and the hub. It fails when the page has not what the hub replaces in it, such as the line of the title |
| `look` | Opens the specimen, a test page with the screens of the design (`scripts/look/`), and the kitchen sink of the built page, which has the real tiles, the top of the lane and whole pages in every state, in the installed Chrome, in every font and at three scales. It fails when a text of m-control is cut off, runs out of the area it belongs to or lies over another text. An icon or a button over a text is not seen. It also fails when a text or a control is too small, when two colours meet without a limit for their contrast, when a component of the page is not in the kitchen sink, or when something moves with reduced motion. Only Windows checks the font "System", where it is Segoe UI. A Chrome that does not start fails the step, also locally |
| `smoke` | The bundles end to end, in a throwaway HOME, so never with your real config. `doctor` must fail on a fresh config and pass once the `test/smoke-config.json` of every tool is merged in. Then it runs `hello-world` and `hello-python`, and starts and asks the hub, signs a browser in and out, and stops it. The bundle of the hub must run without `node_modules` |
| `smoke-page` | The built page from the built hub, in the installed Chrome: the file of `mctl hub open` signs the browser in, a second time adds no device, and another page cannot show it in a frame. Nothing is cut, covered, too small or past the edge in eleven windows, the ring of the keyboard focus is whole on every control, a brightness and a theme hold from the first frame on, and Chrome can install the page. Every section of the settings is shown in full in every font, and scrolls by keyboard, wheel and finger where it has no room; a font whose files do not come takes no text off the page, looked at in every frame. No status and no time of twenty tiles is cut or covered in any of the windows, wherever the board is scrolled to; a tooltip has the whole name for the mouse and the keyboard, and no tile is lit without a hub. The page of a demo hub shows its label and its frame in each window, and the page of the real hub next to it does not. A browser that is removed is out at once, and another one counts one less. It fails when the browser reports anything at all. The hub sends a content policy with the page, and the dev server does not, so only this step sees what that policy refuses |
| `e2e` | Playwright, the `*.spec.ts` files, in the installed Chrome at 2560×720, 1920×1080 and 3440×1440 with touch: the board of a demo hub fills and empties in an open page, a session that begins to wait says so on its tile, and a finger alone gets to the settings and back. It fails when the browser reports anything. Also runs the script of `pnpm ui:shot`, and interrupts that one and `smoke-page` as Ctrl+C does: no hub, no browser and no folder may stay |
| `smoke-kiosk` | The window that covers one screen (`apps/kiosk`), on the Windows of CI only: it types and taps on the real screen. It fetches the WebView2 SDK by its hash, compiles the window, and shows the built page in it. A finger taps while letters are typed into another window, and one that is missing fails it. The hub stops and comes back, the screen changes its size, the page and the engine are ended by force, and a finger in the corner closes the window. It prints what the window uses of the processor at rest. About 60 s. `node scripts/smoke-kiosk.mjs --here` runs it on your computer: touch nothing then |
| `smoke-front` | "Show the terminal" and "Open the folder" of an open session, on the Windows of CI only: it clicks on the real screen. Sessions run in a plain console and in Windows Terminal, somebody clicks into another window, and the built hub gets the action. It fails when the hub says `shown` and that window is not in front, and when the window does not come. The same for a folder with a comma and an `&` in its name. A file, a folder that is gone and a drive letter of a network start nothing, and the log has no folder. About 25 s. `node scripts/smoke-front.mjs --here` runs it on your computer: touch nothing then |
| `smoke-install` | Installs from a copy of the checkout, also into a throwaway HOME. The tools, the Claude hook and the Chrome host must work without that checkout, and a rollback must go back. A hub that runs must follow both, with the page of its version, next to one of the checkout, and must not hold the output of `install.mjs`. On the Windows of CI also the program of the autostart: it starts the hub, again after a crash and not after a stop, shows the window, and is replaced while it runs by an update and a rollback, in the end without the SDK. What starts at logon is never changed |

The Python and PowerShell linters are pinned in `linters.json`, and `pnpm
setup:linters` installs them. `look`, `smoke-page` and `e2e` need Google Chrome and download no browser. `smoke-kiosk`
and `smoke-install` use the WebView2 of Windows, and take its SDK from nuget.org.

**The one dependency from NuGet** is that SDK, for `apps/kiosk`. The rules of pnpm do not see it, so they are kept by hand: the exact version and the hash of its
file are in `scripts/kiosk-sdk.ps1`, a new version has to be public for 7 days, and nothing in it is run at install. CI keeps the file between runs, and the
script checks the hash each time. Add no second one without an ADR.

Locally, a step whose program is missing is skipped with a warning; in CI it fails.

A second workflow, `.github/workflows/mutation.yml`, runs `pnpm mutation` for a pull
request that changes `packages/core`, `packages/agents` or the mutation setup. StrykerJS
changes the code of core in some 500 places and the one of agents in some 3,900, one at a
time, and the unit tests must notice. agents is two runs, because one took longer than a job
may: the files that know Claude Code, `claude-*.ts`, and the others. Each of the three has a run and a score of its own, or
the good tests of one would hide what another loses: a score below `break` in
`stryker.config.mjs` or `stryker.agents.config.mjs`, which both runs of agents share, fails. In CI each has a job, side by
side. Locally, `pnpm mutation` runs one after the other and stops at the first that fails,
and `pnpm mutation --only=agents` or `--only=agents-claude` runs one. The reports are artifacts of the run, and locally they are
`reports/mutation/mutation.html`, `agents.html` and `agents-claude.html` next to it. Never start Stryker
directly: the tests write a config into the home folder, and only the script moves that
away from yours.

### Reading failures

The failing step prints `pnpm verify --from=<step>`; fix and resume there. When
`pnpm verify` fails in CI, look at the three `Ubuntu, …` jobs, and for `pnpm verify (Windows)`
at the five `Windows, …` jobs: the reason is there.
`pnpm verify --only=test-integration --shard=1/3` runs the files of the first one on Windows.

**Leaks fails:** it names the file, the line and what to write instead. Correct it before you push: this repository is public. A real token that was pushed has to be withdrawn, because it stays in the history. In a test, put such a text together from parts. When it belongs to nobody, such as the address in the licence of a font, add it to `EXCEPTIONS` in `scripts/leaks-rules.mjs`.

**Commits fails:** it names the commit, the place and what to do, never the address. Correct it before you push. "This clone does not have every commit": run the `git fetch` that it names. For a commit that GitHub made, turn on "Keep my email addresses private" there and push again: running the same job again looks at the same commit. A commit that is in `main` already stays as it is, because nobody rewrites `main`: add its full hash to `EXCEPTIONS` in `scripts/commits-rules.mjs`, with how it got there and without the address.

**Typecheck fails:** the error names the file and line. Don't reach for `// @ts-ignore` unless the cause is an upstream type bug.

**Lint fails:** `pnpm --filter <pkg> lint --fix` fixes what is fixable.

**Test fails:** `pnpm vitest run <path>` runs one file. Tool tests spawn the tool, so its stderr is in the output.

**The JSON Schema or `openapi.json` is stale:** run `pnpm contracts` and commit both files. It refuses a change until `CONTRACT_VERSION` is raised, and its message says when `--same-version` is right. A merge conflict in that file means that two branches raised the version: take the file of `main`, run the command, and raise once more.

**Look fails:** it names the text, the font and the screen. Make the font narrower with `width` in `packages/tokens/src/fonts.ts`, or shorten the text. `pnpm look --page=<file.html>` writes all screens into one file to look at. A place that begins with "built page" is a stage of `#/kitchen-sink`, so open that in the page of a hub. The last form of a text in `apps/dashboard/src/tile/words.ts` has to fit the smallest tile.

**Build fails:** usually a missing import or build order; `packages/core/dist/` and `packages/contracts/dist/` must exist before `mctl` and the hub build, and the page of the dashboard before the hub.

**Smoke-page fails:** the message has what the browser said. `node scripts/smoke-page.mjs` repeats it after `pnpm build`, and with `--shots=<folder>` it writes a picture of every window. A style in a component, or an import that moved above `./no-eval`, works on the dev server and fails here: `apps/dashboard/AGENTS.md`.

**E2e fails:** after `pnpm build`, `pnpm e2e` repeats it, and `pnpm e2e --project=strip` only one window. Next to the message, `reports/e2e/` has a picture of the page and what was on it as text.

**Mutation fails:** a survivor in the report is a change that no test noticed. Write that test, or leave it when the change makes no difference. When the score rises for good, raise `break`; never lower it.

**Smoke fails:** `pnpm smoke` reproduces it in the same throwaway HOME. `doctor` exits 1 on any `[FAIL]` line; a tool with `requiredConfig` and no `test/smoke-config.json` fails the second `doctor` run.

## Adding a new tool

`pnpm new:tool --id=<id> --category=<category> --runtime=<node|python> --description="…"`,
then follow `tools/AGENTS.md` → "Adding a tool" (the `add-tool` skill runs it with a
design gate).

## Architecture decisions

### When to create an ADR

Create an Architecture Decision Record when:
- Choosing technology or framework
- Defining architecture patterns
- Making trade-offs with long-term impact
- Changing existing architectural decisions

### How to create an ADR

`pnpm new:adr --title="…"` takes the next number and fills the header; the
`write-adr` skill covers the content and superseding.

## Code style

Enforced by `pnpm verify` (ESLint + Prettier, TypeScript strict, ruff,
PSScriptAnalyzer); `pnpm format` fixes formatting. Rules: `AGENTS.md` →
"Code rules" and `docs/architecture/constraints.md`; style beyond the rules:
`docs/ai/CODING-GUIDELINES.md`; what reviewers look for: `REVIEW.md`.

## Documentation

Which doc to update for which change: `AGENTS.md` → "Decisions and docs".
How docs are kept honest: `docs/README.md`. When you learn something the hard
way, add it to `LESSONS-LEARNED.md` — and if it can be checked, add the check.

## Release process

```bash
pnpm release --version=X.Y.Z --dry-run
pnpm release --version=X.Y.Z        # changelog, versions, verify, commit, tag
git push origin main vX.Y.Z
```

The `release` skill covers choosing the version. The script refuses to run off
`main`, on a dirty tree, or with an empty `[Unreleased]`.

## Troubleshooting

- **Checkout from before the move to pnpm:** `pnpm install` works on top of the
  old `node_modules`, but leaves its packages there, so an undeclared import
  works for you and fails in CI. Once: `pnpm pm clean`, then `pnpm install`.
  (`pnpm clean` is our own script; it removes `dist/`.)
- **`pnpm-lock.yaml` changed although you only ran a command:** some pnpm 11
  versions (seen with 11.0.0, 11.2.0 and 11.5.0) add `@pnpm/exe` entries near its
  top while they switch to the pinned version; `git checkout pnpm-lock.yaml`
  undoes it.
- **Stale build:** `pnpm clean && pnpm build`.
- **Type errors in one package:** `pnpm --filter @m-control/core typecheck`.
- **Formatting:** `pnpm format`.
- **A verify step failed:** fix it, then `pnpm verify --from=<step>`.

## Working with AI assistants

Agents that read `AGENTS.md` (Codex, Cursor, Copilot) or `CLAUDE.md` (Claude
Code, which imports it) pick up the rules and the procedures automatically.
For anything else: "Read AGENTS.md first, then docs/ai/PROJECT-CONTEXT.md."
When an agent gets something wrong, prefer a test or lint that catches it next
time over a new paragraph of instructions.
