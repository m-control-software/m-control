# Tasks

A test comes first in each group, and is seen failing.

## 1. Leftovers of B-113 (one commit)

- [ ] 1.1 The test repository in `test/contracts-build.int.test.ts` sets `merge.conflictstyle` and `commit.gpgsign`.
  Seen failing with `diff3` and with signing in the settings of the user
- [ ] 1.2 The test of the build fails when `tsconfig.json` writes to another folder than `package.json` names
- [ ] 1.3 The generator accepts a limit on the length of a list, with samples that zod and Ajv judge the same, and still
  refuses one on a text. The message for a function names `src/index.ts`

## 2. Which copy, and the channel (`core`)

- [ ] 2.1 Move `installation.ts` from `mctl` to `core`, for `apps/mctl` and `apps/hub`. Add the state folder and the
  port, with `M_CONTROL_STATE_DIR` and `M_CONTROL_HUB_PORT`. The tests of `mctl` pass with only an import changed
- [ ] 2.2 The client of the channel: its name from the real path, status and stop, and the three outcomes nobody there,
  answer, no answer. Tests with a path of 180 characters and with one folder in two spellings

## 3. The hub as a process

- [ ] 3.1 Create `apps/hub` with `package.json`, `tsconfig.json`, `AGENTS.md` and `CLAUDE.md`. Add the packages, the
  alias, and the lists of packages in the tests of the repository. Build the contracts in `verify`, the session hook and
  the setup of Copilot
- [ ] 3.2 Lock and channel: several at once on what a killed hub left, many rounds; a hung hub; a record that names
  another process; rubbish, half a command, a client that leaves
- [ ] 3.3 The log: its limit with a reader, a copy that fails, a full disk, no message of an error from a request
- [ ] 3.4 Clean stop: a request that runs, an idle connection, the limit of 5 seconds, Ctrl+C
- [ ] 3.5 The bundle runs in a folder without `node_modules`, and `mctl` has neither zod nor Hono

## 4. HTTP

- [ ] 4.1 `Route` as GET or POST with a body. The generated file does not change
- [ ] 4.2 `createApi`, tested with routes of the test: answers, content types, size, broken JSON, unknown fields,
  faults, unknown route and method, a route that is not public. A test sends a marker in every place and never gets it
  back
- [ ] 4.3 Health over a real port, on `127.0.0.1` only

## 5. OpenAPI

- [ ] 5.1 `pnpm contracts` writes `packages/contracts/schemas/openapi.json`. The test for a stale file covers it, and
  every reference in it leads somewhere

## 6. The commands

- [ ] 6.1 `mctl hub start`, `stop`, `status` and the help, with a test for every scenario in `specs/cli`
- [ ] 6.2 `pnpm smoke`: start through a pipe, health, status, second start, stop

## 7. Documents

- [ ] 7.1 The note in ADR-0015, D-06 in ROADMAP §5, the layout in ROADMAP §3
- [ ] 7.2 `AGENTS.md`, `apps/mctl/AGENTS.md`, `packages/contracts/AGENTS.md`, `packages/core/AGENTS.md`,
  `docs/README.md`, `docs/architecture/constraints.md` (enforcement), `CONTRIBUTING.md`, `QUICKSTART.md`
- [ ] 7.3 The purpose of `openspec/specs/hub-api/spec.md`: there is a hub now

## 8. Finish

- [ ] 8.1 `CHANGELOG.md`
- [ ] 8.2 `pnpm audit`, `pnpm format` and every step of `pnpm verify`. The time of CI before and after, in the pull
  request

## Workflow follow-up

- Archive the change on the branch, with the specs synced.
- Tell the orchestrator what B-108, B-114, B-115, B-116, B-202 and B-302 get from `design.md`.
