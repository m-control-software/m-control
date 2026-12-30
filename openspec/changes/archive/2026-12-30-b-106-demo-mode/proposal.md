# Proposal

## Why

Nothing puts a session on the board of a hub before B-109, and B-109 needs a machine with Claude on it. So the page
(B-123 to B-125), its browser tests (B-107) and the kiosk (B-108) have nothing to show, and no test can say "now this
session waits". A hub that shows made-up sessions closes that gap. It is only safe when nobody can take a made-up
session for a real one, and when nothing of it reaches a real hub: most of this change is about those two.

## What Changes

- **`mctl hub start --demo`** starts a second hub next to the real one, with made-up sessions. `stop`, `status` and
  `open` take the same option, and without it they mean the real hub, as today.
- **The demo has a place of its own:** the folder `demo` inside the state folder, and the port 29642 (installed) or
  29643 (checkout), or `M_CONTROL_DEMO_PORT`. It never reads `M_CONTROL_HUB_PORT`. A real hub refuses a folder that a
  demo has used, and a demo refuses a folder with the state of a real hub.
- **Everybody who can see a made-up session is told:** the page (a label and a frame, on every layout, all the time),
  a client of the stream (`start.demo`), `mctl hub status`, and the log.
- **Scenes.** `--demo=<scene>` chooses what is shown: `day` (eight sessions, and something changes every five seconds),
  `one`, `twenty`, `every-status`, `long-names`, `empty`. Ids, order and texts are the same in every run.
- **A test sets the board** over the local channel: this scene, this frame, at this time. The stream has it within
  milliseconds, and nothing changes by itself after that.
- **The contract gets version 6:** `start` has the field `demo`.

**Not part of this change, and proposed to leave the item:** the folder of recorded payloads and the recorder
(question 5). And nothing here replaces `apps/hub/test/trial-hub.ts`: that hub exists to hang, crash and take sessions
that no real hub would show.

## What a user notices

The owner's yes is the go for the merge only when the result is this:

1. `mctl hub start --demo`, then `mctl hub open --demo`: the browser shows the page of the demo, signed in, and the
   page says DEMO, in the way chosen in question 1, on the strip, the desktop and the ultrawide, in a low window, in
   both themes, before and after the sign-in, and while the hub does not answer.
2. The page of the real hub looks exactly as before, and its commands are as before.
3. Both hubs run side by side. `mctl hub status` describes the real one and adds one line when a demo runs too.
   `mctl hub stop` ends the real one only, `mctl hub stop --demo` the demo only.
4. `mctl hub status --demo` begins with "The demo hub runs. Its sessions are made up."
5. Where the page names a command, it names the one with `--demo`.
6. After any number of starts and stops of the demo, the state folder of the real hub has one folder more, `demo`,
   and nothing else in it has changed.
7. Until B-125 the page shows no session at all, real or made-up: what can be seen of the scenes before that is the
   label, and the sessions on the stream.

## Capabilities

### Modified Capabilities

- `hub`: the place of the demo, the two refusals, what a demo shows, how it is driven, the trial.
- `hub-api`: `start.demo`, and the page carries the same before a sign-in.
- `cli`: `--demo` on `start`, `stop`, `status` and `open`.
- `dashboard`: the page says that its hub is a demo.

## Impact

- **Code:** about 230 lines in `apps/hub` (150 of them the scenes), 70 in `apps/mctl`, 40 in `packages/core`, 10 in
  `packages/contracts`, 50 in `apps/dashboard`; tests about 500. A prototype of all but the page ran with real
  processes (`design.md`, "What was tried").
- **Dependencies:** none.
- **The contract:** version 6, because B-123 took 5. A page of version 5 loads itself again, as for every change.
- **Between versions:** an older `mctl` does not know `--demo` and prints its usage. An older hub that is started on a
  folder of a demo does not know the mark: see "Least sure".
- **Next to B-123 and B-124:** everything outside of `apps/dashboard` can be written while they run. The page part
  needs both merged: [design.md](design.md#the-page-and-the-order-with-b-123-and-b-124) names each file.
- **Documents:** `QUICKSTART.md`, `apps/hub/AGENTS.md`, `apps/mctl/AGENTS.md`, `apps/dashboard/AGENTS.md`,
  `packages/contracts` (generated files), `docs/ROADMAP.md` §7.2 and §7.4, `docs/ai/CODING-GUIDELINES.md` ("Tests"),
  `CHANGELOG.md`.

## Questions for the owner

1. **How does the page say "demo"?** Picture: `q1-how-the-page-says-demo.png`. The colour is the one of a button,
   never the amber of "needs you".
   - a) A label DEMO next to the version. Nothing moves. Small, and a cut-out of the tiles does not have it.
   - b) A band across the top. Cannot be missed. But every tile sits lower than in the real page, so a screenshot of
     the demo is no picture of the real layout, and B-107 and B-125 would check a layout that no user has.
   - **c) The label, and a light frame in the gap around the whole screen (advice).** Nothing moves and nothing is
     covered, so the demo is pixel for pixel the real layout, and every edge of a screenshot shows the frame.

