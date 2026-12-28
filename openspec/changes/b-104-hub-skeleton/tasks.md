# Tasks

A test comes first in each group, and is seen failing. Groups 1 to 7 are part 1 of the cut in `design.md`, 8 and 9 are
part 2, and 10 belongs to each part.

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
- [ ] 3.2 Lock and channel: two at once on the file of a killed hub, many rounds; rubbish, half a command, a client that
  leaves
- [ ] 3.3 The log: its limit with a reader, a copy that fails, a full disk, no message of an error from a request
- [ ] 3.4 Clean stop: a request that runs, an idle connection, the limit of 5 seconds, Ctrl+C
- [ ] 3.5 The bundle, and `--check`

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

## 7. Documents of part 1

- [ ] 7.1 The note in ADR-0015, D-06 in ROADMAP §5, the layout in ROADMAP §3
- [ ] 7.2 `AGENTS.md`, `apps/mctl/AGENTS.md`, `packages/contracts/AGENTS.md`, `packages/core/AGENTS.md`,
  `docs/README.md`, `docs/architecture/constraints.md` (enforcement), `CONTRIBUTING.md`, `QUICKSTART.md`
- [ ] 7.3 The purpose of `openspec/specs/hub-api/spec.md`: there is a hub now

## 8. The hub in an installed version

- [ ] 8.1 The installer copies both bundles and runs `--check` before the switch. A hub that does not load leaves
  everything as it was
- [ ] 8.2 `mctl hub start --after-switch` and `hub-resume`, with a test for each row of the table in decision 7
- [ ] 8.3 `after-switch.js` calls it. A fault of the hub does not keep Chrome from being refreshed, and the other way
  round
- [ ] 8.4 The hub follows `current.json`: twice in a row, a file that cannot be read, a version without a hub

## 9. The installed hub, end to end

- [ ] 9.1 `smoke-install`: an update, a rollback, a killed hub, a development hub next to it, a version without a hub
  and forward again
- [ ] 9.2 A rollback to the real v0.4.0 on Linux, by hand, with the output in the pull request
- [ ] 9.3 ADR-0016: a dated note on how the hub follows a switch

## 10. Finish

- [ ] 10.1 `CHANGELOG.md`
- [ ] 10.2 `pnpm audit`, `pnpm format` and every step of `pnpm verify`. The time of CI before and after, in the pull
  request

## Workflow follow-up

- Archive the change on the branch, with the specs synced.
- Tell the orchestrator what B-108, B-110, B-114, B-115, B-202 and B-302 get from `design.md`.
