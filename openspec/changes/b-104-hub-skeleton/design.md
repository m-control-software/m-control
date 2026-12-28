# Design

## Context

[proposal.md](proposal.md) says why, and `specs/` what has to be true afterwards. The decisions of the owner of
2026-12-28 are in B-104 and are not repeated as choices here. Much of this was tried outside of the repository, on
Linux: see [What was tried](#what-was-tried). **Everything about Windows is reasoning** from the sources of Node and
libuv until CI has run it. [Only Windows can prove](#only-windows-can-prove) lists it.

## Goals / Non-Goals

**Goals:** a hub that starts, stops and survives a crash the same way on both systems; no hub of an old version after a
switch; an adapter that the next parts only fill.

**Non-Goals:** a supervisor, autostart, credentials, a store, a WebSocket, settings of the hub.

## Decisions

### 1. The local channel, and the lock

**The name.** On Windows `\\.\pipe\m-control-hub-<hash>`, where the hash is made from the real path of the state folder,
in small letters. That is what `lockName` in `launch.js` does for an install, so one home that is spelled in several
ways gives one name. On Linux the channel is the file `hub.sock` in the state folder, so there is nothing to compare.

**A long home path.** Linux refuses a socket path of more than about 108 bytes (`EINVAL`, tried with 184). So both sides
open the folder and use `/proc/self/fd/<n>/hub.sock`. The file is still in the state folder, and its path can have any
length. Always, not only for long paths, so that there is one way to test. macOS has no `/proc`: there a long path is an
error that says so.

**The lock on Linux is not the file.** The item says that the socket file is also the lock. That does not work after a
crash. The file stays, and a new hub has to remove it. Two that start together both find it dead, and the second one
removes the new file of the first one.

| Way | More than one hub after a crash, six starts at once |
|-----|------|
| Ask the file, remove it when nobody answers, listen (as `takeLock` does on macOS) | 52 of 60 rounds |
| **Take an abstract socket for as long as the hub lives, then do the same** | 0 of 60 rounds |

So the hub first takes an abstract name with the hash of the folder. The system frees it with the process, however it
ends. Only its holder touches the file. The abstract socket drops every connection and takes no command, so its missing
permissions do not matter. What another user could do is hold the name and keep the hub from starting. On Windows the
pipe is both: the second hub cannot create the first instance of a name, and nothing stays after a crash. macOS has no
abstract sockets, so only the first way is left there, as for an install.

*Rejected:* a file with a process id (ids are used again), a lock through `node:sqlite` (the store comes with B-115),
the port as the lock (it can be changed on its own).

**Who can send a command.** Linux: the file is made with mode 600, with the umask set around `listen`, so there is no
moment with other rights. Another user gets `EACCES` (tried). Windows: the default rights of a pipe let the own account,
administrators and the system write, and everybody else only read. So **the hub sends nothing before it has read a
command**. libuv does not refuse pipe clients from the network; those have to sign in as the same user, and then they
can do more than this.

**The messages.** One line of JSON each way:

```
→ {"command":"status"}   ← {"phase":"running","version":"0.5.0-1a2b3c4","kind":"installed","root":"…","pid":1,"port":29640,"since":"…","log":"ok"}
→ {"command":"stop"}     ← {"phase":"stopping","pid":1}      the connection then stays open until the process has ended
→ anything else          ← {"error":"UNKNOWN_COMMAND"}
```

These forms never change, because an older `mctl` has to stop a newer hub and the other way round. New fields can be
added, and a reader ignores what it does not know. No zod: checking two words does not need it, and `mctl` stays fast.
The channel is not a part of `packages/contracts`, because no client of the API sees it.

**Limits.** The hub reads at most 1 kB and waits 2 seconds. A client waits 3 seconds. An error of one connection never
ends the hub: a client that closes early crashed the first trial with `EPIPE`.

**A hub that hangs.** The system still accepts the connection, so "nobody is there" and "does not answer" can be told
apart: only `ENOENT` and `ECONNREFUSED` mean that no hub runs. Everything else means that one may run. On Windows a hung
hub runs out of free pipe instances, and Node then waits up to 30 seconds in a thread, so `mctl` ends with
`process.exit` after its own limit.

### 2. Start

`mctl hub start` starts `node apps/hub/dist/bundle/index.js` of its own copy with `detached`, `windowsHide`, the state
folder as working directory, nothing on stdin and stdout, and `logs/hub.stderr.log` on stderr.

- **It inherits no pipe of the caller.** Node takes the inherit flag from its own stdin, stdout and stderr when it
  starts, so only what is named here gets passed on. A shell that read the output went on after 0.2 s while the hub ran.
- **It is no child that dies with the caller.** On Linux it has a session of its own. On Windows a detached process has
  no console and is not in the job of Node that ends children with their parent.
- **It returns when the hub answers `running` on the channel.** The hub says that only after its port is open.
- **When the hub ends before that,** the command prints what is new in `hub.stderr.log`. This one way covers a port in
  use, a syntax error and a missing file. A message channel between the two (IPC) was rejected: it does not see a crash
  while loading.
- **The limit is 15 seconds,** because a first start under a virus scanner can be slow.
- **A crash after it answered** cannot be reported by `start`. `status` then says that the last hub did not stop
  cleanly.

Order inside of the hub: state folder, lock, channel (`starting`), log, port, `running`.

**A second start:** the hub of this copy runs → say so, 0. Another one runs, also one of another checkout → name it, 1.
Two at once → the loser sees the winner on the channel, and both commands exit with 0.

**`hub.json`** in the state folder holds the process id and the version. The holder of the lock writes it before
anything can hang, and a clean stop removes it. It is read in two cases: to end a hung hub, and to say that the last one
did not stop cleanly. It is never used to decide whether a hub runs.

### 3. Clean stop

1. Answer the command. Say `stopping` from now on.
2. Accept no request. Finish the ones that run, for at most 3 seconds, with `Connection: close`. Close idle connections
   at once, and those that become idle. Without the last part, a connection that was kept open held the trial for
   another second.
3. Write `stopped` to the log. Remove `hub.json` and `hub.sock`.
4. `process.exit(0)`. The lock and the connection of the client are closed by the end of the process and not before it.
   So when `mctl hub stop` returns, the process is gone. Later parts (the store) come between 2 and 3.

After 5 seconds the hub exits with 1. **After 10 seconds `mctl hub stop` ends the process by its id,** and says that
this was not clean. It does so only when the channel is still held, so the id in `hub.json` belongs to a process that
lives. *The other choice* is a flag `--force`: one more step for the only thing left to do. That is a question for the
owner.

**In the foreground:** run the file itself, `node apps/hub/dist/bundle/index.js`. There is no option of `mctl` for it.
Ctrl+C, SIGTERM and closing the console stop it cleanly, and a second Ctrl+C ends it at once. Exit codes: 0 after a
clean stop, 1 otherwise.

### 4. Status

Text only. No command of `mctl` but `run` has `--json`, and nothing needs it here: a script has the exit code, 0 for
"runs and answers" and 1 for the rest. It can be added later without breaking anybody. After a restart of the computer
it says "did not stop cleanly" too: a process without a console gets no signal from Windows then. The text names that
cause.

A hub that was started as administrator cannot be stopped from a normal terminal: Windows then lets it only read. The
message for "does not answer" names this as a possible cause.

### 5. Ports

**29640 installed, 29641 for a checkout.** Checked against the list of IANA of 2026-12-28: 29170 to 29998 is the largest
range between 20000 and 32767 without any entry. Both are below the dynamic range of Linux (32768) and of Windows
(49152), where Hyper-V takes its reserved ranges from. No program with one of them as its default was found.

**`M_CONTROL_HUB_PORT`** replaces it, for tests and in an emergency. In an emergency, set it for the account and not for
one terminal, so that a hub that is started in another way gets it too. No key in the config: nothing else of the hub is
there yet, and B-114 decides where settings live. A port that Windows has reserved gives `EACCES`; the message then
names the command that lists those ranges.

### 6. Installed or development

One rule for both programs, the one of `mctl` today: the folder above `apps/hub` has an `install.json`, or it does not.
From that follow the state folder and the port. `M_CONTROL_STATE_DIR` replaces the folder and not the port. Somebody who
wants a third hub sets both. If an override gives two copies the same folder, the lock lets only one run, and `start`
names it. `install.json` cannot be missing by chance: the installer writes it last, and nothing starts a version without
it.

This code and the client of the channel go into **`core`**, because the hub and `mctl` both need them and neither may
import the other. *Rejected:* a package of its own for about 200 lines, and two copies.

### 7. A switch of the version

**Two parts. Neither changes `launch.js`.**

**A. `after-switch.js` of the new version runs `mctl hub start --after-switch`,** an option for this use only. It waits
for the result, so the installer can report it:

1. The hub of this version runs → nothing to do.
2. One of another version runs, or hangs → write `hub-resume`, end it as `hub stop` does.
3. `hub-resume` exists → start the hub of this version, then remove the file. If it does not start, the file stays.

**B. The hub reads `current.json` every 5 seconds.** When it names another version twice in a row, the hub writes
`hub-resume`, stops cleanly, and as its last act starts `launch.js … hub start --after-switch`, which runs the `mctl` of
the current version. That of v0.4.0 answers "unknown command", and nothing starts.

**`hub-resume` is the memory** of "one ran before". `hub stop` and a start that worked remove it. So there is no race
between A and B: if the hub has just ended itself, A finds the file. If both start a hub, the lock lets one win, and
both are of the same version. A hub with a state folder of its own is not seen by the installer; B covers it. Ten
switches timed around the moment in which the hub ends itself all ended with one hub of the right version.

| Case | What happens |
|------|--------------|
| From a version without a hub | A: none runs, no file. Nothing starts |
| Update or rollback with a running hub | A, within a second |
| With a stopped one | Nothing |
| With a hung one | A, after 3 + 10 seconds, by force |
| **Rollback to v0.4.0** | Its `after-switch.js` knows nothing. B, within 15 seconds |
| The installer of v0.4.0, which also replaces `launch.js` | B. Only the hub itself can do this |
| Forward again | A finds `hub-resume` and starts it |
| The new hub does not start | A says so. The file stays, so `mctl rollback` brings the old hub back |
| The switch fails and the installer restores `current.json` | B needs two readings, 5 seconds apart, so it does nothing. If it did, it would come back the same way |
| The installer is killed after the switch | B |
| Old folder | It is deleted one install later, and the hub of it has ended. Its working directory is the state folder, and Node keeps no script file open |

**Not covered: a hub that hangs, and a switch to v0.4.0.** No code that runs then knows about it. It ends with the next
switch forward or a restart of the computer. The launcher could do it with about ten lines, but they would stay in the
one file that every version depends on, for a version that nobody goes back to in a few weeks. A question for the owner.

*Rejected:* only A, because v0.4.0 is then open. Only B, because the installer could not say that the new hub does not
start, and a hung hub would stay. The launcher stopping the hub before the switch, because a version that is broken is
the usual reason for a rollback. A thread in the hub that watches it: that is a supervisor.

### 8. The bundle and its checks

- `pnpm build` builds `core`, `contracts`, `mctl`, `apps/hub`. The hub is CommonJS like `mctl`: `tsc`, then `ncc` into
  `apps/hub/dist/bundle/index.js`. That is one file of 218 kB with zod, Hono and the contracts, built in 2.5 s. It ran
  in an empty folder, 80 ms for start and one answer.
- `apps/hub` compiles against the build of the contracts, so the step `build-core` of `verify`, the session hook and the
  setup of Copilot build them too.
- **The installer** copies both bundles. Before the switch it runs the new hub with `--check`: it loads everything,
  answers one health request in memory, prints its version and ends. It opens no port and touches no state, so a hub
  that runs does not notice.
- **`pnpm smoke`:** start with the output read through a pipe, health, status, a second start, stop, with the bundle of
  the checkout in a throwaway home.
- **`smoke-install`:** a hub during an update and a rollback; killed and started; next to a development hub; a version
  without a hub and forward again, which has one real wait of up to 15 seconds.
- **CI:** Windows takes 5 to 6 minutes today (5:09 and 6:12 in two runs). I expect 30 to 60 s more. The pull request quotes the
  real number.

### 9. HTTP

One function, `createApi(routes, handlers)`, turns the table into a Hono app. The handlers have the type "one for each
route", so a missing one does not compile. **Tests call it with routes that exist only there,** for everything that
health does not use. A few tests go over a real port.

| Question | Choice |
|----------|--------|
| Answer | Through the schema of the route. One that does not fit is `INTERNAL` and is logged |
| Content type | Only `application/json`, also with a charset. Checked before the body is read |
| Size | 64 kB. A route for attachments brings its own limit |
| Error text | Written here: the path of a known field and what was expected. zod's own text quotes names of unknown fields |
| Unknown route, wrong method | `NOT_FOUND` for both. A code of its own would be a new version of the contract for no client |
| Not HTTP | The 400 of Node, without a body |
| Address | `127.0.0.1` only |
| A route that is not public | The hub does not start. B-114 replaces this by the check of the scope |

**`localhost`** works in a browser when it tries IPv4 after IPv6. It is not an address of the hub: another program could
listen on `[::1]` with the same port and would get the request. Listening on both was rejected: it gives the page two or
three origins, each with its own storage.

**`Host` stays in B-114.** Today a foreign `Host` gets health, which says nothing that a website could use. The adapter
has one place before all routes, where B-114 puts `Host`, `Origin` and the credential together.

**The contracts:** the type `Route` becomes "GET without a body" or "POST with a body". That is a type only: the
generated file and the version stay.

### 10. OpenAPI

`packages/contracts/schemas/openapi.json`, next to the other file and written by the same `pnpm contracts`. It is made
from the content of `contracts.schema.json`: the routes, and the schemas that they reach. The version is that of the
contract. The unit test that finds a stale schema file checks this one too, so there is no new step.

It needs no guard of its own: everything in it comes from the first file, which has one. A changed generator changes
only the form. A trial file for health, and one with a `POST` and a session, were both valid OpenAPI 3.1. The hub does
not serve it.

### 11. Logs

- **A line:** `time`, `level`, `event`, and the fields of that event. The start has version, copy, process id and port.
  No line for a request that worked or was refused: a website could fill the log with those.
- **The limit:** at 5 MB the hub copies `hub.log` over `hub.1.log` and cuts its own open file to zero. It never renames:
  on Windows that fails while an editor has the file open. If the copy fails, that part is lost, a line says so, and the
  limit still holds. The file is not opened for appending, because Windows does not let such a handle cut the file; the
  hub keeps the position itself. It is the only writer.
- **Before the log is open,** and when Node itself dies, the text is in `logs/hub.stderr.log`. `start` appends to it and
  begins anew above 1 MB.
- **Never in it:** see the spec. For a fault in a request: the route, the class and code of the error, and the lines of
  the stack without the message, because messages quote data (`JSON.parse` does).
- A full disk does not end the hub. `status` shows it.

### 12. Layout

```
apps/hub/src/index.ts                     reads the environment, puts the parts together, --check
apps/hub/src/app/health.ts                the only use case
apps/hub/src/adapters/http.ts             createApi
apps/hub/src/adapters/channel.ts          lock, channel, commands
apps/hub/src/adapters/log.ts
apps/hub/src/adapters/follow-version.ts   part B of decision 7
packages/core/src/installation.ts         which copy, state folder, port (moved from mctl)
packages/core/src/hub-channel.ts          name of the channel, the client, the types of its messages
apps/mctl/src/commands/hub.ts             start, stop, status
```

No `domain/` yet: nothing here is logic of the domain, and an empty folder says nothing. The import rules stay as they
are. `after-switch.js` imports nothing and starts `mctl`, as it does for Chrome. The hub uses from `core` these two
modules and the error classes.

### 13. Specs

A new capability `hub` for its life, `cli` for the commands, `installation` for the switch, `hub-api` for what a client
gets. All of it in `cli` was rejected: the log and "one per folder" are no commands.

### 14. ADR-0015 and D-06

A dated note in ADR-0015: *"`mctl hub stop` and `status` use a channel of the operating system and not the API, so they
have no credential. Only the user's own account, and an administrator, can send a command. It can do two things: ask
what runs, and stop it. Everything else goes through the API with a credential."* D-06 becomes "Decided 2026-12-28:
Hono" in ROADMAP §5, with the numbers of the trial.

### 15. The leftovers of B-113

First, in one commit. The test repository sets `merge.conflictstyle` and `commit.gpgsign` itself. The test of the build
also checks that the settings of the package write to the folder that `package.json` names. The generator accepts a
limit on the length of a list, and still refuses one on a text. The message for a function says to keep it out of
`src/index.ts`.

## The cut

Counted honestly, this is an L: about 900 lines of code, more of tests, and two areas that each need care, the process
and the switch. **I recommend two items.**

| | Part 1: the hub from a checkout (stays B-104, M) | Part 2: the hub in an installed version (new item, S to M) |
|---|---|---|
| Has | Task groups 1 to 7: channel, start, stop, status, HTTP, OpenAPI, log | Task groups 8 and 9: installer, `--check`, decision 7 |
| Proves alone | Starts and stops cleanly on both systems, after a crash, two at once, detached. OpenAPI comes from the contracts | Runs without the checkout, next to a development hub, and follows every switch |
| Specs | `hub`, `cli`, `hub-api` | `installation`, and "side by side" |
| **Not true in between** | An installed `mctl hub start` says that this version has no hub, and exits with 1. So no hub of an old version can be left by a switch | — |

Nothing waits for part 2 but the release (B-110) and B-108. B-114 can start after part 1. After a yes, part 2 gets a
change of its own with its part of these files. Without the cut, both parts are done here, in this order.

## What was tried

On Linux, Node 24.24, with small programs under `/tmp` that are deleted again. To save time, the hub there read
`current.json` every second, and a switch ended a hung hub after 3 seconds and not after 10. The launcher was the real
`launch.js`, and the version without a hub had the real `after-switch.js` of v0.4.0.

| Tried | Result |
|-------|--------|
| Six hubs at once on the file of a killed one, 60 rounds | Only the file: 52 rounds with two or more. With the abstract name: always one |
| Socket path of 184 bytes | `EINVAL`; through `/proc/self/fd` it works, also through a link to the folder |
| Another user connects | `EACCES` |
| Start, with the output read through a pipe | Returns after 0.2 s; own session, no terminal, working directory is the state folder |
| Port in use, crash while loading, two starts at once | Reason printed, exit 1; the last one: both exit 0, one hub |
| Hung hub (endless loop) | `status` after 3 s, `stop` ends it by force after 10 s |
| Every row of the table in decision 7. For the installer of v0.4.0, only what it leaves: `current.json` names v0.4.0 and nothing else runs | As described, the uncovered case too |
| Stop with a request of one second and an idle connection | The request got its answer, and the hub ended right after it |
| The bundle in an empty folder | Answers its health, 80 ms from start to end |
| 18 requests to routes that only the trial had, not bundled | As described in decision 9. Nothing of a refused request came back |
| OpenAPI for health, and with a `POST` | Both valid |
| Log with a limit, with a reader | No line lost between the two files |

## Only Windows can prove

| What | How |
|------|-----|
| The start returns although its output is read, and the hub outlives it | `smoke.mjs` in CI |
| Two at once, a killed hub, one home in two spellings | Integration tests, which run there too |
| `status` and `stop` with a hung hub, also the sixth time in a row (free pipe instances) | Integration test |
| The log is cut while another program reads it | Integration test |
| The old version folder can be deleted after a switch | `smoke-install.mjs` |
| **Not in CI:** no console window appears, also from a Stream Deck key. Another user cannot send a command. A hub that was started as administrator. | By hand, with the steps in the handoff |

## Risks / Trade-offs

- **The process id of a hung hub comes from a file.** → It is used only while the channel is held, and the holder has
  written it. The gap is the moment between taking the lock and writing the file.
- **For up to 15 seconds after a rollback to v0.4.0 the hub still runs.** → Nobody uses it then. A shorter interval
  would run into the time between the switch and part A.
- **The hub gets the environment of whoever starts it,** also that of the installer. → Harmless now. B-302, which starts
  agents from the hub, has to look at it.
- **A process that the hub starts later on Windows shows a console window** unless it says `windowsHide`. → A line in
  `apps/hub/AGENTS.md`.
- **Hono 5 is three weeks old.** → Pinned, behind one file, and most tests go through `createApi`.
