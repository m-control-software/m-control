# Tasks

Written for what the owner chose on 2027-01-01: a window of our own that the installer compiles, and the company laptop first. A test comes
first in each group, and is seen failing. Groups 1 and 2 are done. What only a real screen can show is
a list in the pull request.

## 1. Trials and the choice

- [x] 1.1 The owner ran trials 0 and 1, with the Xeneon. The results are in the backlog (O-19)
- [x] 1.2 The owner answered: 1A, 2B. ADR-0020 is `Accepted`, and ROADMAP §3 names `apps/kiosk`
- [x] 1.3 The trials are deleted, and this change is rewritten for the chosen way. The deltas for `cli` and `installation` come with groups 3
  and 4

## 2. The window

- [x] 2.1 `apps/kiosk`, its rule in `pnpm boundaries`, its guide, its line in `AGENTS.md` and ROADMAP §3
- [x] 2.2 Choosing the screen, as a part without Windows in it (`Screens.cs`), with the tests of "The window is on its screen and on no other".
  Another screen is named with `--screen`. The key of the config follows in 4.1, because it changes a contract
- [x] 2.3 The window: no activation by mouse or finger, topmost, in no taskbar; placed again on a change of the displays, after sleep and
  unlocking, and on a timer; hidden while its screen is away. `--check` names the screen and shows no window
- [x] 2.4 The page in it: signed in through `mctl hub open --no-browser`; its own page while there is no hub; no other address, no new window,
  no keys of a browser
- [x] 2.5 A test with the real WebView2 in the Windows job of CI, with a finger and somebody who types (`scripts/smoke-kiosk.mjs`)
- [x] 2.6 `apps/kiosk/README.md`: what the window is, what it needs, how to name another screen. `scripts/kiosk-try.ps1` starts it from a checkout
  and removes it. `QUICKSTART.md` follows with the installer

## 3. The installer

- [ ] 3.1 The installer compiles the window with `scripts/kiosk-build.ps1`, after it has asked about the WebView2 SDK. A
  failure of either leaves the version in use and says what was wrong. Done when `test/install*.int.test.ts` covers a wrong hash
  and a compiler that fails, and `smoke-install` builds the real one on Windows
- [ ] 3.2 The program lies outside of the versions, and `after-switch.js` replaces it while it runs, after an update and after a
  rollback. It ends the old one with `--stop`. Done when `smoke-install` updates and rolls back with the window running and finds the right one each time
- [ ] 3.3 The delta for `installation`, a dated note in ADR-0016, and the rule for a dependency from NuGet in `CONTRIBUTING.md`

## 4. Autostart

- [ ] 4.1 The commands that turn it on, turn it off and tell its state, through the `change-contract` skill: the delta for
  `cli`, the key of the config that names another screen, never with `--demo`, never from a checkout, and "none for this system yet" on Linux. Done when the tests cover each
  scenario of the spec `autostart` that needs no logon
- [ ] 4.2 The window starts the hub when none runs, without a console window, and never a demo. Done when a test on Windows
  starts the window with no hub and finds the real hub running and no console window of its process tree
- [ ] 4.3 The hub at logon without a window: the program starts the hub before it looks for a screen or for WebView2, goes on without either, and
  the user can turn the autostart on without a window. Done when a test starts it with a screen that is not there, and with no WebView2,
  and finds the hub running and no window
- [ ] 4.4 The program starts the hub again after an unclean end, three times at most, and never after `mctl hub stop`. Done when
  a test kills the hub and sees it back, stops it and sees it stay away, and the delta for `autostart` has the requirement
- [ ] 4.5 `mctl doctor` says whether the autostart is on and whether its entry is the one that would be written now. Done when
  its test covers an entry that was changed by hand
- [ ] 4.6 A dated note in ADR-0015 ("the hub starts at logon": since when, and only once turned on), `README.md`,
  `QUICKSTART.md` and `CHANGELOG.md`

## 5. On the real computer

- [ ] 5.1 The steps for O-15, in the pull request: after a restart the dashboard is on the chosen screen with no step; a tap does not
  interrupt typing; sleep, lock, cable out and in; no console window at logon; the autostart off leaves nothing. Done when the
  owner has run them and the orchestrator has the result
- [ ] 5.2 If B-109 is merged: its real sessions on the strip, a start, an end and a permission prompt within about two seconds.
  Done when the owner has seen the three
- [ ] 5.3 `pnpm format` and every step of `pnpm verify`. The time of the Windows job before and after, in the pull request

## Workflow follow-up

- Archive the change on the branch, with the specs synced.
- If the owner wants the exception about Windows PowerShell 5.1 gone, the orchestrator adds an item for it.
- Tell the orchestrator what B-3xx gets from design.md: how the chat box asks the window for the keyboard.
