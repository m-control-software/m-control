# Design

Marks: **[tried]** ran here with real processes, in a copy of the checkout under `/tmp` (Linux, Node 24, the built
bundles of `mctl` and the hub); **[read]** from the code or the specs; **[reasoning]** neither.

## Context

- The board is filled with `Board.putSession()` and nothing in a shipped hub calls it before B-109 [read:
  `apps/hub/src/app/board.ts`, `hub.ts`]. `apps/hub/test/trial-hub.ts` has a test route for it, and stays.
- The page shows no session before B-125. It has one screen (`apps/dashboard/src/app.ts`); B-123 and B-124 replace most
  of it while this change is written.
- A hub is found by its state folder: the lock, the name of the process, the channel and the record are all made from
  the real path of that folder (`systemName()` in `packages/core/src/hub-channel.ts`) [read]. Two folders are two hubs,
  and `mctl` needs nothing else to tell them apart.
- The storage of a browser belongs to the origin, so to the port (B-105, decision 8).

## Goals / Non-Goals

- Goals: the two rules of [What must never happen](#what-must-never-happen); the same sessions in every run; a test that
  sets the board without waiting; every status, long names, and 0, 1, 8 and 20 sessions.
- Non-goals: attention items (B-209), providers (B-401), anything a made-up session can be asked to do (Phase 3),
  recorded fixtures (question 5 of the proposal), a replacement for `trial-hub.ts`.

## Decisions

### 1. A demo is a hub of its own, in a place of its own

`--demo` is an argument of the hub (`index.js --demo[=<scene>]`), read in `apps/hub/src/index.ts` next to `--check`.
`hubStateDir()` and `hubPort()` of `packages/core/src/hub-place.ts` get a third parameter `demo`.

| | Real | Demo |
|---|---|---|
| State folder | `~/.m-control/state`, `state-dev`, or `M_CONTROL_STATE_DIR` | the folder `demo` inside of that one |
| Port | 29640, 29641, or `M_CONTROL_HUB_PORT` | 29642, 29643, or `M_CONTROL_DEMO_PORT` |

- **A folder inside, not next to it:** whatever `M_CONTROL_STATE_DIR` names, the demo is somewhere else, without a
  second variable; a test that removes its folder removes the demo's too. The real hub does not mind a folder in its
  own, and both ran side by side [tried].
- **A variable of its own for the port.** The message for a port in use tells the user to set `M_CONTROL_HUB_PORT`
  "for all your terminals". If the demo read it, the demo would take the address of the real hub whenever that one is
  not running: the bookmark, the kiosk and the storage of the browser all belong to that address. With its own
  variable that takes a deliberate act. `0` works as for the real hub.
- 29642 and 29643 follow the two ports of ADR-0016. Checked against the list of IANA of 2026-12-30, as B-104 did for the
  first two: 29170 to 29998 has no entry. Both are below the dynamic range of Linux (32768) and of Windows (49152), where
  Hyper-V takes its reserved ranges from. No program with one of them as its default was found.
- Rejected: **one hub that can switch to made-up data.** It would put made-up sessions next to real ones on one board,
  in one store and under one address, and every later source would have to know about it.
- Rejected: **a demo without files** (store and devices in memory, as `--check`). Nothing could leak, but a browser
  would have to sign in at every start, and B-107 would test a hub that differs from the real one in its store.

### 2. Each refuses the folder of the other

Looked at three times, by one function of core, `whyNotThisFolder()`: by `mctl hub start` and by the hub before anything is
written there, the log and the record too, and by the hub again after `becomeTheHub()` and before the store is opened. Only
the last look is certain, because a hub of the other kind can come and go while this one starts; the first two keep a
folder untouched in every other case.

- A demo writes the file `demo.txt` into its state folder. Before that it refuses a folder that has `devices.json` or
  `hub.db` and no `demo.txt`: "This folder has the state of a real hub."
- A real hub refuses a folder with `demo.txt`: "This folder belongs to a demo. Start it with `--demo`, or delete the
  folder."
- Both exit with 1 and `mctl hub start` prints the words; after the last look they clear the channel and the record first.
  Nothing is moved or deleted.
- `mctl hub stop --demo` and `open --demo` ask the hub first whether it is a demo, and leave any other alone.

Both ways can only be reached by pointing `M_CONTROL_STATE_DIR` into a demo folder, or by a link named `demo`. Both
were refused, and the folder was as before [tried]. Only the file's presence counts, never its content.

### 3. Who is told, and how

| Who | How | |
|---|---|---|
| A client of the stream | `start.demo: boolean`, in `packages/contracts/src/stream.ts`, never optional. `CONTRACT_VERSION` 6 | the truth for whoever gets sessions |
| The page before it is signed in | `<meta name="m-control-demo" content="%M_CONTROL_DEMO%">`, which the hub replaces with `yes` or `no` as it does the version (B-105, decision 9) | for the label and the commands on the sign-in screen |
| `mctl` | `HubStatus.demo?: true` on the channel (new fields may come there) | `status`, and `start` checks it |
| The log | `started` has `demo: true`. The log is a file of the demo's own folder anyway | |
| A screenshot | the label and the frame, question 1 | |

- **One fact for a hub, not a field of a session.** A hub is all demo or all real (decisions 1, 2 and 8). In Phase 7 a
  dashboard has one stream and one `start` for each hub, and an entity names its hub, so the page can mark every tile
  of a demo hub without a field for it. How it marks them is a question of B-706.
- **Not in the health.** That route says nothing but that the hub works, on purpose (B-114), and the page needs the
  fact before it asks anything.
- **`start.demo` wins over the meta tag** once the page has a `start`: behind a dev server nobody replaces the tag
  (the page reads anything but `yes` as no), and a page can outlive its hub. The page keeps "demo" while the hub does
  not answer.
- `mctl hub start --demo` that finds a hub in its folder whose status has no `demo` fails ("A hub that is no demo runs
  there"), and the other way round. Without that it says "The hub runs already" and exits with 0 [tried, with the
  code of today].

### 4. Scenes and frames

`apps/hub/src/app/demo.ts` (no Node built-in; the clock and the timer are handed in) and `demo-scenes.ts` (data).

- A **scene** is a list of made-up sessions (`first`) and a list of later **frames**, each of which names what changes
  by the place in `first`, or `null` for gone. `frameOf(hubId, scene, frame, at)` gives the whole list of
  `AgentSession` for one frame; `show(board, sessions)` removes what is not in it and puts the rest. Both are pure
  apart from the board, so `frameOf` is unit-tested and usable in `check.ts`.
- **Fixed:** the id of a session is `00000000-0000-4000-8000-` and its place in twelve digits (zod takes it as a UUID
  [tried]); the order; every text; `sensitivity` (`full`, with one `local-only` and one `status-only` in `day`).
  The `hubId` is the one of the hub, as for every session.
- **Not fixed: the times.** A made-up session has an `age` in seconds, as of the frame that brought its status.
  `statusSince = at − (frames since then × 5 s) − age`, and `readAt = at`. With a given `at`, everything is fixed.
- **Playing:** frame `k` is shown 5 s after frame `k−1`, with `at = origin + k × 5 s`, so a status that did not change
  keeps its `statusSince` and only `readAt` moves, as with a real reader. After the last frame it begins again with a
  new origin, a scene with one frame too: it stays fresh, and its waits do not grow. A timer that comes late, because the
  machine slept, begins again at once. Eight sessions are eight messages every five seconds [tried].
- **Only the last sessions of a scene may go.** One that comes back is the last on the board, so any other gap would change
  the order after a round. A test holds that for every frame.
- **Scenes:** `day` (the eight tiles of `docs/design/images/strip-two-waiting.png`, six frames: a permission is
  given, a session asks, one ends and goes, one is done), `one`, `twenty`, `empty`, `every-status` (each of
  `SessionStatus.options`, `stale` with each `lastStatus` and with `null`, `verified` false, each agent and surface,
  `project`, `title`, `branch` and `statusSince` as `null`), `long-names` (a project, a title and a branch that do not fit, for "Names that do not fit" in
  `docs/design/README.md`). Only `day` has frames. An unknown scene keeps the hub from starting, and the message lists
  them. A test checks `every-status` against `SessionStatus.options`, so a new status cannot be forgotten.
- The demo starts before the server listens, so the first stream gets it in its snapshot. (Written here first: after
  `running`. A browser that is signed in already can connect before that.)

### 5. A test sets the board over the local channel

A command `demo` on the channel: `{ "command": "demo", "scene": "day", "frame": 2, "at": "2027-01-01T12:00:00.000Z" }`.
`frame` defaults to 0 and `at` to now. With `frame` or `at`, the play stops; with a scene alone, that scene plays.

- Answers `{ shown: true }`, or an `error` with a `message` for people: `NO_SUCH_SCENE` (it lists the scenes),
  `NO_SUCH_FRAME`, `NO_SUCH_TIME`. After an error the demo goes on as before. A real hub gives no handler, so it answers
  `UNKNOWN_COMMAND` as for any word it does not know [tried].
- `serve()` in `adapters/channel.ts` reads only `command` today, so it hands the parsed request on. A request stays
  below 1024 bytes.
- `packages/core/src/hub-channel.ts` gets `showDemo(stateDir, { scene, frame?, at? })`, built on `askChannel()` like
  `askHubForSecret()`: it asks `status` first, and goes on only when the hub has proven itself and says `demo`.
  `test-support` gets nothing: a test imports it from core.
- Measured: the eight `changed` messages were on the stream 5 ms after the command, and none came in the 6.5 s after
  it [tried].
- **A browser test fixes both clocks:** it sends `at`, and sets the clock of the page (`page.clock` of Playwright) to
  the same time. Then every age on the page is the same in every run. `at` may be in the future: it is a demo.
- Rejected: **a route** (`POST /api/demo/…`). It would be in the contract and in `openapi.json` of every hub. **A
  variable that fixes the clock of the hub:** one more thing that differs from a real hub, for the whole process.

### 6. `mctl hub … --demo`

In `apps/mctl/src/commands/hub.ts`, `runHub()` takes `--demo` or `--demo=<scene>` out of the arguments before it looks
the command up, and computes `stateDir` with it. Every function there works on `copy.stateDir`. What it prints goes through
one place, which writes `--demo` behind every command of `mctl hub`: with a hub that hangs or that has crashed, a message
would otherwise lead from the demo to a command that ends the real hub.

- `start --demo[=<scene>]`: starts the hub file with the same argument. With a scene, it then calls `showDemo()`, also
  when the demo ran already: that is how the scene of a running demo is changed. `=<scene>` on another command is a
  usage error.
- `stop --demo`, `open --demo` (also with `--at` and `--no-browser`): as today, for the other folder. `open` takes the
  port from the hub that answers, as today.
- `status`: for a hub whose status has `demo`, the first line is "The demo hub runs. Its sessions are made up.",
  whichever way it was found. Without `--demo`, when a hub of the demo folder answers, one more line: "A demo hub runs
  too: <address> (mctl hub stop --demo)". One more question on the channel, with a limit of 500 ms; nothing is said
  when it does not answer in time.
- `start --demo` says "OK The demo hub runs: … Its sessions are made up."
- `--after-switch` stays as it is: it never has `--demo`, so the installer and `rollback` see the real folder only.
- `USAGE` gets two lines.

### 7. In an installed version, and in the trial

The demo is part of the one hub file (question 4). `checkHub()` puts every frame of every scene on its board before it
reads the stream, so a scene that the contract refuses keeps a version from being switched to. It opens no file for
that. `readPage()` gets `demo`, and `--check` reads the page with `no`.

### 8. Nothing real in a demo hub

A rule for `apps/hub/AGENTS.md`, checked where it can be: **in a demo hub, only `app/demo.ts` puts anything on the
board.** `runHub()` has one place where sources start (none today); the demo takes that place instead of being added to
it. B-109, B-202, B-203 and B-302 each add to that place and inherit the rule. An ingest route (B-202) answers a demo
hub with a refusal; that is decided there.

## What must never happen

**1. A made-up session is taken for a real one.** Decision 3 covers who can see one. What is left:

- A page behind a dev server before its first `start` has no label, and shows no session either.
- A client that ignores `start.demo`. The field is never optional, so a client built from the contract has to decide.
- A screenshot that is cut to one tile. Question 1, option c, puts the frame on every edge of the screen, not on a
  tile; marking each tile was left out because the demo would then not look like the real board.

**2. Made-up data in a real hub, or a demo in the place of a real one.**

| Case | What happens | |
|---|---|---|
| The real hub runs, the demo starts; and the other way round | Both run. Each `status` and `stop` meant its own; the real one went on as the same process | tried |
| After both have stopped | The real folder has `demo/` and is otherwise as before; `devices.json` had the same hash | tried |
| `M_CONTROL_STATE_DIR` is set | The demo is in `demo` inside of it | tried |
| `M_CONTROL_HUB_PORT` is set | The demo does not read it | decision 1 |
| `M_CONTROL_DEMO_PORT` is the port of a running real hub | The demo does not start: "Port … is in use". It leaves `devices.json` and `hub.db` in its own folder, as any hub that fails there | tried |
| A real hub is started on the folder of a demo | Refused, exit 1, the folder as before | tried |
| A demo is started on a folder with real state (through a link) | Refused, exit 1, the folder as before | tried |
| `mctl hub stop`, `status`, `open` without `--demo` | Mean the real hub, also while only the demo runs: "No hub runs." | tried |
| An install or a rollback while a demo runs | It is left alone, and goes on with its old version, as any hub without its folder can. `status --demo` says "This is not the hub of this mctl" | reasoning |
| The browser | The demo has another port, so its own storage: credential, and later settings and what was closed | read |
| Autostart (B-108) | Starts `mctl hub start` and never `--demo`: a rule for that item | reasoning |
| The devices | A demo has its own `devices.json` and `hub.db`; a browser signs in with `mctl hub open --demo` | tried |

## The page, and the order with B-123 and B-124

Everything outside of `apps/dashboard` touches no file of B-123 or B-124, except `packages/contracts` (see "Traps") and
`scripts/smoke-page.mjs`. The page part needs both merged, because the label lives in the shell of B-124 and the fact
comes through the stream of B-123. **One pull request, merged only with the page part:** a `--demo` on `main` without a
label would break rule 1 on the day B-125 lands.

| File | What |
|---|---|
| `apps/dashboard/src/index.html` | one line: the meta tag |
| `apps/dashboard/src/version.ts` | `isDemoPage(document)`, next to `versionOf()`, and `DEMO_PAGE` to inject it |
| `apps/dashboard/src/hub/hub.ts`, the service that reads `start` | the signal `isDemo`. When a `start` says something else than before, the board is emptied: what is on it came from the other kind |
| `apps/dashboard/src/shell/shell.ts` | the label after the version, in the bar and in the foot of the lane, and the class `is-demo` on the shell |
| `apps/dashboard/src/shell/shell.css` | `.demo-label`, and the frame, `mc-shell.is-demo::before`. Colours `--c-plate` and `--c-on-plate` |
| `apps/dashboard/src/hub/todo.ts`, which shows every command | ` --demo` behind the command (`commandFor()` in `words.ts`) |
| `scripts/smoke-page-demo.mjs` | a demo next to the real hub: the label and the frame in the picture that Chrome draws, everything else in the place that it has on the real page, a clean console, and none of it on the page of the real hub |
| `apps/dashboard/test/` | the words, and that `start.demo` wins over the tag |

- **The frame lies below everything on the page**, in the gap that the shell has around its parts (`--sp-1`). The first idea,
  a layer above the page, would have covered the ring of the focus of a tile at the edge. It is a border and not a shadow,
  because Windows removes shadows in its contrast themes.
- **The label takes no room.** It stands after the version when there is room, and hangs below it when there is not. As a
  part of the line it moved the clock of a strip to a second line, already with `-dev` behind the version or with "PM".
  With `v0.4.0` and a clock of 24 hours it stands after the version in every window, as in the picture of question 1. But an
  installed version is named `0.4.0-1a2b3c4` and a checkout `0.4.0-dev`: there it hangs below, in the bar and on the strip.
  The picture promised both, next to the version and that nothing moves, and with these names only one of them fits.

## What was tried

A copy of the checkout with about 120 lines changed: the two functions of `hub-place.ts`, `--demo` in `index.ts` and in
`mctl`, the mark and the two refusals, `demo.ts` with four scenes, the command on the channel, `demo` in the status.
Not in it: the contract field, the meta tag, anything in the page, `showDemo()` in core (a raw socket stood in), tests.

- Everything marked [tried] above.
- `node apps/hub/dist/bundle/index.js --check` still passes with the demo in the bundle. The scenes were not yet part of
  the check.
- Not tried: Windows, where the names are pipes and not files; nothing here is new for it, but CI decides.

## Least sure

1. **An older hub on the folder of a demo.** A version from before this change does not know `demo.txt`, and
   runs as a real hub on demo state: devices and an audit that a demo made, no made-up session. Reachable only with
   `M_CONTROL_STATE_DIR` pointing into a demo folder and a rollback. Accepted, and said here.
2. **The label depended on two parts that did not exist yet,** B-123 and B-124. Both are merged, and gave what it needs.
3. **A demo that somebody forgets** runs until the machine restarts, and after an update with the page of the old
   version. One line of `status` is all that says so. If that is too little, `--demo` could end by itself after some
   hours; left out, because a kiosk that shows the demo for a day is a use too.
4. **Played frames against real limits.** The alert and takeover limits of the design are minutes; `day` changes every
   five seconds with ages that are set, not lived. Whether B-209 can be shown well this way is open until it exists.

## Traps

1. **`mctl` hands the hub `M_CONTROL_STATE_DIR` as an absolute path, because the hub works in another directory.** With
   `--demo` it has to hand on the folder of the real hub, not the demo's, or the hub looks in `demo/demo`.
2. **The message for a port in use names `M_CONTROL_HUB_PORT`.** For a demo it has to name `M_CONTROL_DEMO_PORT` [tried:
   it named the wrong one].
3. **The last look at the folder comes after the lock and before `openTheStore()`:** before the lock, two starts at once can both
   pass; after the store, the damage is done. Clear the channel on the way out, or the next `status` calls it a crash.
4. **B-123 may also add a field to `start`** (the time of the start, for closed notices). It did, so this change has version 6. Then both raise
   `CONTRACT_VERSION` and both regenerate `packages/contracts/schema/` and `openapi.json`: whoever merges second runs
   `pnpm contracts` again.
5. **`put` twice with the same content sends nothing,** but a new `readAt` is a change. So a played frame sends every
   session, and a frame set with the same `at` twice sends nothing: a test that waits for a message after the second
   one waits in vain.
6. **`--check` must not learn `--demo`:** `index.ts` reads `process.argv[2]` for both. `--check` alone is the trial.
7. **`trial-hub.ts` calls `runHub()` too.** The new option is optional there.

## Documents

`QUICKSTART.md` (one paragraph: how to look at the demo), `apps/hub/AGENTS.md` (decisions 2, 5 and 8 as rules),
`apps/mctl/AGENTS.md` (`--demo` is taken out before the command is looked up), `apps/dashboard/AGENTS.md` (the label is
never hidden by a layout), `docs/ROADMAP.md` §7.2 and §7.4 and `docs/ai/CODING-GUIDELINES.md` (what the demo is for and
what `trial-hub.ts` is for; fixtures as question 5 is answered), `CHANGELOG.md`.
