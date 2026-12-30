# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task, and its traps. If
the owner answers a question otherwise than advised, the proposal, the design and the deltas are updated first; what
falls away then is named at each task.

## 1. The contract

- [ ] 1.1 `DeviceGone`, `gone` as a union by `topic`, `CONTRACT_VERSION` 7, a sample; `pnpm contracts`
- [ ] 1.2 `Board.removeDevice()`; the comment of `newsFor()`; tests in `changes.test.ts`, `stream.test.ts` and
  `stream-model.test.ts` (a device that goes is one more random step)
- [ ] 1.3 The page: `apply()` drops by `topic`

## 2. The hub

- [ ] 2.1 `Devices`: the list in memory changes only by one change applied to what is there. The test first: a removal
  while a sign-in is being saved (design, decision 3)
- [ ] 2.2 `Devices.remove()`, the fault of a write that failed, the next try every minute; the command line is refused
- [ ] 2.3 `StreamSockets`: the device of a connection, `endDevice()`, how many are open
- [ ] 2.4 `lastSeenAt` and `seenSince`; noted at the beginning of a stream and every hour (falls away with 1 a)
- [ ] 2.5 `domain/unused.ts`, with a test for each of its three cases (falls away with 2 a or c)
- [ ] 2.6 The commands `devices` and `remove-device` of the channel, with the answer after the write; `hub.ts` puts the
  steps of a removal in their order; the log and the audit
- [ ] 2.7 `check.ts` tries a removal on its board

## 3. mctl

- [ ] 3.1 `askHubForDevices()` and `removeHubDevice()` in core, each after a `status`
- [ ] 3.2 `mctl hub devices`: the table, every message of the design, `--demo`, the usage text
- [ ] 3.3 `remove <id>` and `remove --unused`: the beginning of an id, the exit codes

## 4. The page

- [ ] 4.1 The words for a credential that the hub does not know (with 3 b: a close code and a state instead)
- [ ] 4.2 The id in "signed in since" (falls away with 1 a)

## 5. Whole processes

- [ ] 5.1 `test/hub-devices.int.test.ts`: every scenario of the specs `hub` and `cli` that needs a process, the hellos
  that race a removal, the file that cannot be replaced, and a file with the new fields read by a hub that does not
  know them
- [ ] 5.2 `scripts/smoke.mjs`: sign in, list, remove, list, with the bundles

## 6. Documents

- [ ] 6.1 `QUICKSTART.md`, `apps/hub/AGENTS.md` (the rule of 2.1, and that an action which waits asks again who it is
  for), `apps/mctl/AGENTS.md`, `CHANGELOG.md`
- [ ] 6.2 `pnpm verify`; archive the change with its specs synced
