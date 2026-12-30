# Design

For whoever builds this from this file alone. B-106 is assumed merged (contract 6, `--demo`, a request on the channel
that is an object). **[tried]** ran as a prototype with real processes on Linux (last section), **[read]** is from the
code, **[reasoned]** is neither. The questions of the proposal are assumed answered as advised: 1 b, 2 b, 3 a, 4 a.

## What mctl prints
```
$ mctl hub devices
Signed in to the hub at http://127.0.0.1:29640

  ID        WHAT          ADDED       LAST HERE          NOW
  3f9a1c2e  browser       2026-12-12  today              2 pages open
  77b0e4d1  browser       2026-12-28  2026-12-28         -
  c41d9a07  browser       2026-12-30  never              -             unused
  0d2e6f5b  browser       2026-11-02  before 2026-12-30  -
  5e11b9aa  other         2026-12-20  2026-12-21         -
  b61ea481  command line  2026-11-02  -                  this command  cannot be removed

Sign one out:      mctl hub devices remove <id>
Sign out 1 unused: mctl hub devices remove --unused
```

"before 2026-12-30": the entry is older than this version, which notes it since that day. With question 1 a there is
no LAST HERE and no "unused". The other answers:

```
$ mctl hub devices remove 3f9a
OK 3f9a1c2e is signed out (browser, added 2026-12-12). Its 2 open pages were closed.
$ mctl hub devices remove 7
2 devices begin with "7": 77b0e4d1, 7c02aa10. Nothing was removed. Give four characters or more of one id.
$ mctl hub devices remove b61e
b61ea481 is the command line itself. It cannot be removed: its credential is in no file, and ends with the hub.
$ mctl hub devices remove --unused
OK 1 device is signed out: c41d9a07 (browser, added 2026-12-30, never here).
$ mctl hub devices remove 77b0          # question 4 a, when the file cannot be written
77b0e4d1 is signed out now, but the list of devices could not be written (ENOSPC).
If the hub stops before that works, this browser is known again. The hub tries again every minute.
Look with: mctl hub devices
```

Exit code 1 for the last one and for whatever removed nothing; `--unused` with nothing to remove says so, with 0. While
a removal is not written, the list ends with "1 removal is not written yet (ENOSPC). The hub tries again every
minute." No hub: "No hub runs, so nobody is signed in to anything. Start it with: mctl hub start". An older hub:
`OLDER_HUB`, with "cannot list or remove devices". No answer: "The hub did not answer, so it is not known whether <id>
was removed. Look with: mctl hub devices". All through `say()` and `fail()`, which add `--demo`.

## Decisions
### 1. The contract: `gone` for `devices`, version 7
`DeviceGone` is `SessionGone` with `topic: 'devices'`, and `gone` becomes a union by `topic`, as `changed` is [tried].
`newsFor()` makes the message already and failed at the schema, so only its comment goes. `Board.removeDevice()` is
`removeSession()` for the other topic. A client that resumes gets a missed `gone` from the ring; `wasPulledBack()`
needs no case, because a device is seen whole or not at all [read]. In the page, `apply()` drops by `topic`.
`KnownDevice` does not change.

### 2. The local channel: two commands
| Request | Answer |
|---|---|
| `{command:'devices'}` | `{devices:[{id, client, createdAt, lastSeenAt, open, removable, unused}], seenSince, notWritten}` |
| `{command:'remove-device', id, onlyUnused?}` | `{removed: id, streams, written: true}` or `{removed: id, streams, written: false, fault}` |

`client` is `cli`, `browser` or `other` and `createdAt` a time or null, both through `describe()` of today, so no text
of the file reaches a terminal. `lastSeenAt` is a time, `null` (never) or left out (from before `seenSince`).
`notWritten` is null or the code of the fault. A refusal is `{error}`: `NOT_RUNNING`, `NO_SUCH_DEVICE`,
`IS_THE_COMMAND_LINE`, `IN_USE` (with `onlyUnused`, when it is not unused any more), and `UNKNOWN_COMMAND` from an
older hub [tried]. `id` is a whole id: `mctl` gets the list, finds the one line that begins with what was given, and
sends that. `--unused` sends one request for each marked line, with `onlyUnused`. The list has **every entry of the
file**, also one that `known()` leaves out.

