# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task, and its traps.

## 1. The trap

- [x] 1.1 `Devices`: the list in memory changes only by one change applied to what is there. The test first: a removal
  while a sign-in is being saved (design, decision 3)

## 2. The contract

- [x] 2.1 `DeviceGone`, `gone` as a union by `topic`, `CONTRACT_VERSION` 7, a sample; `pnpm contracts`
- [x] 2.2 `Board.removeDevice()`; the comment of `newsFor()`; tests in `changes.test.ts`, `stream.test.ts` and
  `stream-model.test.ts` (a device that goes is one more random step)
- [x] 2.3 The page: `apply()` drops by `topic`

## 3. The hub

- [x] 3.1 `Devices.remove()`, the fault of a write that failed, the next try every minute and at a stop; the command line
  is refused
- [x] 3.2 `StreamSockets`: the device of a connection, `endDevice()`, how many are open
- [x] 3.3 `lastSeenAt`; noted at the beginning of a stream and every hour; `devices-file.ts` writes one after the other
- [x] 3.4 The commands `devices` and `remove-device` of the channel, with the answer after the write; `compose()` puts the
  steps of a removal in their order; the log and the audit
- [x] 3.5 `check.ts` tries a removal on its board

## 4. mctl

- [x] 4.1 `askHubForDevices()` and `removeHubDevice()` in core, each after a `status`
- [x] 4.2 `mctl hub devices`: the table, every message of the design, `--demo`, the usage text
- [x] 4.3 `remove` with one id and with several: all looked up first, the beginning of an id, the exit codes

## 5. The page

- [x] 5.1 The words for a credential that the hub does not know
- [x] 5.2 The id in "signed in since"

## 6. Whole processes

- [x] 6.1 `test/hub-devices.int.test.ts`: every scenario of the specs `hub` and `cli` that needs a process, the hellos
  that race a removal, the file that cannot be replaced, and a file with the new field as an older hub reads it
- [x] 6.2 `scripts/smoke.mjs`: sign in, list, remove, list, with the bundles; `scripts/smoke-page.mjs`: a page whose
  browser is removed, and another one that counts one less

## 7. Documents

- [x] 7.1 `QUICKSTART.md`, `README.md`, `apps/hub/AGENTS.md` (the rule of 1.1, and that an action which waits asks again
  who it is for), `apps/mctl/AGENTS.md`, `CHANGELOG.md`
- [x] 7.2 Every step of `pnpm verify`; archive the change with its specs synced
