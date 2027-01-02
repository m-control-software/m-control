# apps/hub — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. The hub is the one process of
m-control that runs all day (ADR-0015). What it promises: `openspec/specs/hub/spec.md` for
its life, `openspec/specs/hub-api/spec.md` for its clients. The commands that start and stop
it are in `apps/mctl/src/commands/hub.ts`.

## Where things go

| In `apps/hub/src/` | What it has                                                                                                                                  | May import                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `domain/`          | Logic without files, network or agents: `gate.ts`, who gets in; `view.ts`, who sees what; `changes.ts`, what one change means for one device | `contracts`                               |
| `app/`             | Use cases, such as the health, the devices, the board and the stream. What needs a Node built-in is handed in                                | the domain, `core`, `contracts`, `agents` |
| `adapters/`        | HTTP, the local channel, the log, and in `store/` SQLite: everything with a Node built-in or an npm package                                  | everything but `mctl`                     |

`pnpm boundaries` matches exactly these folders. In a `domain/` below another one it reports nothing.

## Rules

- `apps/hub/src/compose.ts` puts together what serves clients, for the hub and for `--check`. The two cannot differ then.
- **Hono is used in `apps/hub/src/adapters/api.ts` and nowhere else,** apart from its adapter
  for Node in `server.ts`. A route is a row in
  `ROUTES` of the contracts and a handler. What all routes have in common, such as the check
  of the body, stays in that file, so that a handler cannot forget it.
- **Nothing that was sent goes back or into the log:** no value, no name of an unknown
  field, no path, no header. Messages are written by hand. Of an error, only
  `describeFault()` goes into the log: its message, code, name and stack can all hold data.
- **Every request goes through `decide()` in `apps/hub/src/domain/gate.ts` before anything else looks at it,** the
  unknown routes too: the address, the origin, the credential, the scope, in this order. In `api.ts` it is one
  middleware before all routes. It checks the route whose function Hono is about to run; do not look the path up
  again. A function of a route never calls `next()`.
- **The event stream goes through the gate twice.** The request for it is one of Hono, because the adapter makes one of
  every upgrade: as `public`, for the address and the origin. Then `decide()` again, with the credential of the first
  message. A connection of another kind has to call it by itself, with `factsOf()` from a `Headers` with every line of
  `rawHeaders`: `headers.host` of Node has only the first `Host`. `gate.test.ts` shows how.
- **The page of the dashboard and its files are registered like routes,** one function each, in `api.ts`, and are no
  routes of the contract. `adapters/page.ts` reads them once at the start and answers nothing. Whoever is not signed in
  gets every one of them, so it follows no link. Do not serve a folder, and put nothing in front of the gate. `/` alone has the kind `page`: a browser reaches it from a link, so every
  website can open it. Never give that kind to anything else.
- **The content policy of the page is in `adapters/page.ts`.** Nothing inline gets into it: what needs that is changed
  in `apps/dashboard`.
- An upgrade of any other route is refused right after the gate: the adapter would make a `GET` of it, and throw the
  answer away.
- **Nobody else may listen for `upgrade`.** The adapter answers and ends what it refuses only while it is alone. It makes
  a WebSocket only when `fetch` gets its own environment object back: add to that one, never copy it.
- **What goes to a client of the stream comes from `viewOf()`,** also a snapshot, and then through the schema of the
  contract. A device gets no message, no count and no number for what it may not see. A cursor is sealed for that
  reason, and good for one device in one run.
- **On resume, nothing is told that may not be seen any more.** `wasPulledBack()` compares what was missed with the board,
  and the client gets a snapshot then. A new topic needs an answer to that too.
- **A session gets onto the board with `putSession()` and off it with `removeSession()`,** and in no other way. The first
  makes one without a sensitivity `local-only`. A put that changes nothing sends nothing, so call it as often as you
  like; but a new `readAt` is a change, for everybody who sees the session.
- **A hub is all demo or all real** (`mctl hub start --demo`, B-106). In a demo hub only `app/demo.ts` puts a session on the
  board: `runHub()` has one place where sessions come from, and a real source is added there as the other case, never next to
  it. Nothing in a demo hub reads, drives or asks a real agent.
