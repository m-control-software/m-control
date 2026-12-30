# Design

**[tried]** ran as a prototype with real processes on Linux before this was built (last section), **[read]** is from the
code, **[reasoned]** is neither. The owner answered 1 b, 2 a (with several ids for `remove`), 3 a, 4 a.

## What mctl prints
```
$ mctl hub devices
Signed in to the hub at http://127.0.0.1:29640

  ID        WHAT          ADDED       LAST HERE   NOW
  3f9a1c2e  browser       2026-12-12  today       2 pages open
  77b0e4d1  browser       2026-12-28  2026-12-28  -
  c41d9a07  browser       2026-12-30  never       -
  0d2e6f5b  browser       2026-11-02  not known   -
  5e11b9aa  other         2026-12-20  2026-12-21  -
  b61ea481  command line  2026-11-02  -           this command, cannot be removed

To sign out one or more of them: mctl hub devices remove <id> [<id> ...]
```

"not known": the entry is from a version that noted nothing. The other answers:

```
$ mctl hub devices remove 3f9a 77b0
OK 3f9a1c2e is signed out (browser, added 2026-12-12). It had 2 pages open, and they say so now.
OK 77b0e4d1 is signed out (browser, added 2026-12-28).
$ mctl hub devices remove 7 c41d
"7" is too short. Give four characters of an id, or more.
Nothing was removed. Look with: mctl hub devices
$ mctl hub devices remove 77b0
2 devices begin with "77b0": 77b0e4d1-…, 77b0aa10-…. Give more of the id.
Nothing was removed. Look with: mctl hub devices
$ mctl hub devices remove b61e
b61ea481 is the command line itself. It cannot be removed: its credential is in no file, and ends with the hub.
Nothing was removed. Look with: mctl hub devices
$ mctl hub devices remove 77b0          # when the file cannot be written
77b0e4d1 is signed out now, but the list of devices could not be written (ENOSPC).
If the hub ends before that works, this device is known again. The hub tries again every minute.
Look with: mctl hub devices
```

Exit code 1 for whatever was not removed or not written. While a removal is not written, the list ends with "1 removal is
not on the disk yet (ENOSPC). The hub tries again every minute." No hub: it says so, and how to start one. An older hub:
it cannot list or remove devices, and how to replace it. No answer: "The hub did not answer, so it is not known whether
<id> was removed", and the ids after it are not tried. Everything goes through `say()` and `fail()`, which add `--demo`.

**Several ids:** `mctl` gets the list once and looks all of them up. Only when each one is clear does it send the first
removal. Then one request for each, because each has a fault of its own.

## Decisions
### 1. The contract: `gone` for `devices`, version 7
`DeviceGone` is `SessionGone` with `topic: 'devices'`, and `gone` becomes a union by `topic`, as `changed` is [tried].
`newsFor()` makes the message already and failed at the schema, so only its comment goes. `Board.removeDevice()` is
`removeSession()` for the other topic. A client that resumes gets a missed `gone` from the ring. `wasPulledBack()`
needs no case: for a device that was added and removed meanwhile, the client gets a snapshot, as for a session. In the page, `apply()` drops by `topic`.
`KnownDevice` does not change.

### 2. The local channel: two commands
| Request | Answer |
|---|---|
| `{command:'devices'}` | `{devices:[{id, client, createdAt, lastSeenAt, open, removable}], notWritten}` |
| `{command:'remove-device', id}` | `{removed: id, streams, written: true}` or `{removed: id, streams, written: false, fault}` |

`client` is `cli`, `browser` or `other` and `createdAt` a time or null, both through `describe()` of today, so no text
of the file reaches a terminal. `lastSeenAt` is a time, `null` (never) or left out (not known). `notWritten` is null, or
how many removals and the code of the fault. A refusal is `{error}`: `NOT_RUNNING`, `NO_SUCH_DEVICE`,
`IS_THE_COMMAND_LINE`, and `UNKNOWN_COMMAND` from an older hub [tried]. `id` is a whole id: `mctl` gets the list, finds
the one line that begins with what was given, and sends that. The list has **every entry of the file**, also one that
`known()` leaves out.

`packages/core/src/hub-channel.ts` gets `askHubForDevices()` and `removeHubDevice()`, built like `showDemo()`: `status`
first, so only a proven hub sees the command, and the answer is checked by hand (`mctl` loads no zod). With `--demo`
and a hub that is no demo, `mctl` leaves it alone (`isNoDemo()`). **A trap of `channel.ts`** [tried]: `serve()` answers
in the same step today. `remove-device` answers after the write, so it clears the two-second timer first. `mctl` waits
ten seconds: `whenFree()` can try for 1.6, and a sign-in and a note of "last here" can be waiting before it.

**The channel asks again** when a hub hangs up without an answer [read]. So a removal whose answer was lost can be sent
twice, and the second time there is no such device. `mctl` has just seen it in the list, so it says that the device is
out already, and not that it never was there. The exit code is 1: what became of the file is not known.

### 3. A removal, step by step
All of 1 to 4 in one step, without an `await` between them:

1. Find the entry. Refuse `client === 'cli'`, whatever else the entry says.
2. Take it out of the list in memory. From here `find()` refuses its credential, for a `hello` and for a request.
3. `StreamSockets.endDevice(id)` closes each of its streams with 4401. A `Connection` keeps the id of its device from
   `admit()` on, and loses it when it closes.
4. `board.removeDevice()`. **After 3,** so that the device itself gets no `gone`: it must not learn more than a
   credential that nobody knows (question 3 a).
