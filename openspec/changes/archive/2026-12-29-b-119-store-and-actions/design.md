# Design

## Summary for the owner

- **Your answers of 2026-12-29 are built in,** and no question is left open here.
- **D-09: the store is one SQLite file, opened with `node:sqlite`.** That is part of Node, so no package and no native
  build. In the Node of this repository (24.24.0) it is a "release candidate" and prints no warning. Tried here: 40
  kills in the middle of writing left the file whole each time.
- **Very little is in the store:** the audit and, for about a day each, the keys of actions. Sessions are read again
  from their source at each start, devices stay in `devices.json`, settings come with B-111.
- **A change of the store's layout happens in full or not at all,** after a copy was made. So a failed update leaves the
  store exactly as the old hub left it, and going back always works.
- **A rollback keeps working:** the older hub goes on with the newer store while the newer version only added things.
  When it cannot, the message says in plain words what happened and gives the two ways on.
- **A damaged store is never silent.** The hub starts with an empty one and says so in four places: the command that
  started it, `mctl hub status`, the log, and every dashboard when it connects. The same now goes for a damaged list of
  devices, which B-114 told only in `mctl hub status`.
- **An action runs once.** Its key is on the disk before it runs, so a repeated request finds it, also after a crash.
- **Two parts became one item. It is still an M, at its upper edge,** and it is built and verified in two steps: the
  store first, then actions.

Words used below: the **store** is the file in which the hub keeps what has to survive a restart. A **migration** is a
change of the layout of that file that a newer version brings. A **key** is the idempotency key of an action: a random
id that the client makes once and sends again when it repeats the request.

## Context

[proposal.md](proposal.md) says why, and `specs/` what is true afterwards. Decided before and not repeated as a choice:
the five cases of an action that is sent again (B-113); devices and `hubId` stay in `devices.json`, and the hub never
writes `config.json` (B-114); the three answers of the owner on 2026-12-29 (B-119).

The measure: **quality before speed, but nothing that no item up to about B-209 needs.** One user, one machine today.