`packages/core/src/hub-channel.ts` gets `askHubForDevices()` and `removeHubDevice()`, built like `showDemo()`: `status`
first, so only a proven hub sees the command, and the answer is checked by hand (`mctl` loads no zod). With `--demo`
and a hub that is no demo, `mctl` leaves it alone (`isNoDemo()`). **A trap of `channel.ts`** [tried]: `serve()` answers
in the same step today. `remove-device` answers after the write, so it clears the two-second timer first; `mctl` waits
five seconds, because `whenFree()` can try for 1.6.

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
`Devices` keeps the fault of a write that failed, writes again with every later change and once a minute while it is
set. With 4 b, step 6 moves before step 2; the rule below holds either way.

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
`lastSeenAt` on an entry: a new one gets `null`, and an entry from before has none. `seenSince` at the top of the file:
set when it is missing, written with the next write. Both are additions to `formatVersion` 1, and
`devices-file.ts` says so at its top. An older hub keeps both and updates neither [tried]; after a rollback of a month,
"last here" is a month too old, and `--unused` would sign such a browser out. It signs in again with `mctl hub open`.
Noted when a stream of the device begins, and once an hour (the timer of `cleaning.ts`) for every device that has one
open; in both cases only when what is stored is older than an hour. So a kiosk that stays connected for weeks is
"today", and a stop writes nothing, which its five seconds could not afford. One write is the whole file with a sync:
6 ms here, with the rest of the removal [tried]. A write that fails is logged and has no other effect. A hook (B-202)
has no stream: that item notes it at the gate.

**Unused** is decided in one function of the hub's `domain/`, and `mctl` only shows it: no stream open, not the command
line, and `lastSeenAt` older than 30 days; or `null` and added more than an hour ago; or missing and `seenSince` older
than 30 days.

### 5. The page
- `gone` on `devices` takes the device out of the board, so the count of `boardWords()` goes down.
- `wordsFor()`, `not-signed-in` with `wasBefore`: "…but the hub does not know it now: it was removed with
  `mctl hub devices`, or the hub lost its list of devices. `mctl hub status` says whether it lost it." Nothing else
  changes: after 4401 twice the page stays outside, keeps its credential and tries it every minute [read]. That stays
  right, because it cannot tell a removal from a list that was not opened.
- `live` gets the id of `Kept.device`, and says: "This browser is signed in since 12 December, as 3f9a1c2e." The first
  eight characters, as in the list. A value in the storage that is no id is left out, like a date that is none.

## Files
`packages/contracts/src/stream.ts`, `version.ts`, `test/samples.ts`; `packages/core/src/hub-channel.ts`; in `apps/hub/src`
`app/devices.ts`, `app/board.ts`, `app/audit.ts`, `domain/changes.ts`, a new `domain/unused.ts`, `adapters/stream-ws.ts`,
`adapters/channel.ts`, `adapters/devices-file.ts` (its comment), `compose.ts`, `hub.ts`, `check.ts`;
`apps/mctl/src/commands/hub.ts` and a new `hub-devices.ts`; `apps/dashboard/src/hub/board.ts`, `words.ts`, `hub.ts`.

## What was tried
A throwaway copy of `main` with 130 lines for decisions 1 to 4 (not the unused rule, `mctl` or the page), built as the
real bundle and driven by a script with Node's WebSocket and the channel: three browsers, a removal with streams open,
the races of the table, a folder in the place of `devices.new.json`, then the built hub of `main` as the older one on
the same folder, then a copy of the file put back. Linux only. **Between versions:** an older hub that starts on the
file does not find the entry, refuses the credential and keeps the two new fields [tried]. A copy of the file from
before a removal that is put back brings the device back [tried]: not prevented, see the proposal. **Least sure:**
Nothing ran on **Windows**: there the write waits while a scanner holds the file, so the five seconds and the message
for a file that cannot be written need a look. **30 days** and **the hour** are guesses, and each is one constant.