- **The sessions of a real hub come from `apps/hub/src/reading.ts`:** `readRealSessions()` takes the reader of
  `packages/agents`, and `ShownSessions` in `app/sessions.ts` is the only way from the sources to the board. It tells a change at
  once and a new `readAt` alone every 5 s, keeps an ended session for 5 minutes, and takes off the board only what it put there.
  The next source goes into the same `Sources`, and there is one for each profile that the user config names.
- **The hub reads the user config once, at its start, and only for that** (`loadUserConfig()` of core). The file has tokens: nothing of it and
  of an error about it goes into the log but `describeFault()`. A config that cannot be used never stops the hub. It says so with the
  notice `config-not-used`, in its log and in its `status`. A demo hub does not open the file.
- **Of the reading, the log has words from lists, numbers and a PID:** `claude-folder`, `start-times`, `source-failed`,
  `session-not-read`, `session-not-shown`, `config-not-used`, `claude-folder-not-read` and `session-log-not-read`, which is about the log of a chat. A profile is
  named by its source, which has the number of its entry, and never by its label. Its word `too-many-folders` comes once. No path, no folder, no title, and of an error only `describeFault()`.
- **On Windows the reader starts one PowerShell,** with the first session. It ends when the hub ends, in whatever way, because its
  input ends then: hand that pipe to nobody. A stop waits for nothing of it.
- **Neither uses the state of the other.** `whyNotThisFolder()` of core decides by the files that are there, and the look
  after the lock is the one that counts. `demo.txt` is the mark: keep its name. A new file with real state that can be there without
  `devices.json` and `hub.db` goes into that function.
- **What a demo serves in another way than a real hub is in `asServed()` of `adapters/page.ts`:** the mark in the page and the
  name of the app in its manifest.
- **A scene** (`app/demo-scenes.ts`) has invented names only, and only its last sessions may go: one that comes back is the last
  on the board. The command `demo` of the channel sets a frame; `showDemo()` in core sends it.
- **The text of a conversation goes from the reader into one answer, and nowhere else** (`app/conversations.ts`). It is in no field of a
  class, no log, no error, no audit, no store and no message of the stream. So its route is a `GET`: what an action answers is kept for a
  day. A query is a part of the address: an id or a cursor, and never a text. `api.ts` checks it, and refuses what the route does not declare.
- **Who gets it is `mayReadConversation()`:** a browser on this machine that sees the session, asked before the read and again right
  before the answer. Everybody else gets one and the same `NOT_FOUND`, `mctl` too. `test/hub-conversation.int.test.ts` looks for a marked text
  everywhere else: a new place where the hub writes something down has to be in its reach.
- **One read of a conversation at a time, for all views together.** The sources see to that. A log that hangs costs that one place, and
  never a tile. What could not be read is one line for each session and word: `session-conversation-not-read`.
- **An entry that the contract refuses is left out, and the others are given** (`goodOf()` in `app/conversations.ts`). The line
  `conversation-entry-left-out` in the log means a mistake in the reader: its field says where to look.
- **Two actions start something on this computer** (`app/session-actions.ts`): the window of a session, and its folder. The page names a session, and nothing else
  of a request gets any further. Who may is `mayActOn()`, asked again after every wait and before the helper starts. One runs at a time for the whole
  hub. In a demo, for a session that has ended and on a system without a way, nothing starts.
- **The folder of a session goes from its file to the helper, and nowhere else.** It is in no field of a class, no log, no error, no audit, no answer and no message
  of the stream: `test/hub-session-actions.int.test.ts` looks for it. The hub looks at its text only, and never at the disk. The log has `session-window` and
  `session-folder`, with words from lists, a PID and the milliseconds.
- **What was said in a demo is in `app/demo-conversations.ts`,** as lines of a log in memory, so it goes through the reader of a real hub.
- **A route without a scope of the contract keeps the hub from starting,** also in the trial of the installer.
- **A credential is never in a cookie, an address, a file, a log or an error.** The hub keeps a digest. A credential
  that could not be saved is not handed out.