Much was tried on Linux, outside of the repository: see [What was tried](#what-was-tried). **What is said about Windows
is reasoning,** and [What only Windows can show](#what-only-windows-can-show) lists it.

## Goals / Non-Goals

**Goals:** "Done when" of B-119; a store that B-111, B-209 and B-405 can add a table to with one small migration; rules
for update and rollback that are fixed before the first migration exists.

**Non-Goals:** any setting (B-111); reading the audit in a command or a page; restoring a copy by a command; a copy on
a schedule; protection against a process of the same user (B-114, decision 1).

## Decisions

### 1. The store: `node:sqlite`, in one file (D-09)

**What `node:sqlite` is in the Node that we use**

| Question | Answer | How it is known |
|----------|--------|-----------------|
| Is it still experimental? | It is "1.2 – Release candidate" since Node 24.15.0. Before that it was "experimental", and since 22.13 it needs no flag | Read: the API description of Node 24 |
| Does it print a warning? | **No** in 24.24.0. **Yes** in 22.24.0: `ExperimentalWarning: SQLite is an experimental feature` | Tried in both |
| Which SQLite is in it? | 3.54.1 | Tried |
| Is it synchronous? | Yes. While a statement runs, the hub answers nobody. One write of an audit row took 0.06 ms here. One transaction of 2,000,000 rows took 0.8 s, and a health request waited 0.8 s | Tried |
| Does it survive a kill? | 40 kills at random moments while it wrote: the file was whole each time, and no half-written pair of rows was found | Tried, on Linux |
| Does it survive a power loss? | SQLite is built for it, with `synchronous=FULL`. It depends on a disk that does not lie about what it has written | Read. Cannot be tried here |
| Does the hub stay one file? | Yes. The bundler leaves `require("node:sqlite")` as it is | Tried |

**`engines` says `>=24`, and that also allows Node 24.0 to 24.14,** where it is still experimental and most likely
prints the warning. The trial of the installer (decision 4) proves on the real machine that the store works with the
Node that is there, before the switch. A warning would go to `logs/hub.stderr.log` and break nothing. Raising `engines`
to `>=24.15` is cleaner, but it changes what every machine needs for the whole repository. The first task finds out
which Node the daily machine has, and raises `engines` only if that costs nothing there.

**Compared with the other ways**

| | **`node:sqlite` (chosen)** | `better-sqlite3` | SQLite built as WebAssembly | Plain files (JSON, lines) |
|---|---|---|---|---|
| Install | Nothing | A native program, built or downloaded by an install script. The rules of this repository forbid both without a named exception | A package without scripts | Nothing |
| The hub stays one file | Yes | No: a `.node` file next to it | No: a `.wasm` file next to it, or a larger bundle | Yes |
| Several changes in one step | Yes | Yes | Yes | No. Each file is replaced by a rename, and two files cannot change together |
| A change of the layout | One mechanism for every later item | The same | The same | A new set of rules per file, as B-114 wrote for `devices.json` |
| Maturity | Release candidate. The file format is SQLite's own and 20 years stable | Used widely for years | Varies. Durable writes to a real file are the weak spot | Our own code |

Plain files would be enough for this item alone. They stop being enough with B-209 (what was acknowledged or snoozed)
and B-405 (todos that must never be lost), and each of those would bring a file format with its own rules for a crash,
a rename on Windows and two versions.

**The exit, if `node:sqlite` disappoints.** The code that knows SQLite is one folder, `apps/hub/src/adapters/store/`,
behind interfaces that the rest of the hub uses. The file is an ordinary SQLite file. So another driver can open the
same file, and no data has to move: first SQLite as WebAssembly, which needs no exception from the rules, then
`better-sqlite3` with a named exception.

**How the file is opened**

| Setting | Value | Why |
|---------|-------|-----|
| Journal | `WAL` | One `fsync` per change instead of two or three. After a clean stop there is one file again (tried). The other mode, `DELETE`, works too and can be chosen later without a migration |
| `synchronous` | `FULL` | A change is on the disk before the hub goes on. The key of an action has to be there before the action runs. With `NORMAL` a power loss could lose the last changes |
| Waiting for a lock | 1 second | Only the hub writes. A tool of the owner that looks into the file does not block it in this mode. A program that does hold it gets one second, then the request fails with `INTERNAL` and nothing ran |
| Foreign keys | On, which is the default of `node:sqlite` (tried) | |
| Tables | `STRICT` | A text can never end up in a number column |

**What this means for the event loop.** Every write is one small statement at the speed of a person who taps a button.
Two rules for later items, in `apps/hub/AGENTS.md`: no query without an index on a table that grows, and cleaning up
old rows in batches.

**The copy before a migration is made by SQLite itself** (`VACUUM INTO`): one complete file. Tried: copying `hub.db`
with a plain file copy while the hub runs gave a file **without any table**, because the latest changes are in
`hub.db-wal`. So the README says: copy the store only while the hub is stopped, or take a file from `backups/`.

**Stopping within five seconds.** The order of a stop becomes: streams (B-115), requests (3 seconds, as today), the
store, the log. Closing took 3 ms with a store of 14 MB. If the hub is killed by its own limit, the next start repairs
the file by itself: that is the kill that was tried 40 times.

**A virus scanner on Windows.** Reasoning: a scanner opens a file for a moment and can make an open, a write or a delete
fail. SQLite itself retries such failures for about a second on Windows. Our own code touches the file as a whole in
two places only: when it sets a damaged store aside (a rename, retried with the waits that B-114 uses for
`devices.json`) and when it deletes an old copy (failure is a line in the log, the next start tries again). The folder
of a store must be on a local disk: `WAL` does not work on a network share. `M_CONTROL_STATE_DIR` could point to one,
and the hub then says what is wrong.

### 2. What is in the store

A table is here only when this item needs it.

| Table | Step | Needed by | What is in it |
|-------|------|-----------|---------------|
| `store` | 1 | Decision 3 | One row: the layout number, the oldest layout number whose hub can still use this file, and the version of m-control that changed the layout last |
| `audit` | 1 | B-114 promised it: a device that is added must not go unseen. Step 2 adds the actions | Decision 7 |
| `action_keys` | 2 | "The same action sent twice runs once" | Decision 6. Rows live about 24 hours |

**Not in the store, and why**

| What | Where instead | Why |
|------|---------------|-----|
| Sessions | Memory. Read again from their source at each start | A copy would be stale after every restart. Whether the id of a session needs a table is B-109's and B-201's question; one small migration adds it |
| The list of changes for the stream, and cursors | Memory, and with the client (B-115) | |
| Devices and `hubId` | `devices.json` (B-114) | Decided there: a failed migration must not sign every screen out |
| Shared settings | B-111 brings the table, the shape and the topic | **This differs from one line of B-114's design,** which gave the topic `settings` to B-115. A topic needs the shape of what it sends, and no setting exists yet |
| What was acknowledged or snoozed | B-209 | |
| Titles, branches, bodies of requests | Never | ROADMAP §2.8: the hub stores metadata only |

### 3. Migrations, update and rollback

**How a migration runs.** The migrations are a numbered list in the code. A new store runs all of them from the first
one, so a new and an old store take the same road. At each start, after the lock of B-104 and before the port:

1. Open the file and check it (`quick_check`: 16 ms for 200,000 rows here).
2. If its layout number is older than this hub's: make a copy in `backups/`, then run every missing migration **in one
   transaction**. Tried: when a later statement of a migration failed, the new table, the new column and the new number
   were all gone again, and the old rows were there.
3. If that fails for any reason, the store is as it was, the hub does not start, and it says why.

The two newest copies stay in `backups/`; older ones are deleted.

**The cases**

| The hub finds | What it does |
|---------------|--------------|
| No file | Makes it |
| Its own layout | Goes on |
| An older layout | Copy, migrate, go on. Fails → does not start, the store is unchanged |
| A newer layout that older hubs can use | Goes on, changes no number, and `mctl hub status` says so |
| A newer layout that older hubs cannot use | Does not start, with the message below |
| A file that is damaged or is no store | Decision 5 |
| A file that cannot be opened right now (locked, no rights, disk full) | Tries for a second, then does not start. **It never treats this as damage:** the file may be perfectly good |

**Two hubs of two versions** cannot have one store: one hub per state folder is B-104's rule, and the store is opened
after that lock is taken. **The installed hub and the hub of a checkout** have two state folders, so two stores, and
never touch each other's. A checkout that goes back to older code meets the cases above. For a development store the
message also says that the file can simply be deleted.

**A rollback after a newer version changed the store** (the owner: it goes on while the newer one only added things).
Each migration says whether a hub from before it can still use the store. The rule for "can": the migration only adds
tables, and columns that are optional or have a default. A test checks this mechanically by comparing the tables before
and after (tried: it found a renamed column, a dropped column and a new required column without a default). The hub's
own SQL always names its columns. The store keeps the answer as a number, so an older hub can read it without knowing
the newer migrations.

So after `mctl rollback`, the older hub simply runs, and what the newer hub wrote stays. Only a migration that takes
something away ends this. An item that needs one says in its proposal what a rollback then does, and `REVIEW.md` gets a
line for it.

**When it cannot** (the owner: a descriptive error, what happened and what to do). The hub does not start and changes
nothing. `mctl hub start`, the installer and `mctl rollback` show what it says, in this form:

```
The hub of m-control 0.5.0 cannot use its store.

What happened: m-control 0.6.0 ran here before and changed the store in a way that this older
version does not understand. Nothing was changed now, and nothing is lost.

What you can do:
  Go forward to 0.6.0 again:   mctl rollback, then mctl hub start
  Or stay on 0.5.0 with the store from before the update. Everything that the hub recorded since
  then is not in it. Rename <state folder>/hub.db, copy <state folder>/backups/<file> to that
  name, then: mctl hub start
```

The first way is named only when the other version is still installed, and the second only when such a copy exists.

**An update whose new hub cannot change the store** (the owner: the new version stays, the installer undoes nothing).
This settles what B-116 decided only for now. The hub ends with a message of the same form: what failed, that the
store is as it was, and the two commands: `mctl hub start` to try again, or `mctl rollback` and `mctl hub start`.
**No code changes in the installer or the launcher:** `mctl hub start --after-switch` already shows the reason of a hub
that ends, and `after-switch.js` already names the way back. What makes this safe is new: the failed migration did not
happen, so the old hub finds its store as it left it.

### 4. The trial of the installer (`--check`)

It may open no port, take no lock, read no setting and touch no file, because the hub of the other version runs
meanwhile. So it makes a store **in memory**, runs every migration from the first one, and writes and reads one row
through each part that uses the store. It took 0.1 ms here. This finds: a Node whose `node:sqlite` is missing or
different, a mistake in a migration, and a bundle that lost a part.

It does **not** look at the real store. Reading it while the other hub writes would need SQLite's own shared files, so
it would touch files. The cheap trick, reading the layout number from the first 100 bytes, was tried and is wrong: the
file said 0 while the real number was 5, until the next clean stop. What `--check` cannot see, the transaction covers.

### 5. A damaged store, and telling the user without being asked

**What the hub does** (the owner: set it aside, start with an empty one). At the start, when the file is no SQLite
file, or `quick_check` finds damage: rename it to `hub.damaged-<time>.db`, with its two side files, make a new store, go
on. Tried: a damaged page was **not** noticed by a normal read, only by the check, so the check runs at every start.

**What is lost,** and the message says it: the audit so far (the file is kept); later, shared settings and what was
snoozed, which fall back to their defaults; and an action that was sent in the last day could run a second time if it
is sent again.

**Telling it** (the owner: a line in `mctl hub status` is not enough). There are three such things today, and each is
found when a hub starts and stays true until that hub stops:

| Notice | Since | Told today |
|--------|-------|------------|
| The store was damaged and replaced | This item | |
| The list of devices was damaged and replaced: every browser has to sign in again | B-114 (`lostDevices`) | Only in `mctl hub status` |
| The list of devices could not be opened: nobody can sign in until the hub is started again | B-114 (`devicesFault`) | Only in `mctl hub status` |

All three are told in the same four places:

| Where | How | Who sees it |
|-------|-----|-------------|
| **Where a hub is started** | `mctl hub start` prints the same text as `mctl hub status`, after the address, and the exit code stays 0: the hub runs. The installer and `mctl rollback` start a hub through that command, so they show it too | Whoever starts it by hand or installs |
| `mctl hub status` | As today for the devices, with one more block for the store | Whoever asks |
| The log | One line each, without a path | |
| **Every screen of the dashboard** | `start`, the first message of the stream, gets a list `notices`. Each notice is a `kind` from a closed list: `store-replaced`, `devices-lost`, `devices-not-opened`. The page shows a text for each kind until the owner closes it on that screen; it comes back with the next start of the hub only if it is still true | Every dashboard, each time it connects |

- **A hub that the system starts at logon** (B-108) has no terminal. That is what the dashboard is for; B-108 needs
  nothing more.
- **Why a list in `start`, and no topic.** All three are fixed for the run of a hub, so nothing ever changes while a
  stream is open. A client ignores a field that it does not know (B-113), so adding the list breaks no client. A notice
  that can appear in the middle of a run would need a topic; none exists, and B-209 builds "needs me" for exactly that.
- **Who gets the list:** a device with `admin`. Every other device gets an empty list.
- **No path in a notice.** A path holds the name of the user. The text on the page says that `mctl hub status` names
  the file.
- **The part of the page.** B-105 does not depend on this item. If B-105 is merged first, this item adds the strip that
  shows a notice, in the kitchen-sink route too. If this item is first, B-105 finds the list in the contract. The
  backlog should say so in whichever comes second.
- **Honest limit for the devices:** when the list of devices is lost or cannot be opened, no browser is signed in, so no
  dashboard has a stream at that moment. The notice reaches the screen that signs in afterwards, and the terminal at
  once.

### 6. Actions that never run twice (step 2)

Every route with `POST` and a scope is an action. `POST /api/sign-in` is public and is none (B-114).

**The order of a request:** the gate, the check of the body, and only then the key. So a request that was refused
before it ran (not signed in, no scope, not valid) does not use its key up.

| The hub finds for this device and key | It does |
|---|---|
| Nothing | Writes the key with "running" to the store, **and waits until that is on the disk.** Then it runs the action, writes the answer next to the key, and answers |
| The same route and body, finished | Sends the stored answer, also when that was an error. Nothing runs |
| The same, still running in this run | Waits for the first one and sends its answer |
| The same, "running" from an earlier run | `OUTCOME_UNKNOWN`, stored as its answer from then on. Nothing runs |
| Another route or another body | `IDEMPOTENCY_KEY_REUSED`. Nothing runs |

- **A key belongs to a device:** the key of the table is the pair. Another device with the same key is a different row.
- **The body is compared by a digest** (SHA-256 of the body after it was read, with its fields in a fixed order). The
  body itself is never stored: later it can be a prompt.
- **The answer is stored for a day, so it may hold no content.** Rule for whoever writes an action, in
  `apps/hub/AGENTS.md` and `REVIEW.md`: an answer names ids and states, never a title, a branch or a text.
- **Kept for 24 hours.** Older rows are deleted at the start and once an hour, so a key lives 24 to 25 hours.
- **A stop in the middle.** An action gets the three seconds that every request gets. If it has not finished, its row
  stays "running", and that is the fourth row of the table after the next start.
- **When the key cannot be written** (the store is held by another program for more than a second): the answer is
  `INTERNAL`, nothing ran, and the key is not used up.

**How this is proven without a fake action.** Nothing that is shipped pretends to be an action. The mechanism is in
the one place that every route passes (`adapters/api.ts`), and the tests give it routes of their own, as the tests of
B-104 and B-114 do already (`apps/hub/test/routes.ts`). For the stop in the middle, a test starts the hub that tests use
(`apps/hub/test/trial-hub.ts`) with a slow action, stops it, starts it again and sends the key again. The first real
action is one changed setting (B-111) or one "got it" (B-209), and its own tests then run through the same code.

### 7. The audit

One row for each thing that must not go unseen. Step 1 writes the devices, step 2 the actions.

| Field | Example | |
|-------|---------|---|
| `at` | a time in UTC | |
| `kind` | `device-added`, `action` | |
| `deviceId`, `client`, `place`, `scopes` | who did it. For `device-added`, the new device | The audit names the device |
| `action` | the name of the route | Only for an action |
| `key` | the idempotency key | A random id. It links the row to a request |
| `outcome` | `ok`, the code of an error, or `unknown` | Empty while the action runs. A crash leaves it empty, which is honest |
| `subject` | ids that the action names, such as a session | Only fields that the action lists as safe, and only ids and values from closed lists |

**It never holds** a body, a title, a branch, a credential, a code or a digest of one. That is by construction: nothing
gets in that is not on the list above.

**One action, one row,** written in the same step as its key. A repeated request finds the key and writes nothing.

**A device that is added** is written when B-114's list of devices reports a sign-in. If that one write fails, the
sign-in still stands and the log says so: a record that is missing must not lock the owner out.

**Kept for one year,** cleaned once a day. At a hundred actions a day that is about 3 MB. This is a default; one word
from the owner changes it.

**Reading it.** No command and no page yet: no item needs one, and the file can be read with any SQLite tool while the
hub runs. `mctl hub audit` is a small item for the day somebody wants it.

**An agent with a shell can delete the store,** as it can do everything else that the owner can (B-114, decision 1).
The audit makes the honest path visible. It is no proof against somebody who is the owner's own account.

### 8. What is hard to change later

| What | Why it is hard | Decision |
|------|----------------|----------|
| The file `hub.db`, its name and that it is SQLite | Older and newer hubs open it after an update and a rollback | 1 |
| The row in `store`, and "adding only" as the normal case | A rollback relies on them from the second layout on | 3 |
| The five answers to a repeated action | Since B-113. Clients repeat requests relying on them | 6 |
| What an audit row may hold | Rows stay for a year | 7 |
| The kinds of a notice | A closed list in the contract. A new kind is a new version, and a page that knows its text | 5 |
| The fields of the channel's status | An older `mctl` reads a newer hub. Fields are only added, as B-114 did | 5 |

**Not a contract:** the journal mode, the tables themselves, how long keys are kept beyond 24 hours, the wording of the
messages.

**The contract of the API** gets one more version: `notices` in `start`, and the shape of one notice. No route and no
error code: the codes for actions exist since B-113.

### 9. Layout

```
apps/hub/src/app/audit.ts, action-keys.ts   the interfaces that the rest of the hub uses
apps/hub/src/app/notices.ts                 what was wrong at this start, from the store and from the devices
apps/hub/src/adapters/store/                node:sqlite, the migrations, the copies; nothing else knows SQL
apps/hub/src/hub.ts                         the order of a start and of a stop; the notices in the status
apps/hub/src/check.ts                       the store in memory
apps/hub/src/adapters/api.ts                the key of an action, before its handler (step 2)
packages/contracts/src/stream.ts            notices in StreamStart
packages/core/src/hub-channel.ts            one more field of the status
apps/mctl/src/commands/hub.ts               start prints what status prints about a fault
```

## Is it still an M, and how it is verified in two steps

The proposal of B-115 called the store an M and the actions an S, and advised two items for them. The owner chose one.
**It is an M at its upper edge:** one new mechanism with three users (audit, keys, notices), no new dependency, and no
change to the installer. What keeps it an M is that both halves use one table of migrations and one adapter. What would
make it an L is anything added on top, so the page for notices and a command for the audit stay out.

The work is ordered so that a verifier can judge it at two commits of one branch:

| Step | Tasks | Ends at a commit where | The verifier looks at |
|------|-------|------------------------|-----------------------|
| **1. The store** | Groups 1 to 5 of `tasks.md` | `pnpm verify` is green, and the hub has a store, the audit of devices, the cases of a start, `--check`, the notices and the messages | Files on Windows; a kill while writing; a failed migration; back and forward over a newer store; that nothing of a credential is in any file; the four places of a notice |
| **2. Actions** | Groups 6 and 7 | The same, with the keys and the actions in the audit, and the change archived | The five cases, two requests at the same moment, the stop in the middle, that no body is stored |

Step 2 is the first migration of a store that exists: it adds a table, and so it runs the path of step 1 for real. The
implementer names the commit of step 1 in the pull request when it is reached, and goes on. One pull request, one
archive, two verdicts.

## Tests

| Test | Kind | Why |
|------|------|-----|
| Migrations: from nothing, from each older layout, one that fails, "adding only" | Unit, with a store in memory and one in a temporary folder | No process needed |
| The cases of a start: newer and usable, newer and not usable, damaged in each way that was tried, held by another program | Integration in the test's own process, with files | Needs real files, no hub |
| The messages: each names what happened and a way on that exists | The same | The owner asked for it |
| Notices: in the status of the channel, in `start`, for a device with and without `admin` | Unit and in the test's own process | |
| Actions: the five cases, two requests at the same moment | Integration in the test's own process, with routes of the test | |
| **A hub that is killed while it writes, and started again** | Real process | Only a kill shows it |
| **After a stop, the state folder can be deleted** | Real process | On Windows this proves that every file was closed |
| **`mctl hub start` on a damaged store, and on a damaged list of devices: the text, and exit code 0** | Real process | "Where a hub is started" |
| **A stop in the middle of an action, then `OUTCOME_UNKNOWN`** | Real process | |
| `--check` with the store in memory, next to a hub that runs | Real process, exists; gets one more assertion | |
| The installer and `mctl rollback` with a hub that fails because of its store; back and forward over a newer store | Real process, with the stand-in for the hub that `install-update.int.test.ts` has | Each decision of the owner has a test |

**The time of CI.** B-117 is splitting the Windows job into three that run side by side, with the integration tests in
two halves, and aims at about 3 minutes of the 10 that each job may take. This item adds about seven starts of a real
hub and one install with a stand-in, spread over both halves: **an estimated 15 to 30 seconds in all.** That is an
estimate from B-116's measurements, not a measurement of this code. The handoff gives the real seconds, and the last
commit gets three full runs of CI (`cloud.md`).

## What was tried

On Linux, Node 24.24.0 (and 22.24.0 for the warning), `@vercel/ncc` 0.38.3. Small programs in a folder under `/tmp`,
outside of the repository. No hub of m-control was started. The disk was a virtual one, so the times say "fast enough",
not what a laptop will show.

| Tried | Result |
|-------|--------|
| Loading `node:sqlite` in Node 24.24.0 and 22.24.0 | No warning in 24; `ExperimentalWarning` in 22. SQLite 3.54.1. Foreign keys are on by default |
| Journal modes, with 200 single writes each | `WAL` with `FULL`: 0.06 ms a write. `DELETE` with `FULL`: 0.19 ms. `WAL` with `NORMAL`: 0.006 ms |
| A writer killed 40 times at random moments, in `WAL` and in `DELETE` | The file was whole every time, and two tables that are written together never differed. After a kill, `hub.db-wal` and `hub.db-shm` stay; the next clean stop leaves `hub.db` alone |
| A migration whose last statement fails | The new table, the new column and the new layout number were all undone; the old rows were there |
| A check for "adding only", by comparing the tables before and after | A new table, an optional column and a required column with a default pass. A renamed column, a dropped one and a required one without a default are named |
| A second process that writes while the first holds a change open | "database is locked" after its waiting time. It could still read |
| A plain copy of `hub.db` while it is open | **No table in the copy.** A copy made by SQLite was complete; so was a plain copy after a clean stop |
| A file that is no database; an empty file; a file with a damaged page; a file cut off | The first fails at the first statement with a clear code. An empty file is a new store. **The damaged page was not noticed by a normal read,** only by `quick_check` |
| The layout number in the first 100 bytes of the file | Said 0 while the real number was 5, until a checkpoint. Not usable for `--check` |
| A store in memory with a migration | 0.1 ms, no file |
| A store with 200,000 audit rows (14 MB) | Open 0.3 ms, `quick_check` 16 ms, a copy 26 ms, a clean close 3 ms, deleting 100,000 old rows 31 ms |
| One transaction of 2,000,000 rows while health is asked | 0.8 s, and health waited 0.8 s |
| The bundle with `node:sqlite` through `ncc` | One file, and it runs. `node:sqlite` stays a `require` |

**Read in the merged code of B-114, not tried:** `mctl hub start` prints nothing about `lostDevices` and
`devicesFault` today, and `mctl hub status` does; `Devices` reports a sign-in through `onSignIn`; the status of the
channel got its two fields as optional ones, which an older `mctl` ignores.

**Only read or reasoned:** that `node:sqlite` is a release candidate since 24.15.0; what Node 24.0 to 24.14 print; a
power loss; everything about Windows; a virus scanner; a network share.

## What was found while building

Step 1, 2026-12-29. Nothing here changes an answer of the owner.

- **SQLite reports a page that it could not read as a finding of `quick_check`,** in the same row as damage, and not as
  an error. It says the same of a file that another program is still copying. So a finding counts only when it stays for
  as long as the hub waits for a lock (1 second), and the whole file can be read and has the same content all the time.
  When it goes on changing for 5 seconds, the hub does not start. A copy that stands still for a second in its middle is
  still taken for damage; the file is kept, as always.
- **A store with a table or column of its layout missing is damaged too,** by the same rule. SQLite finds nothing wrong
  with it. A `hub.db` that is a folder is not: it is left alone, and the message says what it is.
- **The check does not cover `hub.db-wal`.** After a kill the latest rows are only there. SQLite takes a wrong checksum in
  it for the end, so damage there loses what comes after it, and nobody can notice.
- **The list of devices has the same gap as the store had:** it was told only by the hub that lost it. `devices.json` now
  has a field `replaced` until a hub has run. An older hub keeps it and does not know it.
- **`changed_by` is only used when it looks like a version,** because it is printed.
- **An empty `hub.db` is damage, not a new store.** A new store is made as `hub.new.db` and renamed, so a `hub.db` that is
  empty has lost something. Otherwise that loss would be silent.
- **A replaced store was told only by the hub that replaced it.** When that one then found its port in use, the next one
  started on a good, empty store and said nothing. So the new store has the name of the old file in it until a hub has
  run (the column `replaced`).
- **The side files matter.** A `hub.db-wal` next to another `hub.db` can be taken for its own. So the three files move
  together, and a start without `hub.db` first moves away what lies next to it.
- **A copy is named after its layout,** `hub.layout-<n>.db`. With a time in the name, a change that fails at each start
  would have pushed out the two copies that are worth something.
- **The hub proves at each start that it can write.** So a full disk or a lock of another program ends the start, as the
  spec says, and not the first sign-in.

Step 2, 2026-12-29:

- **A record of an action says no `subject`.** No action exists that could name one, and a column can be added. The first
  real action brings it, with its list of safe fields.
- **The outcome in the audit stays empty when the hub ended meanwhile,** as the spec says. The word `unknown` of the table
  in decision 7 is not used: that would look as if somebody had found out.
- **When the answer cannot be written,** the client gets it all the same, and a request that comes again gets it for as long
  as that hub runs. The next hub says `OUTCOME_UNKNOWN`.
- **An answer above 16 kB is a fault,** and so is an action whose body has no key, which keeps the hub from starting. Both
  are mistakes in the code that a rule alone would not catch.
- **`INTERNAL` has two texts for an action,** because one of them can mean that it ran: one says that it may have been done,
  and that the same request can be sent again safely, the other that nothing was done with this request.
- **A key is never cleaned while its action runs in this hub.** A clock that is set forward by a day makes every other key
  old at once, and a request that comes again after that runs again.
- **Keys and old records are cleaned by one timer,** once an hour, and not the audit once a day.
- **A gap that stays:** when the hub is killed between saving a new device in `devices.json` and writing its record, that
  device has no record. It is in the list of devices all the same.

## What only Windows can show

| What | How |
|------|-----|
| The store: made, migrated, copied, closed; after a stop the state folder can be deleted | The tests run there in CI. The last one fails if any file is still open |
| A hub killed while it writes, then started | A test with a real process, on both systems |
| Setting a damaged store aside while another program reads it | A test with a reader that holds the file, as B-114 has for `devices.json` |
| **Not in CI:** a real virus scanner; a power loss | By hand, on the daily machine, as a line of O-15 |

## Documents

- **D-09 becomes "Decided"** in `docs/ROADMAP.md`, and gets an ADR with decision 1 and its table (`write-adr`).
- **ADR-0016** gets a dated note: what an update and a rollback do with the store, and that the question of B-116 is
  settled.
- `apps/hub/AGENTS.md`: the order of a start and of a stop with the store; the rules for a migration ("adding only" is
  the normal case; one transaction; name your columns); the rule for the answer of an action; that something wrong at a
  start becomes a notice.
- `REVIEW.md`: a migration that takes something away needs its own answer for a rollback; an answer of an action holds
  no content.
- `README.md`: the files of the store, and how to copy them. `CHANGELOG.md`.

## Risks / Trade-offs

- **`node:sqlite` is a release candidate, not stable.** → One folder knows it, the file is plain SQLite, and the exit is
  another driver for the same file.
- **A long query stops the whole hub.** → Small statements only, an index for every table that grows, cleaning in
  batches.
- **After a damaged store, an action of the last day can run again.** → The owner chose a hub that runs over one that
  waits, and the notice names this. It needs a damaged file and a client that repeats an old request.
- **A notice on the dashboard has no page yet.** → The contract and the hub are here; the strip comes with whichever of
  B-105 and this item is second.
- **Step 2 has no real caller until B-111 or B-209.** → Tests with routes of their own through the real code path.
- **Three more files in the state folder while the hub runs,** and a plain copy of one of them is useless. → Said in
  the README; the hub makes its own copies.

## Open Questions

None. Decided here without a question, each changed by one word from the owner: the audit is kept for one year; no
command shows it yet; the hub keeps its two newest copies of the store.
