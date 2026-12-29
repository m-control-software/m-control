# Tasks

A test comes first in each group, and is seen failing. Nothing here is started before the owner has answered the
questions in `proposal.md`. Group 4 exists only with answer 2a.

## 1. The hub proves itself

- [ ] 1.1 `test/hub-sandbox.ts`: a program of the same account that takes the channel, the lock and the name of a
  process, and answers without a proof, with a made-up one, as an old hub, or not at all
- [ ] 1.2 The hub makes a proof, writes it into the record and sends it with every answer, also a refusal. The record
  is written only by the hub that gets the channel, and removed by one that does not
- [ ] 1.3 The hub writes its record again when it is gone or changed, and not while it stops
- [ ] 1.4 The proof is in no log, no HTTP answer and no output; `core` takes it out of what it hands on

## 2. mctl believes only the proof

- [ ] 2.1 `core`: an answer counts by the record read before or after it; a second of doubt, then "foreign"
- [ ] 2.2 `core`: a program that only holds the names is told from a hub of the user that hangs: by the holder of the
  lock on Linux, by the record and its process on Windows
- [ ] 2.3 `core`: a secret is asked for only after `status` was proven in the same call
- [ ] 2.4 `status`, `start` and `stop` with the text of `design.md`, decision 4; the process that the program names is
  alive afterwards, and it was never sent `stop`
- [ ] 2.5 A hub that starts and stops while `status` is asked many times is never called foreign

## 3. Which process is ended by force

- [ ] 3.1 Only the id of the record. On Linux by the holder of the lock, and the name of the process is not asked
- [ ] 3.2 Linux: the old record with a process id that was given out again (the case tried in `design.md`)

## 4. A hub from before the proof

- [ ] 4.1 A small program that behaves as the old hub: shown with the note, stopped, never asked for a secret
- [ ] 4.2 An answer without a proof does not count with a record that has one, with none, or with another process id

## 5. An install and a rollback

- [ ] 5.1 `test/hub-switch.int.test.ts`: another program has the names; an old hub is replaced
- [ ] 5.2 The existing tests that expect the old text of a refusal

## 6. With a second Windows user, once

- [ ] 6.1 A temporary workflow as in B-114, with the three cases of #49. Its output goes into the pull request, and the
  workflow is removed on the same branch

## 7. Documents

- [ ] 7.1 `README.md`: a state folder outside of the home
- [ ] 7.2 A dated note in ADR-0015
- [ ] 7.3 `packages/core/AGENTS.md` and `apps/hub/AGENTS.md`: the proof is never printed or logged
- [ ] 7.4 `CHANGELOG.md`