- **`devices.json` is a contract between versions.** Its rules are at the top of
  `apps/hub/src/adapters/devices-file.ts`: only additions, keep what you do not know, SHA-256 of the whole credential.
  Only the hub that has the lock reads and writes it. Only a file whose content is wrong is moved away. One that
  cannot be opened can be a good one, so nobody writes over it.
- **The list of devices in memory changes only by one change, applied to what is there at that moment**
  (`app/devices.ts`). It is never set to what was written: a device that was removed during that write would be back, in
  memory and then in the file, after `mctl` was told that it is out. `devices.test.ts` has a file that is as slow as you like.
- **The command line is the entry `cli` without a digest,** and only that one cannot be removed. Every entry with a digest is a
  credential that works, whatever it calls itself, so `mctl` has to be able to remove it. An id can be there twice: all of
  its entries go, but for the command line.
- **"Last here" is a day for the user,** so it is noted on every new day as well as once an hour, also when a stream ends.
- **A device is removed with `removeDevice()` of `compose.ts`,** in one step without an `await`: its credential, its streams,
  then the board. In another order it would hear of its own removal, or a stream could begin in between. `mctl` is told that
  it lasts only when it is in the file.
- **An action that waits, for a person or for an agent, asks again who it is for before it does something.** The gate has let
  the request in before that, and the device can have been removed meanwhile. No action waits today.
- **What a start has replaced is told by the next hub that runs,** also when this one fails after that. So it is written
  down in the new file (`replaced`), and taken out when the hub runs.
- **The store, `hub.db`, is a contract between versions too** (ADR-0018). Only `adapters/store/` knows SQLite.
  - A new table or column is one more entry in `migrations.ts`; the rules are at its top. `onlyAdds` is the normal case:
    without it, a rollback ends the older hub, and the proposal of the item has to say what the user does then.
  - Name the columns in every statement. An older hub meets the columns of a newer one.
  - While a statement runs, the hub answers nobody: an index for every table that grows, and old rows go in batches.
  - **Only a wrong content is damage.** An error of any other kind can hit a good file, so nobody moves, deletes or
    replaces it then. SQLite also calls a page damaged that it only could not read, and a file that is still being
    written. So the finding has to stay for a second, with a file that can be read in full and does not change. A copy
    that pauses for longer is taken for damage too, and kept. Reading a very large store can take longer than any limit
    in `open()`, so only a change that was seen may end a start as "another program is writing it".
  - `hub.db` is there in full or not at all, and never without its side files: `files.ts` moves them.
  - Try a new part of it in `tryStore()`, which `--check` runs in memory.
- **What a hook reports is the one `POST` with a scope that is no action** (`app/hook-events.ts`, scope `ingest`): no key, no row in the store, none in the audit, and a
  body of 1 kB at most. It is the word of any program of the user, so the answer is the same for a session that is there and for one that is not. It is in memory only: at
  most 100 events wait for their session, for five seconds.
- **Of hook events, the log has `hook-events-not-used`** with three numbers, once a minute at most. Never the name of an event or an id: both are what somebody has sent.
- **The credential of the hooks is no device:** it is in no list, nobody can remove it, and it ends with the hub. A demo hub has none, and does not know the command `hook`.
- **Every other `POST` with a scope is an action, and runs once for each key** (`app/actions.ts`). `api.ts` sees to that, so a
  handler has nothing to do for it, and a route of that kind whose body does not have the key of `Action` keeps the hub from starting.
  - **What an action answers is kept for a day, so it names ids and states:** never a title, a branch, a text or a
    credential. The same goes for the message of a `Refused`. An answer above 16 kB is a fault.
  - An action that fails has failed for that key. So a `Refused` is for what trying again with the same key cannot change.
  - The audit says what an action was about: the names of the fields of its body, without the key, as the schema of the
    route has them (`subjectOf()` in `api.ts`). A route has nothing to do for it, and no value ever gets in.
