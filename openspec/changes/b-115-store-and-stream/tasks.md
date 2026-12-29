# Tasks

**Nothing here starts before the owner has answered the five questions in `design.md`.** The tasks are written for the
advice there: three parts, each a pull request of its own. With answer (a) to question 1, parts 2 and 3 move into two
changes of their own, with their requirements, and this change keeps part 1.

A test comes first in each group, and is seen failing. Each part is built on `main` after B-114 is merged: read its code
first, and go through "What depends on B-114" in the design.

Which requirement belongs to which part:

| Part | `hub-api` | `hub` | `installation`, `cli` |
|------|-----------|-------|-----------------------|
| 1 | Everything about the stream, and the modified requirement | "A stop ends every stream", "Every start of the hub begins a new history of changes" | |
| 2 | | The five about the store, and "The hub records which device was added and removed" | All three |
| 3 | The three about actions | "Every action that ran is in the audit once" | |

## 1. Part 1: the contract, version 3

- [ ] 1.1 Try first whether zod and the generator of the schema file accept a union of messages with two kinds of
  `changed` and of `gone`. If not, say so before going on
- [ ] 1.2 `StreamHello` (strict), `KnownDevice`, the topic `devices` with the scope `admin`, `devices` in
  `StreamSnapshot`, `changed` and `gone` for devices, `STREAM` with the path and `STREAM_CLOSE`. Valid and invalid
  samples for each
- [ ] 1.3 The test that lists every topic with its scope names two. Raise `CONTRACT_VERSION`, run `pnpm contracts`

## 2. Part 1: who sees what (`apps/hub/src/domain/`)

- [ ] 2.1 `viewOf()`: the tables of decision 6, one test for each row, and the default `local-only`
- [ ] 2.2 The ring and what one change means for one device: the table of decision 5
- [ ] 2.3 The model of decision 5 as a unit test with fixed seeds: no wrong board, no needless message

## 3. Part 1: the stream

- [ ] 3.1 The board in memory, and `app/stream.ts`: `start`, snapshot or resume, then changes. Without WebSocket, with
  a clock and a cursor of the test
- [ ] 3.2 The sealed cursor: of another key, damaged, made up, too old
- [ ] 3.3 Add `ws` 8.23.4 and `@types/ws` to `apps/hub`. Quote `pnpm audit` in the handoff
- [ ] 3.4 `adapters/stream-ws.ts` over a real port: every scenario of "The stream is a WebSocket…", "A client says who
  it is…" and "A stream has limits". The refusals at the upgrade over a raw socket, with two `Host` lines and a whole
  address as the target among them
- [ ] 3.5 A refused upgrade is answered and closed: the test fails when a second listener for upgrades is added
- [ ] 3.6 A device that is added reaches every stream with `admin`; a removed device loses its stream
- [ ] 3.7 The stop: streams first, within the five seconds, with a client that does not answer
- [ ] 3.8 With a real hub: a lost connection resumes and misses nothing; a restart gives a snapshot; no file of the
  state folder holds a change or a cursor
- [ ] 3.9 `--check` builds the stream part and still opens no port

## 4. Part 2: the store

- [ ] 4.1 Find out which Node the daily machine has, and whether `engines` can say `>=24.15` (decision 1)
- [ ] 4.2 The interfaces in `app/`, and `adapters/store/` with `node:sqlite`: open, the settings of decision 1, close.
  `pnpm boundaries` allows `node:sqlite` there and nowhere else in the hub
- [ ] 4.3 Migrations: from nothing and from each older layout, in one transaction; one that fails leaves everything as
  it was; the copy before, and only the two newest are kept
- [ ] 4.4 The test for "adding only", by comparing the tables before and after each migration
- [ ] 4.5 The cases of a start (decision 3): newer and usable, newer and not usable, damaged in each of the ways that
  were tried, locked by another program. The answer to question 4 decides the damaged case
- [ ] 4.6 The audit, with the records for a device that is added and removed. No credential or code in any file
- [ ] 4.7 The order of a start and of a stop in `hub.ts`. With a real hub: killed while it writes and started again;
  after a stop the state folder can be deleted
- [ ] 4.8 `--check` with a store in memory. A version whose migration fails on an empty store is not switched to
- [ ] 4.9 The installer and `mctl rollback` with a hub that fails because of its store, and back and forward over a
  store with a newer layout. The answer to question 2 decides how much of this is code
- [ ] 4.10 `mctl hub status`: the line for a replaced store and for a newer layout

## 5. Part 3: actions

- [ ] 5.1 A migration that adds the table of keys, and passes the test for "adding only"
- [ ] 5.2 In `adapters/api.ts`, after the gate and the check of the body: the five cases of decision 8, with routes of
  the tests. Two requests at the same moment
- [ ] 5.3 A key belongs to a device; a refused request does not use it up; the order of fields does not matter
- [ ] 5.4 One record in the audit for each action that ran, none for a repeated or a refused one, and no content
- [ ] 5.5 Keys older than 24 hours go, at the start and once an hour, with a clock of the test
- [ ] 5.6 With a real hub: a stop in the middle of an action, a new start, and `OUTCOME_UNKNOWN`

## 6. Documents, with the part that they belong to

- [ ] 6.1 Part 1: a note in ADR-0015; ROADMAP §3; `apps/hub/AGENTS.md`; `packages/contracts/AGENTS.md`; `CHANGELOG.md`
- [ ] 6.2 Part 2: the ADR for D-09 and "Decided" in the register; a note in ADR-0016; the README on copying the store;
  `apps/hub/AGENTS.md` and `REVIEW.md` for migrations; `CHANGELOG.md`
- [ ] 6.3 Part 3: `apps/hub/AGENTS.md` and `REVIEW.md` for the answer of an action; `CHANGELOG.md`
- [ ] 6.4 Each part: `pnpm verify` step by step, three full runs of CI on the last commit, and the seconds that its
  tests add on Windows in the handoff