2. **Which command?**
   - **a) `--demo` on the four commands that exist (advice):** `mctl hub start --demo`, `stop --demo`, `status --demo`,
     `open --demo`. It runs in the background like the real hub, so a kiosk and a browser test can use it. It can be
     forgotten: it costs memory and harms nothing, and `mctl hub status` says that it runs.
   - b) One command, `mctl hub demo`, that stays in the terminal, opens the browser and ends with Ctrl+C. Nothing is
     left behind. But a test and the kiosk need a background hub anyway, so this would be a second way, about 60 lines.

3. **What does the demo do when nobody touches it?**
   - **a) It plays (advice):** in the scene `day`, something changes every five seconds, and after half a minute it
     begins again. You see tiles change, an alert come and go. A test that sets a frame stops the play.
   - b) It stands still, as in the mockup, until somebody sets another frame. Calm, but the stream and the motion of
     the page are never seen without a test.
   - c) It plays at the pace of a real day, minutes between changes. Most honest about alerts after 10 minutes, and
     nothing to see in a short look. This can be one more scene later.

4. **Is the demo in an installed version, or only in a checkout?**
   - **a) In both (advice).** About 10 kB in the hub. You can look at a new version on the Xeneon before any agent is
     connected, and somebody you give m-control to sees a full board in a minute. The trial of the installer tries the
     scenes too. The risk is somebody who starts it by mistake: the label, the frame, the other port and the first
     line of `status` are there for that.
   - b) Only in a checkout. `--demo` of an installed `mctl` says so. Nothing to start by mistake, but B-108 and O-6
     then need a checkout on the machine with the Xeneon, or wait for B-109 to see a tile.

5. **The fixtures and the recorder: now, or with the first item that reads one?** The item asks for a folder of
   recorded hook payloads and protocol transcripts, and a recorder. Nothing reads a payload today: there is no ingest
   route (B-202), no observer (B-203) and no driver (B-302), so nobody knows which fields a recording must keep and
   which a scrubber must remove. A real recording needs a machine where an agent runs with hooks: not this one, and on
   the work machine a policy blocks them.
   - a) All of it now. The recorder would be written against shapes that are guessed, and the folder would stay empty
     or get payloads that somebody typed. A typed payload called "recorded" is the one thing that must not happen.
   - b) Now only the folder, the rules and a check that fails for a personal path, a mail address or a token in any
     fixture. Honest, and small (an S). But the check has nothing to check, and its list is guessed too.
   - **c) Move it to the first readers (advice):** B-202 records and scrubs hook payloads, B-203 the files of the
     registry, B-302 the transcripts of a driver; each says in its own proposal what it records, on which machine, and
     who proves that nothing personal is left. The first of them brings the check of b). This item becomes
     "Demo mode". `docs/ai/CODING-GUIDELINES.md` already says where golden fixtures go and that they are scrubbed.

   **With it, a "Done when" that can be checked** (today's cannot: e2e comes with B-107, and the integration tests have
   a hub of their own):
   > Done when: `mctl hub start --demo` shows the same sessions in every run; a test sets a frame and reads it from the
   > stream without waiting; a real hub and a demo of the same copy run side by side, and after both have stopped the
   > folder of the real one has nothing of the demo; each refuses the folder of the other; the page from a demo hub says
   > so in a real browser, and the page from a real hub does not.

   And one sentence more in B-107: "its smoke set runs on `mctl hub start --demo`".

**Decided here, say so if you want it otherwise:**
- The made-up projects are the invented names of the approved mockup (tidepool, gantry, larkspur-api, moss, …).
- The installer and `mctl rollback` leave a demo hub that runs alone. Nothing starts a demo by itself, at logon or
  anywhere else (a rule for B-108).
- The demo needs its own sign-in (`mctl hub open --demo`) and keeps its own list of devices.
- No command changes the scene of a demo that runs, except `mctl hub start --demo=<scene>` again.
- A demo hub will never start anything that reads or drives a real agent (a rule for B-109, B-202, B-203, B-302).
