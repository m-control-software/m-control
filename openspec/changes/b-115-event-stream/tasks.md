# Tasks

**Nothing here starts before the owner's yes to this proposal.** A test comes first in each group, and is seen failing.
Read "What the implementer calls" in `design.md` first: it was tried against `main` at 29aeb94.

## 1. The contract, version 3

- [ ] 1.1 `StreamHello` (strict), `KnownDevice`, the topic `devices` with the scope `admin`, `devices` in
  `StreamSnapshot`, `changed` for devices, `STREAM` with the path and the close codes. The union of messages in two
  steps, by `type` and then by `topic` (design, decision 8)
- [ ] 1.2 Valid and invalid samples for each, and one message of each kind through the union
- [ ] 1.3 The test that lists every topic with its scope names two. Raise `CONTRACT_VERSION`, run `pnpm contracts`

## 2. Who sees what (`apps/hub/src/domain/`)

- [ ] 2.1 `viewOf()`: the tables of decision 4, one test for each row
- [ ] 2.2 The ring and what one change means for one device: the table of decision 3
- [ ] 2.3 The model of decision 3 as a unit test with fixed seeds: no wrong board, no needless message

## 3. The stream

- [ ] 3.1 The board in memory with the default `local-only`, and `app/stream.ts`: `start`, snapshot or resume, then
  changes. Without WebSocket, with a cursor of the test
- [ ] 3.2 The sealed cursor: of another key, damaged, made up, too old
- [ ] 3.3 `Devices` lists its devices as `KnownDevice` and gives that shape to `onSignIn`. Words of a newer hub in
  `devices.json` as in the design
- [ ] 3.4 Add `ws` 8.23.4 and `@types/ws` to `apps/hub`. Quote `pnpm audit` in the handoff
- [ ] 3.5 `startServer` with the WebSocket server and the adapter's own environment; the stream in `createApi`, let in
  by the gate. Over a real port: every scenario of "The stream is a WebSocket…" and "A client says who it is…", the
  refusals over a raw socket
- [ ] 3.6 Change the test of B-114 for a refused upgrade: the hub closes the connection now
- [ ] 3.7 The limits: 4 kB, the number of streams, a client that does not read
- [ ] 3.8 A browser that signs in reaches every stream with `admin`, and a screen that connects later
- [ ] 3.9 The stop: streams first, with 1001, within the five seconds, with a client that does not answer
- [ ] 3.10 With a real hub: a lost connection resumes and misses nothing; a restart gives a snapshot; no file of the
  state folder holds a change or a cursor
- [ ] 3.11 `--check` still passes, opens no port and touches no file

## 4. Documents and the handoff

- [ ] 4.1 A note in ADR-0015; ROADMAP §3; `apps/hub/AGENTS.md`; `packages/contracts/AGENTS.md`; `CHANGELOG.md`
- [ ] 4.2 `pnpm verify` step by step, three full runs of CI on the last commit, and the seconds that the new tests add
  on Windows