5. The log (`device-removed`, with the id) and the audit: `kind: 'device-removed'`, with the device as it was. The
   column is a text, so the store needs no migration [read]. As for a sign-in, a record that cannot be written does not
   undo it. Who did it is not a field: only the local channel can.
6. Write the list, behind whatever is being written. Then answer.

**Memory first (question 4 a):** "at once" is then true also when the disk is not. The price is a second state:
`Devices` keeps which removals are not on the disk and the fault of the last write, and writes again with every later
change and once a minute. A stop gives them one more try, next to the requests that it lets end; without one it waits for
no write. Steps 2 to 5 are in `compose()`, so that `--check` tries the same.

**The hub writes from two places** [read]: `told()` of `devices-file.ts` writes too, when the server listens already, and
a browser that is back by then gets its "last here" noted. Two writes at once share `devices.new.json`. So the file
itself takes one after the other.

**The trap that the prototype found:** `add()` builds the new list, awaits the write and then sets
`this.list = next`. A removal that comes during that write is undone, in memory and with the next write on the disk,
after `mctl` was told "removed": **in 15 of 20 rounds** with a sign-in at the same moment [tried]. So: *the list in
memory changes only by applying one change to what is there now, never by assigning what was written,* and every write
writes the list of that moment. With that: 0 of 20. `devices.test.ts` gets it as a test with a slow `save`.

| | What happens | |
|---|---|---|
| A stream that is open | Closed with 4401, 5 ms after the command here | tried |
| A stream that says `hello` now, or later | `hello` is one step: refused, or begun and ended by step 3. 30 rounds of 40: 267 ended, 933 refused, 0 open | tried |
| A request that is being answered | Is answered. The gate ran before. Today only the sign-in takes time, and it has no device | read |
| An action that waits | None exists. The first that can wait (B-111, B-209) asks again who it is for: a line in `apps/hub/AGENTS.md` | reasoned |
| A sign-in that is being written | Its device is not in the list yet, so it cannot be named. It is added after, and stays | tried |
| The hub is killed before or during the write | The old file or the new one, never half (spec `hub`). `mctl` got no answer, and says so | read |
| The file cannot be written | Out for this run, in the file still, known again after a restart: exactly as `mctl` says | tried |

A refusal at `hello` writes nothing to the log [tried], so a removed page that asks every minute fills nothing.

### 4. When a device was last here
`lastSeenAt` on an entry: a new one gets `null`, and an entry from before has none, which is "not known". Nothing says
since when it is noted: an entry that an older hub adds after a rollback has none either, and "before this day" would be
wrong for it. It is an addition to `formatVersion` 1, and `devices-file.ts` says so at its top. An older hub keeps it and
does not update it [tried]; after a rollback of a month, "last here" is a month too old until the browser is back.
Noted when a stream of the device begins, and once an hour for every device that has one open; in both cases only when what
is stored is older than an hour, or from a clock that was ahead. So a kiosk that stays connected for weeks is "today", and a
stop writes nothing for it. One write is the whole file with a sync: 6 ms here, with the rest of the removal [tried]. All
that are due in one hour are one write. A write that fails is logged and has no other effect. A hook (B-202) has no
stream: that item notes it at the gate.

### 5. The page
- `gone` on `devices` takes the device out of the board, so the count of `boardWords()` goes down.
- `wordsFor()`, `not-signed-in` with `wasBefore`: "… but the hub does not know it now. It was removed with
  `mctl hub devices`, or the hub lost its list of devices: `mctl hub status` says whether it did." Nothing else
  changes: after 4401 twice the page stays outside, keeps its credential and tries it every minute [read]. That stays
  right, because it cannot tell a removal from a list that was not opened.
- `live` gets the id of `Kept.device`, and says: "This browser is signed in since 12 December, as 3f9a1c2e." The first
  eight characters, as in the list. A value in the storage that is no id is left out, like a date that is none.

## Files
`packages/contracts/src/stream.ts`, `version.ts`, `test/samples.ts`; `packages/core/src/hub-channel.ts`; in `apps/hub/src`
`app/devices.ts`, `app/board.ts`, `app/audit.ts`, `domain/changes.ts`, `adapters/stream-ws.ts`,
`adapters/channel.ts`, `adapters/devices-file.ts`, `compose.ts`, `hub.ts`, `check.ts`;
`apps/mctl/src/commands/hub.ts` and a new `hub-devices.ts`; `apps/dashboard/src/hub/board.ts`, `words.ts`, `hub.ts`.

## What was tried
**With what was built,** on Linux: the hub and the `mctl` of `main` before this change as the older ones on one state
folder, in both directions, and a disk that is really full, with the real minute. A removal by the new hub holds in the
older one, which keeps `lastSeenAt`; one that it adds is "not known" later. **Before that, the prototype:**
A throwaway copy of `main` with 130 lines for decisions 1 to 4 (not `mctl` or the page), built as the
real bundle and driven by a script with Node's WebSocket and the channel: three browsers, a removal with streams open,
the races of the table, a folder in the place of `devices.new.json`, then the built hub of `main` as the older one on
the same folder, then a copy of the file put back. Linux only. **Between versions:** an older hub that starts on the
file does not find the entry, refuses the credential and keeps the new field [tried]. A copy of the file from
before a removal that is put back brings the device back [tried]: not prevented, see the proposal. **Least sure:**
Nothing ran on **Windows**: there the write waits while a scanner holds the file, so the ten seconds and the message
for a file that cannot be written need a look. **The hour** is a guess, and one constant.
