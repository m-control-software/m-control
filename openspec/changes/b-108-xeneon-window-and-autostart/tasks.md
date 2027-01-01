# Tasks

Nothing below group 1 starts before the owner has answered the questions in design.md. Groups 2 to 5 are written for the
advised answers (`1A 2A`) and for what design.md takes without asking, and are rewritten for any other answer. A test comes first in each group, and is seen
failing.

## 1. Trials and the choice

- [ ] 1.1 The owner runs trials 0 and 1 of trials.md on a Windows computer, and another one where that guide says so. Done when the
  filled table is in the pull request or in the backlog, with the lines of trial 0
- [ ] 1.2 The owner answers the two questions. ADR-0020 becomes `Accepted` with the answers and what the trials showed, and
  ROADMAP §3 names the folder of the client. Done when `test/adr.int.test.ts` passes and the ADR has no open question
- [ ] 1.3 Delete `trials/`, `trials.md` and `test/trials-b108.int.test.ts`, and rewrite design.md, the specs and these tasks for the chosen way: the deltas for
  `cli` (the commands of the autostart, and the exception about Windows PowerShell 5.1 if it changes), and what the
  restart after a crash adds to `autostart`. Done when `pnpm specs` passes and nothing in the change points to a trial

## 2. The window

- [ ] 2.1 The folder of the client under `apps/`, its rule in `pnpm boundaries`, its line in `AGENTS.md` and ROADMAP §3. Done
  when `pnpm boundaries` passes and fails for an import of the monorepo from there
- [ ] 2.2 Choosing the screen, as a part without Windows in it: by the id of the model, an id from the config, none when it is
  absent, none for two, never the primary one unnamed. Done when its tests cover each scenario of "The window is on its screen
  and on no other"
- [ ] 2.3 The window: no activation by mouse or finger, topmost, in no taskbar; placed again on a change of the displays, after
  sleep and unlocking, and on a timer; hidden while its screen is away. Done when the Windows job of CI compiles it and runs it
  with `--check`, which shows no window and names the screen that it would take
- [ ] 2.4 The page in it: signed in through `mctl hub open --no-browser`, never with `--demo`; its own page while the hub does
  not answer; no other address, no new window, no keys of a browser. Done when a test with a hub that is stopped and started
  sees both pages in the log of the window
- [ ] 2.5 `README.md` and `QUICKSTART.md`: what the window is, what it needs, how to name another screen

## 3. The installer

- [ ] 3.1 The installer compiles the window with the compiler of Windows, after it has fetched the WebView2 SDK by its hash. A
  failure of either leaves the version in use and says what was wrong. Done when `test/install*.int.test.ts` covers a wrong hash
  and a compiler that fails, and `smoke-install` builds the real one on Windows
- [ ] 3.2 The program lies outside of the versions, and `after-switch.js` replaces it while it runs, after an update and after a
  rollback. Done when `smoke-install` updates and rolls back with the window running and finds the right one each time
- [ ] 3.3 The delta for `installation`, a dated note in ADR-0016, and the rule for a dependency from NuGet in `CONTRIBUTING.md`

## 4. Autostart

- [ ] 4.1 The commands that turn it on, turn it off and tell its state, through the `change-contract` skill: the delta for
  `cli`, never with `--demo`, never from a checkout, and "none for this system yet" on Linux. Done when the tests cover each
  scenario of the spec `autostart` that needs no logon
- [ ] 4.2 The window starts the hub when none runs, without a console window, and never a demo. Done when a test on Windows
  starts the window with no hub and finds the real hub running and no console window of its process tree
- [ ] 4.3 The window starts the hub again after an unclean end, three times at most, and never after `mctl hub stop`. Done when
  a test kills the hub and sees it back, stops it and sees it stay away, and the delta for `autostart` has the requirement
- [ ] 4.4 `mctl doctor` says whether the autostart is on and whether its entry is the one that would be written now. Done when
  its test covers an entry that was changed by hand
- [ ] 4.5 A dated note in ADR-0015 ("the hub starts at logon": since when, and only once turned on), `README.md`,
  `QUICKSTART.md` and `CHANGELOG.md`

## 5. On the real computer

- [ ] 5.1 The steps for O-15, in the pull request: after a restart the dashboard is on the Xeneon with no step; a tap does not
  interrupt typing; sleep, lock, cable out and in; no console window at logon; the autostart off leaves nothing. Done when the
  owner has run them and the orchestrator has the result
- [ ] 5.2 If B-109 is merged: its real sessions on the strip, a start, an end and a permission prompt within about two seconds.
  Done when the owner has seen the three
- [ ] 5.3 `pnpm format` and every step of `pnpm verify`. The time of the Windows job before and after, in the pull request

## Workflow follow-up

- Archive the change on the branch, with the specs synced.
- If the owner wants the exception about Windows PowerShell 5.1 gone, the orchestrator adds an item for it.
- Tell the orchestrator what B-3xx gets from design.md: how the chat box asks the window for the keyboard.
