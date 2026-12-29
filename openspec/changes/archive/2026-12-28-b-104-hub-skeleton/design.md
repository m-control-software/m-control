# Design

## Context

[proposal.md](proposal.md) says why, and `specs/` what has to be true afterwards. The decisions of the owner of
2026-12-28 are in B-104 and are not repeated as choices here. Much of this was tried outside of the repository, on
Linux: see [What was tried](#what-was-tried). **What the proposal said about Windows was reasoning** from the sources of Node and
libuv; CI has run it since. [What only Windows can prove](#what-only-windows-can-prove) lists it.

## Goals / Non-Goals

**Goals:** a hub that starts, stops and survives a crash the same way on both systems; an adapter that the next parts
only fill.

**Non-Goals:** a supervisor, autostart, credentials, a store, a WebSocket, settings of the hub, the hub in an installed
version (B-116).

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
lock is a pipe of its own: the second hub cannot create the first instance of a name, and nothing stays after a crash.
It could be the pipe of the channel, but then a client could find the channel before the record of the hub is written.
macOS has no abstract sockets, so only the first way is left there, as for an install.

*Rejected:* a file with a process id (ids are used again), a lock through `node:sqlite` (the store comes with B-115),
the port as the lock (it can be changed on its own).

**Which process it is.** The hub also holds a third name, made from the hash and its own process id. Whoever wants to
end a hub by force connects to that name first. Somebody there means: this id is this hub. A hung hub proves it too,
because the system accepts the connection, and an id that now belongs to another program does not have it. That is no
theory: on Windows, the id of a killed hub belonged to another process ten times in 80 rounds.

On Linux the system itself says which process has the lock (`/proc/net/unix` and the open files of the user's processes). So
a hub can also be ended when its record is gone or it froze before it wrote one. Windows has no such list. There the files
of the channel cannot be deleted, but a hub that freezes between the lock and its record cannot be told, and nothing is
ended.

**Who can send a command.** Linux: the file is made with mode 600, with the umask set around `listen`, so there is no
moment with other rights. Another user gets `EACCES` (tried). Windows: the default rights of a pipe let the own account,
administrators and the system write, and everybody else only read. So **the hub sends nothing before it has read a
command**. libuv does not refuse pipe clients from the network; those have to sign in as the same user, and then they
can do more than this.

**The messages.** One line of JSON each way:

```
→ {"command":"status"}   ← {"phase":"running","version":"0.5.0-1a2b3c4","kind":"installed","root":"…","pid":1,"port":29640,"since":"…","logFault":null}
→ {"command":"stop"}     ← the same fields with "phase":"stopping"      the connection then stays open until the process has ended
→ anything else          ← {"error":"UNKNOWN_COMMAND"}
```

`phase` is `starting`, `running` or `stopping`. `port` is `null` until the hub listens. `logFault` is the code of the error
when the log cannot be written, and `null` otherwise. These forms never change, because an older `mctl` has to stop a newer hub and the other way round. New fields can be
added, and a reader ignores what it does not know. No zod: checking two words does not need it, and `mctl` stays fast.
The channel is not a part of `packages/contracts`, because no client of the API sees it.

**Limits.** The hub reads at most 1 kB and waits 2 seconds. A client waits 3 seconds. An error of one connection never
ends the hub: a client that closes early crashed the first trial with `EPIPE`.

**A hub that hangs.** The system still accepts the connection, so "nobody is there" and "does not answer" can be told
apart: only `ENOENT` and `ECONNREFUSED` mean that nobody is there, and `mctl` says "no hub runs" only when the
lock says that too. Without the lock it said so while a hub ran whose `hub.sock` or folder was deleted. A lock without a
channel is also normal for a moment, when a hub starts or ends, so `mctl` first waits for the channel until its limit.
Everything else means that a hub may run. On Windows a hung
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

**A start leaves nothing behind that could become the hub later.** Of two starts, one loses, and its process can still
be loading when the command already sees the other hub. The command ends that process. Without it, a test found a hub
that came up after the first one was stopped, with nobody who had asked for it.

**A second start:** the hub of this copy runs → say so, 0. Another one runs, also one of another checkout → name it, 1.
Two at once → the loser sees the winner on the channel, and both commands exit with 0.

**`hub.json`** in the state folder holds the process id and the version. The holder of the lock writes it before it does
anything else, and a clean stop removes it. It is read in two cases: to end a hung hub, and to say that the last one did
not stop cleanly. It is never used to decide whether a hub runs.

### 3. Clean stop

1. Answer the command. Say `stopping` from now on.
2. Accept no request. Finish the ones that run, for at most 3 seconds, with `Connection: close`. Close idle connections
   at once, and those that become idle. The hub counts the requests of each connection itself: Node does not close one
   that never had a request, and a browser opens some of those in advance. A test met this: the stop took 4 seconds.
3. Write `stopped` to the log. Remove `hub.json` and `hub.sock`.
4. `process.exit(0)`. The lock and the connection of the client are closed by the end of the process and not before it.
   So when `mctl hub stop` returns, the process is gone. Later parts (the store) come between 2 and 3.

After 5 seconds the hub exits with 1. **After 10 seconds `mctl hub stop` ends the process by its id,** and says that
this was not clean. It does so only when the channel is still held and the process proves that it is this hub (decision
1). Otherwise it ends nothing and says so. The owner chose this over a flag `--force` on 2026-12-28.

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

Moved to B-116, with all that belongs to it: the installer, `--check`, `after-switch.js`, `hub-resume` and the hub that
follows `current.json`. The text, and what was tried, is in this file at commit `102ee66`. The number stays, because
B-116 names it.

### 8. The bundle and its checks

- `pnpm build` builds `core`, `contracts`, `mctl`, `apps/hub`. The hub is CommonJS like `mctl`: `tsc`, then `ncc` into
  `apps/hub/dist/bundle/index.js`. That is one file of 260 kB with zod, Hono and the contracts, built in 2.5 s. It ran
  in an empty folder, 80 ms for start and one answer.
- `apps/hub` compiles against the build of the contracts, so the step `build-core` of `verify`, the session hook and the
  setup of Copilot build them too.
- **`pnpm smoke`:** start with the output read through a pipe, health, status, a second start, stop, with the bundle of
  the checkout in a throwaway home.
- **The pull request has the time of CI** before and after.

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
| A client that still sends | The hub reads on for up to half a second or 1 MB before it answers. A client that is hung up on while it sends can lose the answer; CI on Windows showed that |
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
- **Never in it:** see the spec. For a fault in a request: the route, the class and the code of the error, and
  the places of the stack in files of the hub and of Node. Every part of an error can hold what was sent, so a code has to be
  one of the system, of Node or of our own, and the names of functions are left out.
- A full disk does not end the hub. `status` shows it.

### 12. Layout

```
apps/hub/src/index.ts                     reads the environment, puts the parts together
apps/hub/src/app/health.ts                the only use case
apps/hub/src/hub.ts                       the life of the hub: start, stop, crash
apps/hub/src/adapters/api.ts              createApi, the only file with Hono itself
apps/hub/src/adapters/server.ts           the port, and the end of all connections
apps/hub/src/adapters/channel.ts          lock, channel, commands
apps/hub/src/adapters/log.ts
packages/core/src/installation.ts         which copy (from mctl)
packages/core/src/hub-place.ts            its state folder and port
packages/core/src/hub-channel.ts          name of the channel, the client, the types of its messages
apps/mctl/src/commands/hub.ts             start, stop, status
apps/hub/test/trial-hub.ts                the hub with faults on request, for the tests of processes in test/
```

No `domain/` yet: nothing here is logic of the domain, and an empty folder says nothing. The import rules stay as they
are. The hub uses from `core` these three modules and the error classes.

### 13. Specs

A new capability `hub` for its life, `cli` for the commands, `hub-api` for what a client gets. All of it in `cli` was
rejected: the log and "one per folder" are no commands.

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

The first version of this proposal was an L. On 2026-12-28 the owner agreed to cut it: this change is the hub of a
checkout, and B-116 the hub in an installed version. In between, an installed `mctl hub start` says that its version has
no hub, so a switch of the version cannot leave an old hub behind.

## What was tried

On Linux, Node 24.24, with small programs under `/tmp` that are deleted again. The trials of a switch are at commit
`102ee66`.

| Tried | Result |
|-------|--------|
| Six hubs at once on the file of a killed one, 60 rounds | Only the file: 52 rounds with two or more. With the abstract name: always one |
| Socket path of 184 bytes | `EINVAL`; through `/proc/self/fd` it works, also through a link to the folder |
| Another user connects | `EACCES` |
| Start, with the output read through a pipe | Returns after 0.2 s; own session, no terminal, working directory is the state folder |
| Port in use, crash while loading, two starts at once | Reason printed, exit 1; the last one: both exit 0, one hub |
| Hung hub (endless loop) | `status` after 3 s, `stop` ends it by force after 10 s |
| Stop with a request of one second and an idle connection | The request got its answer, and the hub ended right after it |
| The bundle in an empty folder | Answers its health, 80 ms from start to end |
| 18 requests to routes that only the trial had, not bundled | As described in decision 9. Nothing of a refused request came back |
| OpenAPI for health, and with a `POST` | Both valid |
| Log with a limit, with a reader | No line lost between the two files |

## What only Windows can prove

| What | How |
|------|-----|
| The start returns although its output is read, and the hub outlives it | `smoke.mjs` and the integration tests. CI has proven it |
| Two at once, a killed hub, one home in two spellings | Integration tests, which run there too. CI has proven it |
| `status` and `stop` with a hung hub, also many times in a row (free pipe instances) | Integration test. CI has proven it |
| The log is cut while another program reads it | A test with a reader. CI has proven it |
| **Not in CI:** no console window appears, also from a Stream Deck key. Another user cannot send a command. A hub that was started as administrator. | By hand, with the steps in the handoff |

## Risks / Trade-offs

- **The hub gets the environment of whoever starts it.** → Harmless now. B-302, which starts agents from the hub, has to
  look at it.
- **A process that the hub starts later on Windows shows a console window** unless it says `windowsHide`. → A line in
  `apps/hub/AGENTS.md`.
- **Hono 5 is three weeks old.** → Pinned, behind one file, and most tests go through `createApi`.