- **The settings that all screens share are one object for each hub,** and `app/settings.ts` is the only one that changes
  them: the store first, then the board, which tells every stream. A new one is a field of `SharedSettings` and of
  `SettingsChange`, a default in `SETTING_DEFAULTS`, and a row in the table `settings`, never a column.
  - **A change writes all of them as they are after it,** also what the request does not name. Otherwise a restart can show a
    value that nobody chose: a start replaces what it cannot use with a default, and a later version can have another default.
  - A start writes nothing back. What this hub cannot use is there when the version that wrote it comes back.
- **What was wrong at a start, although the hub runs, is a notice** (`app/notices.ts`): the user is told without asking,
  in the log, in the first message of the stream, and by `sayWhatWasWrong()` of `mctl` for `start` and `status`. A new kind is a
  change of the contract.
- A use case that says no throws `Refused`. Any other error is a fault, and the client gets no word of it.
- **The order is: the name of the process, the lock, the record with the process id, the channel.**
  Then the store, the devices and the port. Whoever finds the channel can trust the record. On Linux the
  socket file is no lock. For a moment, a healthy hub has the lock and no channel; keep that moment short.
- **A new part of the hub is tried in `apps/hub/src/check.ts` too.** The installer runs it with
  `--check` before it switches to a version, while the hub of another one runs. So it opens no
  port, takes no lock, reads no setting and touches no file outside of its own version: a store is tried in memory, and so are
  two reads of two made-up session files and one made-up log, and the conversation in it, without a look at a process. Its timers keep it alive, or a trial that hangs would pass.
  It is stricter than the hub about the page: a version whose page is not as it was built is never switched to, and a
  hub without one runs and says so at `/`. The build writes the files of the page into `page-files.json`, next to the
  page, for the trial alone: `readWholePage()`. A hub that runs must not need that list, because an older version has none.
- **The hub has to run without its version folder.** It is one file and its page, both loaded at the start. An
  update replaces a hub that runs, but one that nobody can end outlives its folder.
- **Everything that a stop does fits into five seconds.** The store closes after the server, because requests write to
  it, and before the log says `stopped`. The process ends last, with
  `endProcess()`: that frees the names it holds. Never `process.exit` once sessions are read: it waits for a file that hangs, for ever.
- **A stop ends the streams first,** with 1001, and cuts after half a second whoever does not answer. To the server a
  stream is an idle connection, so without that it would end without a code.
- The commands `status` and `stop` of the channel and their fields stay as they are: an older `mctl` has to
  stop a newer hub. New fields may come. `credential` and `code` hand out what a client begins with, because only
  this account can use the channel. So does `hook`. `status` counts the trials of `mctl hub hooks try`.
- **Every answer on the channel carries the proof that is in `hub.json`, a refusal too:** `mctl` believes nothing
  else, and on Windows nobody could stop a hub that is not believed. So the record is written before the channel
  opens, written again when it is gone, and removed last. The proof is in no log, no HTTP answer and no error.
- Start another process with `windowsHide: true`. The hub has no console on Windows, so
  a window would open.

## Building and testing

- `pnpm build` makes one file, `apps/hub/dist/bundle/index.js`, and puts the page of `apps/dashboard` next to it. Run the file yourself to have the
  hub in the foreground: Ctrl+C stops it.
- The rules of the stream are tested without a port in `stream.test.ts`, and with random steps in `stream-model.test.ts`:
  when that one fails, the seed and the step are in the message. The WebSocket is in `stream.int.test.ts`, with the
  clients of `test-support/stream-client.ts`.
- The store is tested with files and without a process in `store.test.ts`, also as a kill at any moment leaves it.
  `layouts.ts` there has what a later version could do with it.
- What a hub does with real processes of sessions, and all that only Windows can show, is in `test/hub-sessions.int.test.ts`.
- `test/hub-commands.int.test.ts`, `test/hub-devices.int.test.ts`, `test/hub-lock.int.test.ts`, `test/hub-store.int.test.ts` and `test/hub-stream.int.test.ts` run real
  processes, made from the sources, with `apps/hub/test/trial-hub.ts` in place of `index.ts`. `pnpm smoke` runs the bundles.
- In a test, set `M_CONTROL_HUB_PORT=0` and a home of its own. Never use the fixed ports: a hub can
  be running there.
