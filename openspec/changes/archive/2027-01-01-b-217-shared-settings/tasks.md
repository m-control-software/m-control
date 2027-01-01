# Tasks

A test comes first in each task, and is seen failing. `design.md` has the decision behind each task, and the delta specs
the scenarios: a test for each. The page is built with the advice of the question for the owner (a). Run a step with
`pnpm verify --only=<step>`. What needs Windows or a device is in the design and goes into the HANDOFF.

## 0. The proposal

- [x] 0.1 The design, the delta specs, the tasks and the proposal say what the attack of the second model decided

## 1. The contract

- [x] 1.1 `packages/contracts/src/settings.ts`: `SharedSettings`, `SettingsChange`, `SETTING_DEFAULTS`; exported from
      `index.ts`. Samples in `test/samples.ts`, valid and not: 0, 1440 and 7.5 for the alert limit, 1441 for the
      takeover limit, an unknown field in a change, a change with no setting. Verify:
      `pnpm vitest run packages/contracts`
- [x] 1.2 `TOPICS.settings`, `ROUTES.changeSettings`, `settings` in `StreamSnapshot`, `SettingsChanged` in the list of
      `changed` by `topic`. Tests in `shapes.test.ts`: a `changed` of `settings` without a limit and a `gone` of
      `settings` are refused; the public routes are still two
- [x] 1.3 `CONTRACT_VERSION` 8, `pnpm contracts`. **Look at `openapi.json`:** if it cannot say an optional field of a
      body, the two fields become `nullable()` with `null` for "leave it", and the design and the delta say so. Verify:
      `pnpm vitest run packages/contracts test/contracts`

## 2. The store

- [x] 2.1 The third migration (`settings`, `audit.subject`), `onlyAdds`. Tests in `store-migrations.test.ts`: it only
      adds. In `store.test.ts`: a store of layout 2 gets it and keeps its records, and an older hub goes on with it
- [x] 2.2 `adapters/store/settings.ts`: reads the rows of the names it is given, writes some in one transaction, names
      its columns. In `Store`, `MemoryStore`, `partsOf()` and `tryStore()`. Tests in `store.test.ts`: it is there after
      the store is closed and opened; an unknown row is still there after a write; a write that fails changes no row
- [x] 2.3 `subject` in `insertRecord()` and in `begin()` of the action log. Test: the record has it before `finish()`

## 3. The settings in the hub

- [x] 3.1 `app/settings.ts`: the defaults; what a start makes of the rows (the table of "The store" in the design, a
      test for each row, with the line of the log); `change()`: one field at a time, both, none; every
      change writes both limits as they are after it; crossing is `Refused` and writes nothing; a write that throws
      leaves the board as it was. A restart after each case of "A change writes both limits" in the design. Verify:
      `pnpm vitest run apps/hub/test/settings.test.ts`
- [x] 3.2 `Entities.settings` and its amount in `domain/view.ts`; `putSettings()` in `app/board.ts`; the snapshot in
      `app/stream.ts`. Tests in `view.test.ts`, `stream.test.ts`: the snapshot has them, `null` without `status`; a
      change reaches every stream once, also its sender; one that changes nothing sends nothing; a client that comes
      back gets what it missed. `stream-model.test.ts` gets the step "change a limit"
- [x] 3.3 The subject of an action: `api.ts` takes the names of the fields of the checked body, without the key, in the
      order of the schema of the route. `Actions.run()` hands it to `begin()`. Tests in `actions.test.ts`: the names and
      no value, whatever the order in the request; empty for a body with nothing but its key
- [x] 3.4 The handler `changeSettings` in `index.ts`; `hub.ts` reads the settings after the store is open and puts them
      on the board before the server listens; `compose.ts` and `handlersOf` as they need. Tests in `settings.test.ts`,
      through the real API and the real SQL: every scenario of "An action changes the settings field by field" and "The alert limit stays below the takeover limit";
      the command line gets 403, and neither the store nor the audit has anything of it
- [x] 3.5 `check.ts`: the three lines of the design. Tests in `check.test.ts`: it passes; it fails without the route
- [x] 3.6 A real process, in `test/hub-store.int.test.ts`: a changed limit is there after a stop and a start, and after
      a kill; the audit names the limit and not its value; a demo hub and a real hub of one home do not share it.
      Verify: `pnpm vitest run test/hub-store.int.test.ts`

## 4. The page hears and asks

- [x] 4.1 `src/hub/board.ts`: `settings` in the board, from a snapshot and from `changed`. `Hub.settings`. `fake-hub.ts`
      gets the topic and the route. Tests in `board.test.ts`, `hub.test.ts`; `hub-model.test.ts` gets the step "another
      screen changes a limit"
- [x] 4.2 The request, next to `sign-in.ts`, and `Hub.changeSettings()`: the five outcomes (`ok`, `crossed`,
      `not-signed-in`, `failed`, `no-answer`), the credential in
      `Authorization`, a new key for each call, the limit of two seconds. Tests with a fake `fetch` for each outcome
- [x] 4.3 The wait bars: `tileWords()` gets the limits and gives the part and the place of the mark; `Tile` sets the mark
      on its bar; the limits are an input of the tile, from `Board`; `WAIT_LIMITS` where there is no hub. Tests in `tile-words.test.ts` and `tiles.test.ts` with 10 and 30
      and with 20 and 60; a test that holds `WAIT_LIMITS` equal to `SETTING_DEFAULTS`

## 5. The section

- [x] 5.1 The stepper: its ends, `aria-disabled` and the focus that stays, the names for a screen reader, a value that
      is not on a step. Test first, in `apps/dashboard/test`
- [x] 5.2 The service of the section: the wish is shown at once, one request at a time for the whole section, the last
      wishes of both limits go next, what waited is dropped after a refusal, a fault or no answer, and every state of "What it says, state by state" with its sentence from `src/hub/words.ts`
- [x] 5.3 The page of the section, its route and place, its line in `sections.ts` as the first one, and "Settings"
      opens it. Appearance gets an address constant of its own. The tests of B-111 that expect Appearance there are changed,
      not removed. The notice of a replaced
      store says that the limits are 10 and 30 again
- [x] 5.4 The styles, from the tokens only: the rows as wide as one column, a row that wraps, a value that does not
      move its buttons, the dimmed rows. Verify: `pnpm verify --only=raw-values`
- [x] 5.5 `pnpm build`, then `pnpm ui:shot --place=settings/alerts` and `--scene=every-status`: look at the pictures
      next to `docs/design/images/strip-settings-alerts.png`, dark and light. What differs is repaired or named in the
      HANDOFF. The pictures go into the pull request for the owner

## 6. The checks of the built page

- [x] 6.1 The kitchen sink: a stage for the section in each state, with "120 min". A row that wraps
      is in the narrow windows of `smoke-page`. Verify: `pnpm look`
- [x] 6.2 `scripts/smoke-page-settings.mjs`: `alerts` in the list of the sections. `scripts/smoke-page-limits.mjs`, with
      the demo hub, whose sessions wait: a limit by touch, by mouse and by
      the keyboard; a second browser follows within a second; the hub is stopped and the rows are dimmed, and work
      again after a start with the value kept. Its cost in seconds, on Ubuntu, goes into the commit message. Verify:
      `node scripts/smoke-page.mjs`
- [x] 6.3 The branch of B-134 and `main` with B-109 are merged, and the seams of "Where it meets B-134 and B-109" are
      repaired

## 7. Documents

- [x] 7.1 `docs/design/README.md` ("Settings": built with B-217, and what differs from the mockup), `CHANGELOG.md`
- [x] 7.2 `apps/hub/AGENTS.md` (the audit has a subject and how an action gives it; the settings and where they are
      read; a setting is a row, not a column), `packages/contracts/AGENTS.md` (the new table; `optional()` in a body),
      `apps/dashboard/AGENTS.md` (`Hub` asks for a change; a section that asks the hub)
- [x] 7.3 The specs are synced and the change is archived, on the branch
