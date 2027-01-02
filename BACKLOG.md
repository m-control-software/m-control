# Backlog

Every piece of planned work, its order and its status. **Status lives here
and nowhere else.** Phases, target architecture and open decisions (D-xx) are
in [docs/ROADMAP.md](docs/ROADMAP.md).

## Conventions

- **Entry format**

  ```
  ### B-NNN · Imperative title
  `status` · size · deps: B-xxx, D-xx
  What and why, in one to three lines.
  Done when: observable acceptance criteria.
  ```

- **Script:** `pnpm backlog` shows progress and what can start; `pnpm backlog
  set <id> <status>` changes a status. Only the orchestrator changes statuses
  (`orchestrate` skill), so parallel sessions never conflict on this file.
- **Status:** `todo`, `doing`, `blocked` (say on what), `done`, `dropped`
  (say why), `idea` (not accepted yet; ideas live at the bottom).
- **Size:** `S` is about one agent session, `M` is two or three, `L` must be
  split before it starts.
- **Order:** work phase by phase, top to bottom within a phase, unless `deps`
  say otherwise. A phase ends with its exit item.
- **Specs:** an item that changes behaviour gets an OpenSpec change named
  `b-NNN-<slug>`. When one is needed, and when not: the `implement-item` skill.
- **Deps:** `B-xxx` waits for that item, `D-xx` for a decision in ROADMAP §5
  that must be marked **Decided** first, `O-n` for an action in "Waiting for the
  owner" that must be ticked first. Text after a `;` is a note, for example
  the decision an item settles itself.
- **IDs never change.** New items take the next free number in their phase
  range, or `I-NN` for ideas. Don't renumber.

---

## Waiting for the owner

Things only the owner can do. The orchestrator asks about the open ones at the
start of every session and ticks them off here. An action that an item lists in
its `deps` comes back by itself: `pnpm backlog` shows it as soon as nothing else
holds that item back.

- [x] **O-1** · Work machine: agent-sources probe. Done 2026-12-22; results in
  B-024. What it left open is O-8.
- [x] **O-2** · Home PC baseline: not needed. Decided 2026-12-22: m-control is used
  on the work machine only for now. If a machine that already has m-control is ever
  updated, run [docs/prompts/machine-baseline.md](docs/prompts/machine-baseline.md)
  there in BASELINE mode first. A fresh install has nothing to compare with.
- [x] **O-3** · Work machine: compare run on v0.3.0. Done 2026-12-22, on Node 24.21.
  Clean: Stream Deck and Logi dry runs, `doctor` and hooks are identical, and
  `agent-status` now finishes. Two differences, both harmless: chrome-bridge would
  rewrite its launcher because the tools root is spelled `C:` instead of `c:`, and
  one client-local script was edited.
- [x] **O-4** · Market research in separate agents. Done 2026-12-22: four reports,
  merged in B-029.
- [x] **O-5** · Decide D-02 and D-03. Done 2026-12-22: Node 24 LTS and pnpm.
- [x] **O-6** · **Done on 2026-12-31,** on the real Xeneon with the demo of f2ab688, with a browser in full screen: a finger hits every button; the smallest text is readable from the chair; in a dark room it is a little too bright, by day
  and with a light on it is right (I-27); the pulse helps, and is a little weak in strong light, which may be better so (O-17); everything in the settings fits without scrolling. **A tap takes the focus from the window that he types
  in** (B-108). The red alert and the second before Approve are not built yet, so B-209 and B-303 show them again.
  Connect the Xeneon and look at the approved design on it, before B-108 starts. Moved
  on 2026-12-27 from B-102: the owner connects the screen when there is something to run on it, and
  sizes, brightness and motion are tokens, so what is wrong gets corrected in one place. If the
  dashboard already runs by then, judge that instead of the mockup: best after B-111, when it has tiles and the settings. For the mockup, any
  Windows computer will do: open `docs/design/mockup.html` in a browser, F for full screen,
  H to hide the bar. Check that a finger hits the smallest buttons, that the smallest text is
  readable from the chair, that a full strip in the evening is not too bright, that the slow
  pulse helps, and that the one-second wait before Approve feels right. Say also what you
  think of the settings screens and the red failure alert: they came after the approval.
- [ ] **O-7** · Ask the client and the employer about D-15. Not urgent: it
  blocks only Phase 7. If O-9 comes first, ask both in one conversation.
- [x] **O-8** · Work machine: second agent-sources probe. Done 2026-12-22; results
  in B-024.
- [ ] **O-9** · **Not yet.** Ask an owner of the work Claude organization to allow
  one hook, when B-214 is next. By then the hook exists, so the request can be exact:
  - one `PermissionRequest` hook, added to the
    [managed configuration](https://code.claude.com/docs/en/server-managed-settings)
    itself. The lock on all other hooks stays on;
  - for one group only, if the plan allows it (Enterprise does; on Team one
    configuration applies to everybody);
  - attached: the exact command, the script's source, and what it reads and sends
    (loopback only). Offer to keep the script in a folder only an administrator can
    change.
  If the answer is no, nothing else is lost: status, notifications and sessions
  started from the dashboard do not need it. Never work around the policy.
- [x] **O-10** · Push the tag `v0.3.0`. Done 2026-12-22; it points at `d23706b`.
- [x] **O-11** · Folded into O-12 on 2026-12-23: its baseline is step 1 there.
- [x] **O-12** · **Batch check on the work machine, once Phase 0 code is done.** Done 2026-12-27; the
  results are at the end. Decided 2026-12-23: items merge on green CI and an accepted verification, and what only this
  machine can show collects here. Until then, no `git pull` and no install there: it
  stays on v0.3.0. The orchestrator adds a line for every such item before marking it
  `done`. The laptop is within the owner's reach, so it goes in parts: the orchestrator gives the
  commands for one part, the owner pastes the result back, then comes the next. In this order:
  1. **Before pnpm.** Copy `config.json` first (it holds tokens; delete the copy at the
     end). In the checkout, `git status --short` shows nothing. Run `git fetch`, check out the
     last commit before B-007 (`704bc8f`), run
     `scripts/install.ps1`, then
     [docs/prompts/machine-baseline.md](docs/prompts/machine-baseline.md) in BASELINE
     mode. **B-005:** start the installer in Windows PowerShell 5.1 (`powershell`, not
     `pwsh`). It says "OK Node.js detected: v24…" and goes on.
  2. **B-030**, during that install: it says "Tools root already registered", the config
     is byte for byte the same, and `mctl list` warns about no duplicates.
  3. **B-031:** the table in pull request #10, run with the installed `mctl`, so without
     its worktree steps. The list matches the open terminals, VS Code panels and desktop
     sessions; `verified` is true for each; `statusUpdatedAt` changes only when the status
     does.
  4. **B-002:** `yarn test` in a shell without administrator rights, with the Stream Deck
     app closed: the Snipping Tool, WindowsApps and Logi Options+ cases pass.
     **B-032:** then open the app and run
     `yarn vitest run tools/artifacts/stream-deck/test/check-mode.test.ts`: it passes too,
     because the tool refuses to install while the app runs.
  5. **B-027**, still before pnpm: `mctl run stream-deck check=true --json` twice, with no
     pack edited. `buildHash` and every `pageHashes` entry are equal, and there is one for
     each page. Change one key title in a pack: only its page and `buildHash` differ. Undo
     it: the first hashes come back.
  6. **B-028**, still before pnpm: install the profile for real (`mctl run stream-deck`, app
     closed; it makes a backup). The Snipping Tool key opens the tool, a second press brings
     it to the front, and a long press closes it. If one fails, restore the backup.
     **B-035:** in Windows PowerShell, `Get-StartApps | Where-Object AppID -like
     '*ScreenSketch*'` lists `Microsoft.ScreenSketch_8wekyb3d8bbwe!App`. Any Windows
     computer will do for this one.
  7. **B-007 and B-025, newest `main`.** From here on the installed `mctl` no longer uses the
     checkout (ADR-0016). In Windows PowerShell 5.1.
     - **Copies for the way back:** in `%USERPROFILE%\.m-control`, copy `mctl.js` to
       `mctl.js.before-b025` and `config.json` to `config.json.before-b025` (it holds tokens;
       delete both at the end).
     - **Install:** in the checkout: `git status --short` shows nothing, `git switch main`,
       `git pull --ff-only`, `npx get-pnpm`, a new terminal, `pnpm pm clean`,
       `.\scripts\install.ps1`. It says "OK pnpm detected: 12.30.1", "OK Switched to
       0.3.0-…", "OK Took the tools of a checkout out of paths.toolsRoots: …" with the
       `tools` folder of the m-control checkout and no other folder, and "Installation
       Complete!". A line "WARN tools.….packDirs in the config holds a path in a checkout", or
       the same with `paths.toolsRoots`, is not a failure, but tell the orchestrator: that
       setting still changes with the branch.
     - **What runs:** in a new terminal, in another folder: `mctl --version` shows
       `mctl 0.3.0-<commit>` and "installed: …\.m-control\app\0.3.0-<commit>"; `mctl list` shows
       the same tools as before, the personal ones too, with no "[warn]" line;
       `mm run hello-world` says "Hello".
     - **The config:** `config.json` differs from the copy only in `paths.toolsRoots` (and in
       white space).
     - **The shared pack only once:** if `tools.stream-deck.packDirs` names the `specs` folder of
       `stream-deck` in the checkout, remove that entry now. The tool always reads its own `specs`,
       and since the install that is another copy. With the entry, `mctl run stream-deck` stops with
       "Pack id 'shared' is declared twice". It comes from an old example (B-020).
     - **Another branch changes nothing:** in the checkout, `git switch --detach 704bc8f`. In the
       other terminal, `mctl --version` and `mctl list` answer the same as before, also with the
       same tool versions. Then `git switch main`.
     - **Chrome, once:** `mctl run chrome-bridge action=install`. In `chrome://extensions`,
       "Load unpacked" with `%USERPROFILE%\.m-control\chrome-bridge\extension`. There is still
       one m-control extension, its id is still `dgngghofokeolbfnhajhdloajhbggalo`, and its
       source is the new folder. If there are two, remove the one from the checkout. Ctrl+Shift+Y
       still saves one YouTube tab as an mp3. Then `mctl run chrome-bridge action=install
       check=true --json` shows only `unchanged`.
     - **Claude hooks, only if the baseline (step 1) found `claude-session-hook.js`** in
       `~/.claude/settings.json`: `mctl run agent-status setup=claude-hooks`. The commands there
       now name `.m-control\app\launch.js" --hook`, and a new Claude Code session starts without a hook
       error. For a second profile (`CLAUDE_CONFIG_DIR`) change the command by hand: the tool only
       knows `~/.claude`.
     - **Rollback, first try:** `mctl rollback` says "nothing was changed: … is the only version
       installed". That is right: there is no version before this one yet.
     - **Rollback, for real:** in the checkout, `git switch -c try-rollback`,
       `git commit --allow-empty -m "try"`, `.\scripts\install.ps1`. `mctl --version` shows the
       new commit. `mctl rollback`: it shows the first one again. `mctl rollback` once more, and
       again: forward and back. Then `git switch main`, `git branch -D try-rollback`. The version
       that runs is the one of `main`.
     - **B-007:** Claude Code edits a badly formatted `.ts` file in the checkout: it ends up
       formatted, and the session starts without a hook error.
     - **If it fails:** copy `mctl.js.before-b025` over `mctl.js` and `config.json.before-b025`
       over `config.json`, and `git switch --detach 704bc8f` in the checkout. Everything runs from
       the checkout again, with no build. The Chrome steps above need no undoing: the host then
       runs the old `mctl.js`. The folder `app` can stay; the next install uses it.
  8. **Compare:** the same prompt in COMPARE mode. Only what pnpm and later items changed on
     purpose may differ. Changed on purpose by B-038: `missingPlugins` and `missingBin` are new in
     the stream-deck result, with one warning for each plugin or command that is really missing.
     `buildHash` and `pageHashes` are the same as before.
     Changed on purpose by B-025: `mctl.js` is a small launcher, and there is an `app` folder;
     `mctl.cmd` and `mm.cmd` are the same. `doctor` starts with an "Installation" section, and its
     tools root is `…\.m-control\app\0.3.0-<commit>\tools`. The checkout is gone from
     `paths.toolsRoots`, and nothing else. `chrome-bridge` is 0.2.0: its launcher names
     `app\launch.js` and not the checkout, `extensionDir` is the new folder, `extensionChanged` is new,
     `mctlCurrent` is gone, and `changes` has a fourth entry of kind `folder`. `agent-status` is 0.6.1
     (B-039).
     The spec files in the `stream-deck` log lie in the `app` folder. The `logi-options` dry run is the
     same as before.
  9. **B-038:** `mctl run stream-deck check=true --json`. `missingPlugins` is `[]`, or names only
     plugins that the Stream Deck app does not have either; `null` is a failure. `missingBin` is
     `[]`, or names only commands that `where.exe <name>` does not find. Then add
     `"com.example.not-installed"` to `requires.plugins` of one pack and run it again: one more
     warning names it and that pack, and the hashes are the same. Undo the edit.
     **B-037, B-039:** `mctl run agent-status` with the real tokens. The Cursor and GitHub sources
     report as before, and neither says "does not have the form that the API promises". Any computer with the tokens will do for this one.
     **B-039:** `mctl run hello-python name=MICHAŁ` greets with every letter. The installer of step 7 said
     "OK Already in PATH", and `(Get-Item HKCU:\Environment).GetValueKind('Path')` gives the same before
     and after it. "String" is no failure: an earlier install or another program changed it.
     **B-015:** in Windows PowerShell 5.1, copy `tools\misc\hello-world` of the checkout to
     `$env:TEMP\bom\misc\hello-world`. There, `$m = Get-Content manifest.json -Raw`, then
     `Set-Content manifest.json $m -Encoding UTF8`. In that window, set
     `$env:M_CONTROL_TOOLS_ROOT = "$env:TEMP\bom"`: `mctl list` shows `hello-world` with no "[warn]"
     line, and `mctl run hello-world` says "Hello". Any Windows computer with `mctl` from step 7 will
     do for this one. Close the window and delete the folder.
     **B-018:** any Windows computer with a checkout of `main` will do, after `pnpm install`. In
     PowerShell, in the root of the checkout:
     `$h = "$env:TEMP\mctl-stand-in"; New-Item -ItemType Directory "$h\.m-control"`, then
     `Set-Content "$h\.m-control\config.json" marker; $old = $env:USERPROFILE`, then
     `try { $env:USERPROFILE = $h; node scripts/mutation.mjs } finally { $env:USERPROFILE = $old }`.
     The score is about 77%, `$h` holds nothing but the config with "marker", and `$env:TEMP` has no
     folder `mctl-mutation-*`. Delete `$h`. Never start Stryker in another way.
  10. **B-020, the employer's Stream Deck pack:** it is in `m-control-personal`, and ADR-0009 no longer allows
     that. Decided 2026-12-26: it moves to a directory of the employer on this machine. First
     `mctl run stream-deck check=true --json`. Copy the folder of the pack there, and in
     `tools.stream-deck.packDirs` of `config.json` replace its path by the new one, at the same
     position. Run it again: there is no new warning, and `buildHash` and every `pageHashes` entry are the same.
     Then tell the orchestrator, who removes the folder and its mentions from `m-control-personal`. In
     the same change, its README loses the `specs` folder of the checkout in the example of `packDirs`,
     and its `CLAUDE.md` the sentence that the Logi Options+ agent must be closed first. If something
     differs, put the old path back.
  11. **Clean up:** delete the copy of `config.json` from step 1, and `config.json.before-b025` and
     `mctl.js.before-b025` from step 7. The first one and the second one hold tokens.
  **Results, 2026-12-27:** all steps pass, and every "open until O-12" in this file is settled. The compare found
  no regression. The profile is installed with the same `buildHash`, its Snipping Tool key holds no version
  number, and the key works. The employer's pack has moved with the same hashes, and `m-control-personal` no
  longer has it. The copies of the config are deleted. One check failed: the format hook of B-007 did nothing and
  said nothing, because PowerShell put a BOM in the pipe. B-041 repaired it, and it passes there now.
  The GitHub source of `agent-status` stays without a token, so it is not checked with a real one: the owner decided
  that on 2026-12-27. One check waits for a chance and holds up nothing: the format hook in a real session, on a
  computer where Claude Code runs the hooks of a project.
- [ ] **O-13** · **Not before 2027-04-01.** The first gate review (ROADMAP §7.5). Ask the orchestrator for it:
  it lists every step of CI with its time and what it caught since 2026-12-26, and you decide what goes.
  Set the date of the next one here, three months later.
- [x] **O-14** · Done 2026-12-28. Push the tag `v0.4.0`: a cloud session cannot. In the checkout, on any computer:
  `git switch main`, `git pull --ff-only`, `git tag -a v0.4.0 a11e4d0 -m "m-control v0.4.0"`,
  `git push origin v0.4.0`. Then B-021 is done, and B-104 can start.
- [x] **O-15** · **All eleven parts are done on 2026-12-31;** one fault found, the ring of the keyboard focus in the settings (B-134). **Check by hand on Windows, once the hub is in an installed version** (B-116). CI cannot see any of
  this. The orchestrator adds a line for every item that needs one, and gives the commands for one part at a time.
  **Parts 1, 3 and 4 are done** (2026-12-30, on 2f37b0e, with Node 24.21 and Python 3.12): all as expected, says the owner. **Part 2 is done** (2026-12-31, on 14a94bd): all as expected, Git Bash too. **Parts 5 to 11 are done** (the same day, part 11 on f2ab688; the tiles look good to the owner).
  1. **B-104:** the six steps under "Check by hand on Windows" in #47, from a checkout of `main`. `mctl hub start`
     opens no console window, also from a Stream Deck key, where none may stay. The hub outlives the terminal. Ctrl+C
     ends a hub in the foreground cleanly. **Done.**
  2. **B-116:** the twelve steps under "Check by hand on Windows" in #48, with real installs. They take 15 minutes and
     end on the version of `main`. No window stays, the prompt comes back, and Git Bash gets its output too. **Done.** Git Bash gives
     the prompt back after `hub start` and after the installer.
  3. **B-114:** the steps under "Check by hand on Windows" in #49, from a checkout of `main`. The hub refuses a foreign
     address and a foreign page, only you can read `devices.json`, and a damaged one does not stop the hub. **Done.**
  4. **B-118:** the four commands under "Check by hand on Windows" in #55, from a checkout of `main`. A hub writes a
     deleted `hub.json` again, and `mctl` still knows and stops it. **Done.**
  5. **B-105:** the seven steps under "Check by hand on Windows" in #59, the last ones with the installs of part 2. Your own browser shows
     the dashboard, signed in, without a console window, and a second time adds no device.
  6. **B-124:** with the installed hub of part 2, `mctl hub open` in Chrome or Edge. Install the page with the button in the address bar. The app has
     the m-control icon, also in the taskbar, no address bar, and is signed in. Settings → Dark, then Light: the bar on top follows. Drag its window slowly
     from wide to narrow and back: the layout changes once at each border and does not flicker. Then `mctl hub stop`, close the app and open it again: it shows the
     browser's own "can't be reached" page. `mctl hub start` and Reload bring it back.
  7. **B-123:** with the page open in the browser, `mctl hub stop`: within two seconds the lane says "Can't tell", since when. `mctl hub start`:
     the page is back within ten seconds, without a reload. Then close the lid for a minute and open it: the page is signed in within seconds, or
     says since when the hub does not answer. It never looks as before while the hub is gone.
  8. **B-106:** with the installed hub running, `mctl hub start --demo`, then `mctl hub open --demo`: no console window stays, the page says DEMO and has a light
     frame. The page of the real hub has neither. `mctl hub status` tells of both, `mctl hub stop --demo` ends only the demo.
     Install the page of the demo as an app too: it is called "m-control demo" in the taskbar (B-129), and so is the tab of the demo (B-130).
  9. **B-126:** with the dashboard open in your browser, `mctl hub devices`: the line with "1 page open" has the number that the page says. `mctl hub open` in a second browser, then
     `mctl hub devices remove` with the number of that one: its page says within a second that it is not signed in, and the first page counts one device less.
  10. **B-125:** with the installed hub, `mctl hub start --demo`, then `mctl hub open --demo`: eight large tiles, two of them lit. Point at a name that is cut: it is shown in full. Drag the window low and narrow: the tiles
     become small, the board scrolls at last, and no status and no time is cut. `mctl hub stop --demo`: within two seconds no tile is lit, and each says what it was. The same with `--demo=twenty` and `--demo=long-names`.
  11. **B-111:** needs an install of a `main` with B-111. `mctl hub open`, Settings → Appearance: the font "System" looks right (Segoe UI) and nothing is cut in a narrow window. Choose a theme and a font: a second window of the same
     browser follows, another browser does not. `mctl hub stop`, choose another font: no text disappears, and it comes after `mctl hub start` by itself.
- [x] **O-16** · **Done on 2026-12-31,** on a private computer with Windows 11 and Claude Code 2.1.358: 19 of 19 in the terminal, 2 of 2 in the apps, in `packages/agents/test/fixtures/golden/` (#79). Read by a model that did not write the recorder. What it was: record the sessions of Claude Code (B-133): `node scripts/record-claude-sessions.mjs` in a checkout of `main`, or that one file alone with Node 20 or newer, in PowerShell. 19 steps in
  the terminal, about an hour (an estimate), then `--part=apps` for the desktop app and VS Code. Attach the file in the session of the orchestrator; a model that did not write the script reads it before the commit. One recording for B-109 and B-203: the list is in B-133. In an empty folder, with made-up prompts. Best on a private Windows
  computer that has Claude Code, because this repository is public. The work machine only for what differs there, which is that a policy blocks hooks.
- [ ] **O-17** · **A round of feedback after real work, before B-209 and B-212 start.** From the owner (2026-12-31): with made-up sessions he cannot say yet what matters most to him in real work. So after about a week with the real
  sessions of B-109: what did he look for and not find, what was in the way, what was too small or too loud, which sessions did he miss? The orchestrator asks, holds the answers against `docs/design/README.md`, and changes
  the brief before the attention engine and the order of the tiles are built.
- [ ] **O-18** · **Done on GitHub and on the first computer on 2026-12-31; the merges since then have the `noreply` address. Open: the checkout on the second computer.** Commit with the `noreply` address of GitHub, before B-135 is merged. On github.com, under Settings → Emails: "Keep my email addresses private" and "Block command line pushes that expose my email". A merge
  on the site or by an agent then gets that address too. In every checkout of this repository: `git config user.email <the noreply address from that page>`. After the merge of B-135 also `git config core.hooksPath .githooks`.
- [x] **O-19** · **Done and answered on 2027-01-01 (B-108, #82): 1A, a window of our own that the installer compiles, and 2B, the company laptop first.** Trials 0 and 1 ran there, with the Xeneon. On 2B: the Xeneon is mostly on that laptop, so the window
  has to work there first, as D-01 says; the private computer comes later.
  Trial 0: `FullLanguage`, no elevated shell, .NET Framework 4.8.1 with `csc.exe`, WebView2 159, Smart App Control off, AppLocker for programs in audit mode, which blocks nothing and can write an entry in its log.
  Trial 1, a window compiled there and signed by nobody: letters go on arriving in Notepad after a tap; a tap presses, a finger scrolls; the taskbar is covered and nothing is cut; it is there after Win+L; with the cable out it is on no other monitor, and back within 3 s. No console window, no word of an antivirus.
  The Xeneon is `CRXED00`, 2560 × 720 at 100 %. Windows asked 32 times for a finger and never for the mouse. WebView2 took 410 MB in 6 processes. **One thing to explain first:** the window had the keyboard once in each of two runs, 57 s and 15 s after its start. The owner noticed nothing, and letters went on arriving. It was not Win+L. Explained on the same day by a test that taps in CI on Windows (run 53188999616, WebView2 158): at the first tap a message inside of the program of the window comes, which the log of the trial took for the keyboard. The other window kept it, and 418 of 418 letters arrived.
- [x] **O-20** · **Done on 2027-01-01, on the company laptop,** from a checkout of `main`, with pictures: a real session in a terminal went through "Idle", "Needs permission", "Working" and "Ended", and the page said "1 of 1 read clearly", so the helper for start times works there. The owner is very happy
  with it. Not reported, and no reason to wait: `/clear`, a forced end, the desktop app and VS Code, and that the helper is gone after a stop.
- [ ] **O-24** · **See "Done" on the company laptop (B-203), on `main`, about 10 minutes.** The steps are in #86. First of all: a finished answer says "Done" (until B-140: "Done, not read"); `/config` after it changes nothing; a command that runs on in the background does not keep it at "Working". Then `node scripts\measure-sessions.mjs --logs`,
  which prints numbers only. The week of O-17 can begin after that.
  **2027-01-01: it looks right to the owner; its words are "Done" since B-140. Open: the numbers of the last command.**
- [x] **O-21** · **Done on 2027-01-01:** the owner was sent the pictures of B-217 (#85) and gave the merge free. He named no letter for its question, so the words are those of the advice, a, until he says otherwise.
- [x] **O-22** · **Answered on 2027-01-01 (B-203, #86): 1A, 2A.** "Done, not read" at once, also while a command still runs, and no line of text on a tile. The third question, when the week of O-17 begins, is not answered yet and holds nothing up.
- [ ] **O-25** · **Only if you use more than one config folder of Claude Code: see them on the board (B-208),** on `main`, about 10 minutes. QUICKSTART, "Several config folders of Claude Code", has the lines for the config. Then `mctl doctor` lists both by their numbers,
  a session of each has its word in the line of the title, and the Task Manager shows one `powershell.exe` below the hub. With one folder there is nothing to do.
- [ ] **O-26** · **Turn on the autostart on the company laptop (B-108), on `main`, about 15 minutes, with the Xeneon.** The eleven steps are in #92 under "Steps for you". Install with `pwsh -File scripts\install.ps1` and answer `y` to the
  download, `mctl autostart on`, restart. Within a minute the dashboard is on the Xeneon without a step, and no black window shows at any moment. Then typing while you tap, Win+L, sleep, the cable. To turn it off: `mctl autostart off`.
- [ ] **O-27** · **Look at the open session (B-211, #90), and try it with its two buttons (B-142, #93).** The pictures first. Then one build of the branch of #93 has both: the steps are in #93, about 20 minutes, from a checkout. **Read the paragraph about the antivirus there before the buttons:** nobody has tried them on a
  company laptop. Your yes merges #90, and #93 after it. Two questions wait for an answer: does a view that nobody closes stay open (#90), and does "Show the terminal" stay as it is (#93).
  **2027-01-02: he has looked at the pictures of #90, and it is merged (66e0333). A view that nobody closes stays open (A).** The two buttons he tries on his private computer first. Open: his try, and whether the reserved key stays (#93).
- [x] **O-23** · **Answered on 2027-01-01 (B-208, #87): A.** The word of a profile is in the line of the title, on every tile.
- [x] **O-28** · **Answered on 2027-01-02: C, both parts of B-202, and at once.** He works most with Grok Build (Cursor) and Claude Code, and less often with GitHub Copilot and Codex. He was told that part 2 alone changes nothing on the board where a policy blocks the hooks of Claude Code, and that Grok Build has no tiles yet.
  **Also answered: the order after it is B-205, B-204, B-206.** He uses the desktop app of Grok Build, its Agents window. Codex is not on the company laptop; he plans it on his private computer, also to work on m-control, so B-206 is wanted. A hook alone may make a tile wait, marked "probably".
- [ ] **O-29** · **Run the probe of Grok Build on the company laptop (B-205, #99), about 10 minutes.** The version to run is 9154a60: written by Opus, checked by Fable with made-up data, harmless there, and never run against the real app. In the checkout, with `git status --short` empty: `git fetch origin`, `git switch --detach 9154a60`,
  `node scripts/probe-grok-build.mjs`, then `git switch main`. The guide is `docs/prompts/grok-build-probe.md` there. He hands over the report as a file, and of the list at the end only words of the app. It decides what B-205 can show. Then three questions of the design wait for an answer.
- [ ] **O-30** · **Any computer: delete the branches that are done.** `git push origin --delete b-143-leftovers-of-b-108 b-108-probe b-142-probe`. The cloud may not delete branches. After the merges of #90 and #93 theirs too.

---

## Phase 0 · Groundwork

Make the repo safe to change, coherent, and ready for agent-driven work. The
only behaviour changes are repairs of faults the baseline found.

**What blocks Phase 1 code:** B-001 to B-008, B-013, B-024, B-025, B-026 and
B-029.
The other items can finish in parallel, but before Phase 1 closes. The design
work in B-101 has no dependencies and can start right away.

#### Safety net and repairs

### B-001 · Release the current main as v0.3.0
`done` · S · deps: —
ADR-0012 says known-good states are release tags, but there are none. The
CHANGELOG already has 0.2.0, so the next version is 0.3.0. This tag is the
reference point every later regression compares against. Use the `release`
skill.
Done when: the tag `v0.3.0` exists on `main` and the CHANGELOG has the section.

### B-002 · Add a Windows CI job
`done` · S · deps: —
The stream-deck, logi-options and chrome-bridge tests skip on Ubuntu, so CI
never runs them (about 35 tests). The repo is public, so Windows runners are
free.
Done when: a `windows-latest` job runs `yarn verify` on pull requests and on
pushes to `main`; the 22 tool tests that need only Windows run and pass there.
The 13 in `logi-options/test/protocol.test.ts` need Logi Options+ installed: they
stay skipped in CI and run on the work machine. B-019 adds path filtering later.
Merged on 2026-12-22 as 60f4ede (#9); the first run on `main` is green on both jobs.

### B-003 · Capture a regression baseline on the work machine
`done` · S · deps: —
Before any toolchain change, record what the tools produce on the machine that
uses them: `doctor`, `check=true` dry runs for stream-deck and
logi-options (including client-local packs), chrome-bridge registration,
agent hooks and their paths, and agent-status provider health. This runs
locally from [docs/prompts/machine-baseline.md](docs/prompts/machine-baseline.md).
The output stays on the machine and never enters a repo.
Captured 2026-12-21, no drift in the device profiles. It found four existing
faults: B-022, B-023, B-024 and B-028. The home PC is out for now (O-2).
First compare, 2026-12-22: clean (O-3). The next reference is step 1 of O-12.
Done when: a `baseline` report exists on the work machine. Every later Phase 0
item that touches the toolchain ends with a `compare` run showing no
regressions.

### B-024 · Probe what each agent exposes on the work machine
`done` · S · deps: —
Run on 2026-12-22. Facts that shape Phase 2:
- A managed policy blocks user hooks in Claude Code. That is why the hook registry
  was never written; the hook itself works, but takes 7–12 s. Hooks that the
  Agent SDK registers in process are exempt from that policy.
- `~/.claude/sessions/<pid>.json` shows every live terminal session, with status
  and wait reason, in milliseconds and without hooks. It also holds a credential
  field that must never be copied.
- `claude agents --json` works and starts no background service, but takes 5–9 s
  (median) and up to 15 s per call.
- Copilot CLI: hooks are not restricted; 6 of 7 in-use locks were stale.
- Cursor's `agent ls` needs a terminal, so it is not a source.
- The hub can probably start at logon without admin rights. Ports 47800–47820 are
  free and not reserved by Windows.
A second probe the same day (O-8) added:
- A permission prompt shows as `waiting` / `permission prompt`; after a deny the
  session is `idle` and `waitingFor` is gone.
- VS Code and desktop-app sessions of Claude Code are in the registry too;
  `entrypoint` tells them apart. In VS Code the file appeared about 14 s after the
  process started, and no process starts before the panel is first shown.
- `procStart` is the process start time as a Windows FILETIME string, and matched
  exactly for three processes. One lookup takes about 1 ms in a PowerShell that is
  already running; starting PowerShell is the slow part.
- A Copilot chat in VS Code writes the same session folder as Copilot CLI, and its
  last event at a tool confirmation is `permission.requested`.
- VS Code 1.148 publishes its agent-host endpoint; 3 of 4 entries were stale.
- Cursor's newest chats can be found through an index (`recency`). Whether its
  database shows a wait is still unproven. No Grok Build 1.x files exist there.
Done when: each question has a recorded answer, and the integration matrix in
ROADMAP §3 is corrected to match.

### B-029 · Sweep the market, then decide: build, fork or adopt
`done` · M · deps: —; decides D-16
Four reports, merged into
[docs/research/2026-12-22-market-research.md](docs/research/2026-12-22-market-research.md),
with the claims our plan depends on checked in the cited code. Result: build the
hub, reuse small MIT and Apache parts, use native drivers first.
Done when: the merged report is in `docs/research/`; D-16 is decided with
reasons; items it changes are updated; every reused idea or file names its
source and licence.

### B-022 · Make `mctl run` exit non-zero when the tool fails
`done` · S · deps: —
`mctl run` exited 0 even after an `error` event or a runner timeout. It now
returns 1 after an `error` event and 2 after a crash or a guardrail stop, and
the runner reports a tool that exits non-zero without an `error` event.
Commit `9d068f4`.
Done when: tests cover success, expected failure, crash and timeout; the
CHANGELOG notes the change. O-3 confirms it on the work machine.

### B-023 · Stop the cursor-ide provider from hanging agent-status
`done` · S · deps: —
A 10.6 GB Cursor store made `agent-status` time out for every agent, because a
`LIKE` query scanned the whole file. The query now uses the key index, the
provider runs in a child process with its own time limit, a locked database is
copied only when it is small, and a provider that breaks is reported as failed
while the others still return. Commit `d32e7a6`.
Done when: tests cover the index, the copy limit, a corrupt store and a hung
one. O-3 confirms it on the work machine.

### B-030 · Stop the installer from registering the same tools root twice
`done` · S · deps: —
`install.ps1` compares paths as text, so `c:/x/tools/` in the config and
`C:\x\tools` from the script count as two roots. Every `mctl` command then warns
about seven duplicate tools. Seen on the work machine on 2026-12-22. Compare
normalised paths in both installers, and let `resolveToolsRoots` drop roots that
are the same directory, ignoring case on Windows.
Done when: tests cover slash style, a trailing slash and drive-letter case; an
install over an existing config adds nothing; a config that already holds both
entries gives no warnings.
The real install is open until O-12. Merged on 2026-12-23 as c5af14f (#11).

### B-031 · Give agent-status the real Claude status, without hooks
`done` · S · deps: —
`agent-status` calls a session "awaiting input" when the last line of its log is
from the agent. On 2026-12-22 it listed 27 waiting sessions while about five were
open. Read `~/.claude/sessions/<pid>.json` instead: show live sessions with their
real status and wait reason, and the rest as closed. This is useful at once, and
it tests the source that B-109 and B-203 build on. Start from Seshboard's MIT
reader (see the research report), and add what it lacks: PID **and** start time, an
`unknown` status, `waitingFor`, where the session runs (`entrypoint`: terminal, VS
Code, desktop app), and an allowlist of fields. On Windows `procStart` equals
`(Get-Process -Id <pid>).StartTime.ToFileTimeUtc()`: ask for all PIDs in **one**
PowerShell call per run, never one call per session. Only files named `<pid>.json`
count. Say plainly when a policy blocks hooks instead of suggesting to install
them.
Done when: tests cover working, waiting, idle, killed, a reused PID, a half-written
file and an unknown status; no credential field can reach the output; on the work
machine the list matches the open terminals, VS Code panels and desktop sessions.
The last point is open until O-12. Merged on 2026-12-23 as 47deeb9 (#10).

### B-027 · Make `stream-deck check=true` able to show a difference
`done` · S · deps: B-001
Check mode builds the profile in a temp folder, reports counts and deletes
it. A changed key, icon or path with the same counts looks identical, so the
regression check for Stream Deck is weaker than the one for Logi Options+.
Report a content hash per page and for the whole build. Compare builds with
builds: the Stream Deck app rewrites the installed profile by itself.
Done when: two builds of the same specs give the same hash, one changed key
changes it, and the baseline records it (O-12). Do this before B-007.
The owner's packs and device are open until O-12. Merged on 2026-12-23 as 3778573 (#13).

### B-028 · Stop the Snipping Tool key from going stale
`done` · S · deps: —
The generated key embeds a versioned `WindowsApps` path, so it breaks after
each Store update. Prefer the version-free app execution alias, which the
shared spec already lists as a fallback, for Store apps that have one.
Do this before the baseline in O-12: a Store update between the two runs would
change the page hash of B-027 and look like a regression.
Done when: the generated key has no version number in its path and still works
after a Store update.
The real key is open until O-12; if it fails there, remove the `alias` line of `snip` in
`specs/shared.deck.json`. Merged on 2026-12-24 as 60858c9 (#15).

### B-032 · Clear the small leftovers of the Phase 0 reviews
`done` · S · deps: B-028, B-033
Found while verifying B-002 and B-031: tests that pass without checking anything. In `stream-deck/test/check-mode.test.ts`,
`check=false` passes on any error, and `check=true` does not look at `launchersDir`,
so a check mode that deletes launchers would pass. In
`chrome-bridge/test/protocol.test.ts`, "warns when the mctl it wires in differs"
returns early in CI, because `verify` tests before it builds. In `agent-status`, no
test covers the second read of a half-written session file. Also correct
three texts: the header of `AppResolver.ps1` and ADR-0010 say administrators cannot list
WindowsApps (an elevated process can), and the stream-deck README calls the Windows
job "the only check". From the verification of B-027, also:
- `docs/prompts/machine-baseline.md`: when the old baseline has no hashes, only the
  stream-deck hashes are "not comparable", and the rest of the dry runs is still compared.
  An app that moved changes a hash with no pack edited, so name that as a possible cause.
- the stream-deck README: a changed profile name changes every page hash, so it is not an
  example of "equal page hashes".
- `Resolve-DeviceBlock` in `Generate.ps1` picks a device from an unordered hashtable when
  there are several; sort by profile name, so the same machine always gives the same hash.
From B-028: `Resolve-DeckAppx` hides every `Get-AppxPackage` error, and the key then loses
`is_bundle` and `bundle_id` without a word; warn instead. In `docs/spec-format.md`, say how
to find `aumid` and the alias name, and that an alias of another app is not noticed.
From B-033: a project value in `timeouts` that cannot be used (`null`, `0`) hides the user's
limit instead of counting as not set; the sample error in `docs/ai/CODING-GUIDELINES.md`
prints a raw config value; the CHANGELOG does not say that a `paths` that is not an object is
refused, and that `run` stops on a wrong `toolsRoots` even with `M_CONTROL_TOOLS_ROOT` set.
Done when: each of the four tests fails when the behaviour it names is broken, on
the Windows CI job where it needs Windows; the texts are right; two devices give the
same hash in every run; a failed package lookup is a warning; an unusable project limit
leaves the user's in force.
Merged on 2026-12-24 as 8ccb3ab (#17).

### B-035 · Clear what the verifications of B-032, B-034 and B-005 left
`done` · S · deps: B-034
- The runner hides a crash: when a guardrail fires after the outcome, the crash check is
  skipped, even if the tool had already exited by itself. `started`, `result`, 10,000 `log`
  lines and exit 3 gave exit code 2 before B-034 and give 0 now, without `TOOL_CRASH`.
- No test covers "no `RUNNER_TIMEOUT` after the exit": hold the output open with a child,
  `timeoutMs` 1000, exit at 700 ms.
- `execution-model.md`, "When a run ends", promises a warning for every survivor. On POSIX a
  child that ignores SIGTERM and holds no output survives without one.
- `docs/architecture/execution-model.md`, "Resolving `timeoutMs`": say that a value that is not
  a positive number counts as not set, also when the two configs are merged.
- `mergeTimeouts`: a whole project `timeouts` of `0`, `false` or `""` still hides the user's
  limits. Count it as not set too.
- `docs/ai/CODING-GUIDELINES.md`: "never put a value from the config into a message" is
  stricter than the code. `chrome-bridge` and `yt-download` print a value of the wrong
  type, where a token could be in the wrong place: print the type there. A folder or a
  command may be shown. Say so in the rule. Its sample uses `describeType`, which is
  private to `config.ts`.
- stream-deck `docs/spec-format.md`: `Get-StartApps` filtered by "Snipping" matches the display
  name, which Windows translates. Find the app by its AppID. The README calls PowerShell 7
  "the usual cause" of a failed lookup without evidence: say "one cause".
- `orchestrate` skill, section 5, still says rebase and fast-forward. Describe what works
  from a cloud session: update the branch with `main` through the API, wait until both CI
  jobs are green on that exact commit, mark the draft ready, then squash-merge with the
  commit pinned. No rebase and no force-push.
- `test/check-node.test.ts`: "the installers check Node before they change anything" only
  compares the check with the first `yarn install`, so a folder created before it goes
  unnoticed. Run `install.sh` with a stand-in old `node` and an empty HOME, and assert that
  nothing was written. For `install.ps1`, give the test a title that says what it checks.
- The workflows use `actions/checkout@v4`, `setup-node@v4` and `setup-python@v5`, which
  target Node 20. GitHub already forces them onto Node 24 and warns in every run. Move to
  the versions that target Node 24.
Done when: each point is done, with a test for both runner points, for `timeouts`, for
both tool messages and for `install.sh`; no CI run warns about Node 20.
The first example still returns 0, and that is accepted: that tool is still running when the
limit is hit, so the runner stops it. `Get-StartApps` is open until O-12. Merged on
2026-12-24 as 32e8226 (#20).

### B-036 · Clear what the verifications of B-035, B-006 and B-007 left
`done` · M · deps: B-006, B-007, B-035
- `agent-status` prints a config value of the wrong type, in a `log` event and in the result:
  `claudeProjectsDir`, `codexSessionsDir` or `cursorIdeDir` set to `["<token>"]` shows the
  token. Name the type, as `docs/ai/CODING-GUIDELINES.md` says.
- The runner does the same for `runtimes`: `runtimes.node` set to `["<token>"]` ends in
  "Failed to spawn …" with the token in it.
- A timeout above 2^31-1 ms (about 24.8 days) becomes 1 ms, because Node's timers cannot hold
  it, and the run is stopped at once. The docs call any positive finite number a budget.
- CHANGELOG, "A guardrail no longer hides a crash": the exit code counts only when the runner
  already knew of the exit, not whenever the tool had exited. Use the wording of
  `execution-model.md`.
- `orchestrate` skill, section 5, assumes that a pull request exists. Say who opens one when
  there is none.
- Switch on the seven new recommended rules of ESLint 10, which B-006 left off (owner,
  2026-12-24). They reported nothing then. If one does now, repair the code.
- Lint `packages/core/test` and `apps/mctl/test` too, as `docs/architecture/constraints.md`
  says. That gave four unused variables. Remove the exception from `test/eslint-config.test.ts`.
- `pnpm format` fails on Windows: cmd.exe keeps the single quotes around `src/**/*.ts` in both
  workspace `package.json` files.
- `ts-node` is declared in `packages/core`, but nothing uses it. Remove it.
- From 2026-12-30 on: remove `minimumReleaseAgeExclude` and its entries from
  `pnpm-workspace.yaml`. Before that date, leave this point open and say so.
- `AGENTS.md`, "Commands": say that `pnpm install` is needed after a pull that changes the
  dependencies. No script does it by itself.
- The `logi-options` README, its `docs/portability.md` and ADR-0011 show a personal Windows path.
  Use a neutral example.
Done when: each point is done, with a test for the first three and for `pnpm format`.
Merged on 2026-12-25 as dd5f517 (#26). The point about `minimumReleaseAgeExclude` moved to B-021, and from there to B-112.

### B-037 · Keep tokens out of what `agent-status` prints, and clear what B-036 left
`done` · M · deps: B-036
- A `cursorApiKey` or `githubToken` with a line break inside ends up in the output, in a `log`
  event and in the result: `fetch` quotes the header it refuses ("Headers.append: "Bearer …" is
  an invalid header value"). Never pass that message on. Check the key before the request, and
  look for the same in the other tools.
- `cursorApiKey`, `githubToken` and `githubOwners` of the wrong type: name the key and the type, as
  B-036 did for the folders. Today `githubOwners` goes into the search sent to GitHub, and an
  HTTP error shows it.
- The input `providerTimeoutSeconds` above about 2.1 million becomes 1 ms, the timer limit that
  B-036 repaired in the runner.
- `pnpm format` does not reach `.claude/hooks`, which `pnpm lint` checks.
- `implement-item` skill, section 4: tell the implementer to open the draft pull request, as
  `orchestrate` assumes.
- `AGENTS.md`, "Config": a `runtimes` entry that is not a string is an error, not "not set".
- `mctl doctor` ends in a stack trace, and skips its other checks, when an entry of `runtimes` is
  an empty string. An empty command is an error with a clear message, in `mctl run` too.
- `runtimes` itself as a string, an array or a number is ignored without a word, and `doctor` says
  "config valid". Report it in both, by type.
- `agent-status` says "Fix it in ~/.m-control/config.json" also when the wrong value is in the
  project's config. The tool cannot know which file it was: name both.
- `AGENTS.md`, "Commands": "No script installs anything by itself" is wrong, because `pnpm verify`
  starts with an install. Say that no other script does.
Done when: each point about code or a script is done with a test, and the texts are corrected.
Merged on 2026-12-25 as 8a073f5 (#28).

### B-038 · Let `stream-deck` check what its specs require
`done` · S · deps: none
A spec can say `requires: { bin, plugins }`, and `spec-format.md` calls that "what the machine
needs". `lib/Spec.ps1` merges it, but nothing reads it: a missing plugin gives a dead key without
a warning, on a new machine above all. Warn in `check=true` and on install, by pack and by name; do
not refuse. If one of the two lists cannot be checked reliably, drop it from the format.
Two repairs in the same files, found by B-037:
- `packDirs` of the wrong type is turned into text and printed in "No … specs found". Name the key
  and the type instead: the value can be a token in the wrong place.
- A malformed `ToolRequest` may be quoted, config included, in the error (`lib/Protocol.ps1`).
Done when: a missing plugin is a warning; each point has a test, on both systems where the code
allows it; the real check on the work machine is a line in O-12.
The real check is open until O-12. Merged on 2026-12-25 as dd75c4f (#29).

### B-039 · Tell the truth about failures: `agent-status`, `doctor` and broken requests
`done` · M · deps: B-037, B-038
Cut down on 2026-12-26 with the owner: only what misleads, loses a result or damages something. The rest of
the old list is dropped, not moved.
1. `agent-status` says "nothing waiting" for an answer of the wrong shape (HTTP 200 with a string, a number
   or `{"agents":"x"}`). It is a failed source. An object as `name` or `title` ends the whole run with
   exit 2, and the other sources are lost. An empty or negative `maxAgeHours` is a window of nothing.
2. After a config error, `mctl doctor` reports keys as missing that may be set, and does not look at the
   `paths.toolsRoots` of the config. `mctl list` leaves the config out too. Say what was not checked.
3. A tools root that is a file ends every command in a stack trace, `mctl doctor` too.
4. `payload: null` in a `started`, `log` or `error` event ends `mctl run`, and the result is lost.
5. `hello-world` and `agent-status` can lose a large result and still exit with 0, because they call
   `process.exit()` before the pipe is empty. With 400 kB, 64 kB arrived.
6. A malformed `ToolRequest` is quoted, config included, by `hello-world`, `yt-download`, `chrome-bridge`
   and the node template.
7. When `install.ps1` adds the PATH entry on a first install, it saves the user's PATH with every
   `%VARIABLE%` expanded. Found by reading the code; try it first.
8. Texts: the README of `agent-status` says that the tokens are never in the output, but an API could
   return one. `setup=claude-hooks` says "not valid JSON" when `settings.json` cannot be read. In
   `types.ts`, `optionalConfig` speaks of a "future preflight", which `mctl doctor` already is.
   `NotImplementedError` is never thrown: remove it, also from the documents that list it.
Done when: each point about code has a test that fails without its repair, the specs say what the code
does, and the texts are corrected.
Merged on 2026-12-26 as 259df8b (#39). `DiscoveryError` went too, because nothing throws it any more.

### B-033 · Repair the faults in the config loader
`done` · S · deps: B-030
Found while doing B-030, and confirmed in `packages/core/src/config.ts`. `loadLayer`
passes on the message of `JSON.parse`, which can quote part of the file, and the
config holds tokens. `mergeConfigs` drops `timeouts` as soon as a project config
exists, so the user's own limits stop working without a word. Also accept a byte order
mark: Windows PowerShell 5.1 and older editors write one, and today it stops `mctl`.
In `scripts/register-tools-root.mjs`, treat `null` for `paths` or `toolsRoots` as not
set, as `install.sh` did before B-030. And check `paths.toolsRoots`: since B-030 a plain
string there is read letter by letter, so `"/ab"` makes discovery scan the disk from `/`.
Done when: no error message quotes the content of a config (tested with a fake token);
`timeouts` from both layers are merged, the project winning per tool; a config with a
byte order mark loads; a `toolsRoots` that is not a list of strings is a clear error.
Merged on 2026-12-23 as 56cba6d (#14).

#### Toolchain

### B-004 · Merge the three Dependabot updates
`done` · S · deps: B-001
These are lockfile-only bumps: cross-spawn 7.1.2, fast-uri 3.1.9, vite 8.4.4.
Merge them before B-007 replaces the lockfile.
Done when: all three are merged with `verify` green, or closed with a reason.
Merged on 2026-12-22 as f838478 (#7), 05a4366 (#8) and 5af0c2b (#6), each with both
CI jobs green.

### B-005 · Move from Node 22 to Node 24 LTS
`done` · S · deps: B-002, B-004, D-02, O-3
Node 22 reaches end of life in 2027-04. The work machine already runs Node 24
(supported until 2028-04), and its system Node is shared with client work, so
the project must not force an upgrade there. Update `.nvmrc`, `engines`
(`>=24`; today it says `>=20`, although `node:sqlite` needs ≥22.5), CI, the
Copilot setup steps and the docs. Node 26 follows when a machine needs it. Nothing
changes on the work machine: the installed tools already run on Node 24 there, and
the compare of 2026-12-22 was clean on it (O-3).
Cloud sessions start with Node 22, and Yarn 1 refuses to install when `engines` does not
match, so the session setup must pick Node 24 (checked 2026-12-24).
Done when: `verify` is green on Node 24 on both CI jobs, and a fresh cloud session can
install.
The installer under Windows PowerShell 5.1 is open until O-12. Merged on 2026-12-24 as
0191ef0 (#18).

### B-006 · Move to ESLint 10 flat config and TypeScript 6.0
`done` · S · deps: B-004
ESLint 8 is past end of life and ESLint 9 is already the maintenance line, so
go straight to 10. TypeScript goes from 5.9 to 6.0 and is **pinned below
6.1**: as of 2026-12, typescript-eslint and Angular 22 do not support 6.1 or
7.x. Record that pin so a dependency bot does not break it.
Done when: `eslint.config.mjs` replaces `.eslintrc.json`/`.eslintignore`, the
rules are unchanged, and `verify` is green.
Merged on 2026-12-24 as 2098af5 (#21). The compiled output did not change, so there is
nothing to check on the work machine.

### B-007 · Switch from Yarn 1 to pnpm
`done` · M · deps: B-004, B-005, B-027, B-028, D-03
Get strict dependencies (no phantom imports), workspace filters, blocked
install scripts and a minimum release age for new versions, before the hub
and dashboard add many packages. This touches `verify.mjs`, `smoke.mjs`,
`release.mjs`, `install.ps1`/`install.sh`, CI, the Copilot setup steps, the
docs, the session-start hook and the skills that name `yarn`. On the way, stop
`verify.mjs` from passing arguments together with `shell: true`: Node 24 warns about it
on Windows (DEP0190). The test of the TypeScript pin reads the `workspaces` field, so it needs
a change here. Let it also reject an alias: with `"typescript7": "npm:typescript@7.1.2"` in the
root, `tsc` was 7.1.2 and every test passed.
Done when: `pnpm verify` is green on both CI jobs; a fresh install with
`install.ps1` works on Windows; the installed `mctl`/`mm` launchers, the
chrome-bridge host and the Claude hooks still work (B-003 `compare` clean on
the work machine, in O-12); no `yarn` references remain outside history.
Merged on 2026-12-25 as 4371978 (#23). GitHub's dependency graph reads the new lockfile (194
packages), so Dependabot alerts still cover the repo.

### B-026 · Inject diagnostics into the runner instead of writing to stderr
`done` · S · deps: B-001
`ProcessRunner` writes warnings and tool stderr directly to `process.stderr`.
Inside a server those lines need a session and a log level. Accept an
optional diagnostics callback; the default stays as it is, so the CLI does
not change.
Done when: the hub can capture the diagnostics per run, and the CLI output is
identical.
Merged on 2026-12-23 as 0fece4e (#12).

### B-034 · Repair the runner before the hub uses it
`done` · S · deps: B-026
Found while doing and verifying B-026. The first four are reproduced on `main`:
- A tool that exits before it has read a large input ends the whole process that runs
  it: `proc.stdin` has no `error` listener, so `EPIPE` is uncaught. In a hub that stops
  everything.
- A UTF-8 character split across two stdout chunks reaches the event as `U+FFFD`, because
  each chunk is decoded alone.
- A consumer that stops reading the event stream does not stop the tool; it runs until
  it ends or times out.
- A tool that exits while a child of it holds its output open outlives its budget: with
  1 s, a run took 6 s and gave a `result` and then `RUNNER_TIMEOUT`.
- `onDiagnostic`: the event that reports a failing callback can come before `started` or
  after the outcome; a rejected promise from another realm, or a thrown value that cannot
  become a string, still ends the process. Four small gaps in its tests.
Done when: a test covers each one and fails without its repair; an early exit gives the
tool's own events or a normal error; leaving the stream stops the tool and its children;
no run takes clearly longer than its budget, and none gives two outcomes; the listener
that hides `EPIPE` in the B-026 tests is gone.
Merged on 2026-12-24 as 4ca31fd (#16).

### B-025 · Separate the installed copy from the development checkout
`done` · M · deps: B-007; decides D-12
Today the installed `mctl.js` runs tools straight from the checkout, and the
Claude hooks and the chrome-bridge host point into it. Switching a branch, or
an agent editing a file, therefore changes the live tools. A resident hub
makes this worse. Install a versioned copy (`~/.m-control/app/<version>/`
with a `current` pointer) holding the CLI, tools, hub and dashboard; point
hooks and chrome-bridge at stable launchers; keep the previous version for
rollback. A development instance uses its own state directory and port. Install the whole
bundle folder, not only `index.js`: a child script that ncc bundles becomes a second file. `mctl`
finds the hub relative to its own file (ADR-0015), so install the two side by side.
Done when: checking out another branch changes nothing in the installed
tools; `install` and `rollback` work on Windows; the B-003 `compare` is clean.
The compare is open until O-12. Merged on 2026-12-25 as 7cda340 (#31), with ADR-0016.

### B-040 · Get rid of the vulnerable `tar` that OpenSpec brings
`done` · S · deps: B-013
Since B-013, `pnpm audit` reports 22 vulnerabilities (21 high), all in `tar` 7.5.24, which comes with
`@fission-ai/openspec` → `skills`. Before that there were none. It is a development package, and OpenSpec
installs its skills from a folder that it writes itself, so nothing here unpacks a foreign archive. But the
alerts would hide a real one. OpenSpec 2.4.2 still has the old `tar`, so force 8.0.2 or newer for `skills`
alone, with the reason and when it can go. `test/package-manager.test.ts` allows no `overrides` today.
In the same round, the `implement-item` skill asks for the result of `pnpm audit` in the HANDOFF when an
item adds or updates packages.
Done when: `pnpm audit` finds nothing, `pnpm openspec init` and `update` still work, and the test allows this
one override and no other.
Merged on 2026-12-25 as da21e11 (#33).

#### Direction and docs

### B-008 · ADR-0015: control center architecture
`done` · M · deps: —
Record the hub, dashboard and CLI split in this monorepo, the principles in
ROADMAP §2, the target layout and dependency rules, and the seams that make
remote devices possible later (ROADMAP §3, "Ready for trusted devices"). It
supersedes ADR-0009's "heavyweight apps in their own repos" and the parts of
ADR-0010 the hub makes unnecessary.
Done when: ADR-0015 is Accepted; ADR-0009 and ADR-0010 link to it.
The owner accepted it on 2026-12-24. Merged on 2026-12-24 as 76d6718 (#22).

### B-009 · Rewrite VISION.md for a personal, portable control center
`done` · S · deps: B-008
Replace the SaaS phases (pricing, MRR, marketplace) with the goal in ROADMAP
§1. Move "what's next" out of `docs/ai/PROJECT-CONTEXT.md` into this
backlog: the AZDO PR review becomes part of B-501/B-503; the K8s inspector
becomes I-15; the service abstractions, licensing, cloud backend and
marketplace are dropped as not needed for a personal tool.
Done when: VISION and PROJECT-CONTEXT agree with ROADMAP, and PROJECT-CONTEXT
points to this file instead of GitHub Projects.
Merged on 2026-12-25 as cba92ac (#24).

### B-010 · Resolve ADR-0009's open questions
`done` · S · deps: B-008
Accept the three-bucket split (public generic, private personal, client
local). Answer the secrets question: plaintext config stays for now, the hub
never copies or syncs it, and SOPS/age stays an option. Record the org and
visibility answers already made.
Done when: ADR-0009 is Accepted, or Accepted-with-supersessions.
The owner accepted it on 2026-12-24. Merged on 2026-12-25 as 04f95b5 (#25).

### B-011 · Resolve ADR-0010's open questions
`done` · S · deps: B-008
Decide what survives now that the hub is a first-class app (`kind: app`
likely dropped; `visibility`, `requires.bin` and `mctl apply` kept or
deferred). Its "Implementation Notes" and question 5 still say that ADR-0009 depends on
steps 1 to 3: check that against the accepted ADR-0009. In the same round, add a dated note to
ADR-0012: it rejects branch protection because the repo is private, and it is public now.
Done when: ADR-0010 is Accepted, partly Superseded, or Rejected, with reasons.
The owner accepted it on 2026-12-25. Merged on 2026-12-25 as 7234546 (#27).

### B-012 · Slim AGENTS.md and add nested agent guides
`done` · M · deps: B-008
Keep the root guide to what every session needs. Move package-specific rules
into `packages/core/AGENTS.md`, `apps/mctl/AGENTS.md` and, later, one per new
package. Update `docs/architecture/OVERVIEW.md` with the target state, linking
to ROADMAP rather than restating it. `AGENTS.md` ("Code rules") and `constraints.md` ask for
the error classes of `core` everywhere, but `packages/contracts`, the dashboard and the hub's
`domain` may not import `core` (ADR-0015): add the exception. "Code rules" has no line on
credentials: add one that points to ADR-0009, rule 4.
In the same round, dated notes that B-011 left:
- ADR-0010, "Alternatives", Option A: the decision is now close to it (a task starts an app, a task
  places files), but the text still calls that dishonest. Say why the argument no longer decides.
- ADR-0010, "Decision" 4: say whether `agent-status setup=claude-hooks`, which already changes
  another program's settings file, counts as the first tool of its kind.
- ADR-0010, "Decision" 6: `stream-deck` and `logi-options` do look in `PATH` as well, among other
  places. The conclusion stands, because the packs name these apps, not the manifest.
- ADR-0012 still says that a pull request for every change is not worth it while solo. Backlog
  items go through one now.
And from B-017: the table "Dependency rules" in ROADMAP §3 should say two things that `pnpm
boundaries` already enforces. Tests may also use Node built-ins, and the hub's `app` may not import
its `adapters`. In the table of ROADMAP §6, add B-506 to the row on pull requests.
And from B-013, where a text says something else than the code. The specs in `openspec/specs/` are right:
- `AGENTS.md` and `ONBOARDING.md`: the project config does not win "per key" everywhere. `paths` is
  replaced whole, `tools` merges one level deep, an unusable timeout does not win.
- `execution-model.md`: the diagram shows discovery before the config. `OVERVIEW.md`: a crash gives
  exit code 2, not "2 or more". `constraints.md` §5 quotes a message that does not exist, and its table
  "Enforcement" lacks `pnpm specs`.
- Comments in `types.ts` and in the manifest schema: `entry` is never a command name, all four runtimes
  run, and `mctl` checks neither the folder name, nor semver, nor the `toolId` of an event.
Done when: the root `AGENTS.md` is clearly shorter, nothing is lost, and
`docs.test` passes.
Merged on 2026-12-26 as 33e773d (#34).

### B-020 · Align m-control-personal with the new direction
`done` · S · deps: B-008
Document that dashboard providers and widget configurations follow the same
three buckets as packs (a future `providers/` directory for personal ones,
client ones in client directories). No code.
Done when: its `CLAUDE.md` and README reflect the buckets for providers.
Merged there on 2026-12-26 as e735c9d (#1).

#### Specs, tests and gates

### B-013 · Set up OpenSpec with baseline specs
`done` · M · deps: B-007
`openspec init --scope project`: the default installs its skills for *every*
project on the machine, which would leak into client work. Turn telemetry
off. Take the project context from `AGENTS.md`. Write baseline specs for
existing behaviour: Tool Protocol v1, manifest v1, config v1, discovery, CLI
surface. Every later change is then a delta against real behaviour.
Done when: `openspec/specs/` holds those five capabilities; nothing was
written outside the repo; `openspec validate --all --strict` passes and runs
in `verify`.
Merged on 2026-12-25 as c6fba71 (#32).

### B-014 · Agent roles and the backlog script
`done` · S · deps: —
`yarn backlog` reads and updates this file, generates role prompts and checks
the format in the tests. Skills give a session its role: `orchestrate` (order,
prompts, verification, merging), `implement-item` (implementer and fixer) and
`verify-item` (independent check). The `verifier` agent runs that last one in
a fresh context.
Done when: the skills are listed in `AGENTS.md`, the format check is in
`verify`, and the prompts are generated.

### B-015 · Wire OpenSpec into the existing skills and docs
`done` · S · deps: B-013
Rule: a behaviour change requires an OpenSpec change; ADRs record why;
architecture docs link to specs instead of restating them. Update
`add-tool`, `change-contract`, `write-adr` and the three role skills. Borrow two habits from
obra/superpowers: test-first when applying a change, and a two-stage review
(spec compliance, then quality) for M and L items.
Allow `pnpm openspec` in `.claude/settings.json`: the generated skills allow only a bare `openspec`,
so Claude Code asks each time.
Left by B-012: `change-contract` calls `types.ts` the source of truth and does not name the specs, and
`add-tool` looks for the rules of each runtime in the root guide. They are in `tools/AGENTS.md` now.
Done when: the skills reference the OpenSpec steps and one real change has
gone through propose, apply and archive.
Merged on 2026-12-26 as eab7c5b (#35).

### B-016 · Set the test pyramid conventions
`done` · S · deps: B-007
Use Vitest projects (`unit`, `integration`), file naming (`*.test.ts`,
`*.int.test.ts`), an `e2e/` location for Playwright (used from Phase 1), and
golden-fixture folders. Document the convention in one place.
Done when: `verify` runs unit and integration as separate, timed steps, and
the existing tests are classified.
Merged on 2026-12-26 as 618b8a6 (#36).

### B-017 · Enforce module boundaries with dependency-cruiser
`done` · S · deps: B-007, B-008
Encode the ROADMAP §3 dependency table for what exists today (`core`, `mctl`,
`tools`, test-support), ready for the new packages.
Done when: a `boundaries` step in `verify` takes a few seconds, and a
deliberate violation fails it with a message saying which rule broke and why.
Merged on 2026-12-25 as baba433 (#30).

### B-018 · Add StrykerJS mutation testing for packages/core
`done` · S · deps: B-016
Mutate `config.ts`, `discovery.ts` and `tools-roots.ts` of core with their unit tests, in a throwaway home
folder. The break threshold is the first measured score minus 5 points, and it only ratchets up. A pull
request that changes core runs all of it.
Made smaller on 2026-12-26 with the owner, after a trial: all three files take one minute and score about
79%. So there is no incremental mode and no weekly workflow until a run takes more than three minutes. The
runner stays out, because its tests start real processes. In the trial an ordinary test
wrote to the real `~/.m-control/config.json`, which holds tokens: Stryker ran it in a worker thread, where
`os.homedir()` ignores the `HOME` that a test sets. Hence the throwaway home folder.
Done when: `pnpm mutation` works locally and never touches the real home folder, a pull request that changes
core runs it within the budget in ROADMAP §7.5, and it publishes the report as an artifact.
The run on Windows is open until O-12. Merged on 2026-12-26 as a884277 (#37), with a score of 77.11%.

### B-019 · Set the CI budget
`done` · S · deps: B-002, B-018
A pull request takes at most 10 minutes on Ubuntu and on Windows, and a job that takes longer fails.
Shorten the tests on Windows: `test/install.int.test.ts` alone takes 156 of the 192 seconds of
`test-integration`, so split it into files that run side by side. `AGENTS.md` says that a new gate gives
its cost and the failure it prevents. Clean up the warnings that Vitest prints at each start.
Made smaller on 2026-12-26 with the owner: a pull request takes 2 minutes on Ubuntu and 5 on Windows. So
the Windows job always runs, because Windows is the main platform, and there is no nightly workflow, whose
failures nobody would see. Decide about one again when the Playwright tests come.
Done when: a job over the budget fails, `test-integration` on Windows is clearly shorter with the same
tests, ROADMAP §7.5 says what CI does, and the date of the first gate review is set (O-13).
Merged on 2026-12-26 as 38b0a29 (#38). `test-integration` on Windows takes 146 s on average instead of 186. The CPU of
the runner limits it now, so more files or workers will not help.

### B-041 · Let the format hook read a payload that starts with a BOM
`done` · S · deps: —
Found in O-12. `format-edited-file.mjs` gives up without a word when its stdin is not plain JSON. Cursor on Windows
puts a BOM in front of the JSON when it starts hooks with Windows PowerShell 5.1 (Cursor calls it a known bug:
forum.cursor.com/t/166794). With a BOM the hook formats nothing; tried on Linux.
Done when: a payload with a BOM formats the file; a payload that cannot be read still exits with 0, but says so on
stderr, without quoting it; each has a test that fails without its repair.
The run on Windows with a BOM in the pipe is open until O-12. Merged on 2026-12-27 as e7398ac (#41).

### B-021 · Close Phase 0 and tag v0.4.0
`done` · S · deps: every other Phase 0 item, O-12, O-14
The owner decided on 2026-12-27 not to wait for `minimumReleaseAgeExclude`: removing it is B-112.
Done when: `verify` is green on Ubuntu and Windows; the B-003 `compare` is
clean on the work machine (device profiles, client packs, chrome-bridge, hooks);
the docs are coherent (VISION, ADRs, AGENTS, ROADMAP); `v0.4.0` is tagged.
Docs merged on 2026-12-27 as 4eadb55 (#45). Released as a11e4d0; the owner pushed the tag on 2026-12-28.

---

## Phase 1 · Design language and walking skeleton

### B-101 · Design brief and mockups, reviewed before building
`done` · M · deps: —
Moodboard and mockups for: the Xeneon strip (2560×720, status first, with
"ambient" and "alert" modes), desktop 16:9, ultrawide 21:9; light and dark;
the agent tile in every status; the "Needs me" lane; a critical alert
takeover; the chat layout (for Phase 3). Plan for Windows display scaling:
2560×720 at 125–150% is a much smaller CSS viewport. Judge the mockups on
the Xeneon itself, so connect it before the review. Starts in parallel with
Phase 0.
Done when: the owner approves one direction; it is recorded with images
under `docs/design/`.
The owner approved "Place" on 2026-12-24, without having seen it on the Xeneon: that is O-6, before B-108.
Merged on 2026-12-24 as 90c60de (#19).

### B-102 · Design tokens, themes and status semantics
`done` · M · deps: B-101
Colour, type, spacing, radius, elevation, motion and density tokens as CSS
variables; light and dark themes; status shown by colour **plus** icon
**plus** motion (colour-blind safe); reduced-motion support. The source is
`docs/design/`: six themes, each dark and light, and six fonts. On the strip, sizes are in mm
(1 % of the height): touch targets 10 mm, Approve and Deny 14 mm, text 3.5 mm, because
44 CSS px is only 6 to 9 mm there. Elsewhere touch targets are at least 44 CSS px. Fonts that
ship need their licence text next to them (`docs/design/OFL.txt`).
Done when: the tokens are the only source of these values (a lint or check
forbids raw colours in components), and an automatic check passes for every theme and font:
contrast, and no word cut off. The mockup fails the second in most fonts. The sizes for the strip
are not tried on the Xeneon until O-6, so changing one must take a single edit.
The owner accepted the look on 2026-12-28. Merged on 2026-12-28 as cd869aa (#44).

### B-103 · Spike and decide the frontend stack (ADR)
`done` · M · deps: B-029, B-101; decides D-05
Build the agent tile, the strip layout and touch drag-to-reorder in the
recommended stack (Angular with signals, zoneless, CDK drag-drop and headless
primitives); compare with React + shadcn/ui on the same slice if in doubt.
Done when: the ADR is Accepted, and the spike code is kept or deleted
deliberately.
The owner chose Angular on 2026-12-28. Merged on 2026-12-28 as 6f19157 (#43).

### B-113 · The contracts package
`done` · M · deps: B-021, D-16
Part 1 of 4 of the hub. The owner agreed on 2026-12-28 to split B-104, which was an `L`: B-113, B-104,
B-114, B-115, in this order. B-116 was cut from B-104 later and comes right after it, and B-119 from B-115. Where an ADR, the ROADMAP or the design says B-104, it can mean any of them.
`packages/contracts`: zod schemas, the TS types from them, and generated JSON Schema. It has what the next
three parts need, and the seams of ROADMAP §3, "Ready for trusted devices", as shapes: device identity,
scopes, `sensitivity`, `hubId` on every entity, the envelope of an event with its sequence number and
cursor, the idempotency key, and errors. It has to reach the browser as ESM (B-105), while `core` is built
as CommonJS.
These are the first real packages for `pnpm boundaries` (B-017):
- Turn on `detectImportsInAmbientModules` and `detectProcessBuiltinModuleCalls` in
  `scripts/boundaries.mjs`, with a test: without them, an import inside `declare module` and
  `process.getBuiltinModule()` pass unseen.
- A script in `packages/contracts` may not use Node built-ins. The JSON Schema generator goes into
  the root `scripts/`.
In the same change, point the rows of ROADMAP §3 and §5 that say B-104 at the right part.
Decided by the owner on 2026-12-28:
- **A session has only its core for now:** what a tile (B-109) and `sensitivity` need. The facts behind the
  status, the open requests, the capabilities and the `AttentionItem` come with the items that specify them
  (B-201, B-209, B-401).
- **An event carries the whole new state of one entity, or says that it is gone.** Never only the changed fields.
- **A device says whether it is this machine or another one.** The hub sets that when it issues the credential,
  and it never follows from an address. Only a device on this machine gets a `local-only` session. A scope says
  what a device may do, `sensitivity` what may leave the machine.
- **The contract has one version number.** When the hub has another one, the dashboard loads itself again.
  Support for older clients waits for Phase 7.
- An action goes over HTTP, with its idempotency key in the body. The WebSocket only sends changes.
- The generated JSON Schema is in git, so that every change of a contract shows in the diff.
- **The proposal (#46) is approved, with two answers.** The name of a project is no secret: whoever may see the status of
  a session sees its project too. Its title and branch count as content. And an event has no sequence number of its own:
  the number is inside the cursor, which only the hub understands.
Done when: types and JSON Schema come from one zod source, and `pnpm verify` fails when the generated files
are stale; each shape has a test with valid and with invalid data; a test loads the built package in Node with
`import` and with `require`, and its code can use no Node API (a real browser loads it in B-105); a test fails
when the statuses here and in `packages/tokens` differ, because neither may import the other.
Merged on 2026-12-28 as 5b5f683 (#46). What the verifier left is in B-104.

### B-104 · Hub skeleton
`done` · M · deps: B-113; decides D-06
Part 2 of 4. `apps/hub` with `mctl hub start|stop|status`: loopback bind, health endpoint, structured logs.
Fastify or Hono (D-06), by the smaller amount of glue. Routes come from the contracts, and OpenAPI is
generated from them. Until B-114 is merged the hub serves nothing but its health, and no version is released.
The proposal (#47) showed that this was an `L`. The owner agreed on 2026-12-28 to cut it: this item is the hub of a
checkout, and B-116 the hub in an installed version. Until B-116, an installed `mctl hub start` says that its version has
no hub. A hub from a checkout has its own state
folder, `~/.m-control/state-dev`, and its own port, which this item chooses.
The rules of `pnpm boundaries` for the hub match only `apps/hub/[src/]domain/` and `app/`. Keep that
layout, or change the rules: in `src/sessions/domain/` nothing is reported.
Decided by the owner on 2026-12-28:
- **`stop` and `status` use a local channel of the system,** not HTTP: a named pipe on Windows, a socket file in
  the state folder on Linux. A website cannot reach it, and only the user's own account can send a command. One hub
  runs per state folder. The lock is a name of its own, which the system frees with the process: a second pipe on Windows,
  an abstract socket on Linux. With the file alone, several hubs started after a crash in 52 of 60 trials. Killing the process is no clean stop,
  because on Windows it gets no signal. This is an exception to "every client has a credential", so ADR-0015
  gets a note.
- **D-06 is Hono,** behind one adapter. A trial with the same routes in both needed about the same glue. Bundled,
  Hono was 212 kB in one file with 3 packages, Fastify 896 kB in two files with 49. Hono 5 is three weeks old, so pin it.
  It reads a JSON body whatever the content type is, so a website could send one without a preflight: the
  adapter refuses any other content type, with a test. The decision goes into ROADMAP §5, without an ADR.
- **`mctl hub stop` ends a hub that hangs by force** after 10 seconds, and says that this was no clean stop.
- Health is the only public route. It says that the hub works and the version of the contract, nothing else.
- Two fixed ports, one for the installed hub and one for development. A port in use is an error that says so: the
  address of the page must not change.
- Logs are JSON lines in the state folder, with a limit on their size, without content or credentials.
From the design of B-113 ("Rules for the next parts", in the archived change):
- What the hub sends has been through its schema, which drops every field that is not in it.
- The message of an error says what was expected and never quotes what was sent. zod quotes the names of unknown
  fields, so the adapter writes its own text.
- zod costs time at the start of every `mctl` command, so load the contracts only inside a command that needs them.
- The OpenAPI file is in git, and a test fails when it is stale.
Left from the check of B-113 (#46), for the first item that touches the contracts again, which is this one:
- `test/contracts-build.int.test.ts`: its test repository has to set `merge.conflictstyle` and `commit.gpgsign` itself, or
  the test fails with some git settings of a developer. And a build that writes to another folder than `package.json`
  names passes unseen.
- `scripts/contracts-schema.mjs`: a limit on the length of a list is refused, although zod and JSON Schema agree on it.
  For an exported function, the message should say to keep it out of `src/index.ts`.
An installed version has no `node_modules`, so the hub is bundled, as `mctl` is.
Done when: the hub of a checkout starts and stops cleanly on Windows and Linux, also after a crash, when it hangs, and
when two start at once; the caller of `start` does not wait for the hub to end; its bundle runs without `node_modules`;
OpenAPI is generated from the contracts.
Merged on 2026-12-29 as 5c9b21b (#47). The owner accepted what differs from the proposal ("What a user notices" there).
What only Windows can show by hand is O-15.

### B-116 · The hub in an installed version
`done` · M · deps: B-104
Cut from B-104 on 2026-12-28 and built right after it, before B-114. The hub is part of an installed version (ADR-0016):
the installer copies it and tries it before the switch. No version is released before B-114.
Decided by the owner on 2026-12-28: **a switch of the version starts a hub only when one was running,** and leaves none
of another version running.
The owner approved the proposal (#48) on 2026-12-29. It is simpler than the one of B-104: nothing watches, and no file
remembers that a hub ran. The `after-switch.js` of the new version replaces a hub of another version. Also decided:
- After a rollback to v0.4.0 and forward again, the user starts the hub by hand.
- On a rollback to a version without a hub, `launch.js` stops the one that runs, also when it hangs. These lines can go
  when v0.4.0 is on no disk any more, two installs later.
- A new hub that passes the trial of the installer and still does not start after the switch: the new version stays, and
  the message says how to try again and how to go back. **For now only:** the owner expects that it may be better later
  that the installer undoes the switch and starts the old hub. B-115 looks at it again.
Done when: the hub runs from an installed version without the checkout, and next to a development hub; after an update
and a rollback it runs again if it ran before, and none of another version runs, also when it hung and when one of the
two versions has no hub; a new hub that fails the trial of the installer keeps the version in use (all on Windows and
Linux).
Merged on 2026-12-29 as 25b8d6a (#48). The owner accepted what differs from the proposal ("What a user notices" there).
A program that reads the output of Windows PowerShell 5.1, or of a pipeline in PowerShell 7, waits until the hub ends:
that is left for B-108. What only Windows can show by hand is O-15.

### B-114 · Hub: who may do what, and where settings live
`done` · M · deps: B-104
Part 3 of 4. Every request has a device identity and scopes, and every route declares its scope. `Origin`
and `Host` checks. Decide how the dashboard, the CLI and the hooks each get a credential, and with which
scopes (ADR-0015). Do not give the CLI `approve`: an agent with a shell could then approve its own request
with `mctl`. That only makes it harder, because a process of the same user can read what the user can read.
Decide where settings live: some are shared by all screens (alerts, agents), some belong to one screen
(theme, brightness, font, motion).
One middleware before all routes in `createApi` (`apps/hub/src/adapters/api.ts`) covers every route, and the unknown ones
too. Check the raw `Host` header and not the URL: a target such as `http://evil.test/api/health` and two `Host` headers
are both accepted today (found by the verifier of B-104). Take out the rule that a route has to be public.
Decided with B-113: a device is on this machine or on another one, and the hub sets that with the credential. No scope
includes another one, not even `admin`. Without `content`, a device gets no titles and no branches, so decide whether the
CLI needs it.
The owner approved the proposal (#49, dc7c371) on 2026-12-29:
- A credential travels in `Authorization: Bearer` and nowhere else. No cookie: a browser sends one to every program on
  `127.0.0.1`, whatever its port. The local channel hands out the first credential.
- The CLI has `status` and `content`, and neither `approve` nor `control`. A browser signs in once, with a one-time code.
- **A screen is one browser that is signed in.** Its theme, brightness, font and motion stay in that browser, so two
  windows of one browser look the same. The owner did not ask for a look per monitor. It can be added later.
- **Shared settings live in the store of the hub** and are changed only through the dashboard or the API. The hub never
  writes `config.json`. An export can be added later.
- An agent with a shell that goes around this on purpose is not stopped, only made visible: see B-115.
For the implementer: the proposal is older than the merge of B-116. Merge `main` into the branch first, then check its
deltas for `hub` and `cli` and its list of files again, above all `--check` and `test/hub-sandbox.ts`.
Least sure, so look here first when verifying: any way around the gate over a real socket (two `Host`, `Origin` or
`Authorization` lines, a whole address as the target, encoded paths, `OPTIONS`, an upgrade); a credential or a code in a
file, a log or an error; `devices.json` after a crash, on a full disk and between two versions; its rename on Windows.
Found with the proposal, since B-104 and by reasoning only: on Windows, another user could create the named pipe first,
and `mctl` would then ask that program for its credential and its port. Find out whether that is true.
Not here: the page of the sign-in and `mctl hub open` (B-105), the list of devices, the credential of the hooks (B-202).
Done when: requests without a valid device credential, without the needed scope or from a foreign origin
are rejected (with tests); a route without a declared scope fails at start and in a test.
Merged on 2026-12-29 as 29aeb94 (#49), with both verdicts there. The owner accepted what differs from the proposal: a
`devices.json` that cannot be opened stays as it is, and nobody can sign in until the hub is started again; a browser
gets no credential that could not be saved. The named pipe is true, see B-118. What only Windows can show is O-15.

### B-117 · Split the Windows job of CI, and raise Python to 3.11
`done` · S · deps: B-114
From the proposal that B-115 asked for: the measurements and all options are in #51 (branch `b-115-ci-time`, never merge
it). The owner decided on 2026-12-29: option B there. The Windows job takes 293 to 442 s of its 10 minutes, its tests use
all four cores already, and B-105 would break the limit.
- Three jobs side by side on Windows: every step but `test-integration`, and `test-integration` in two shards. A summary
  job keeps the name `pnpm verify (Windows)`, because a merge looks at it. It fails when one of the three fails, is
  cancelled or is skipped.
- `test/agent-config.test.ts` proves that the three together run every step of `scripts/verify.mjs`, each once, and that
  no test file is left out.
- Split `check-mode.int.test.ts` of stream-deck: that one file sets the length of its shard.
- The oldest Python is 3.11 and no longer 3.10, which gets no fixes any more and is installed from nothing in each run
  (40 s). Python itself stays: `logi-options` is written in it.
- PSScriptAnalyzer comes with `Install-PSResource`, at the pinned version.
Not here: more workers (measured: not faster, and tests fail), fewer checks on Windows, a path filter.
Done when: Windows is green in about 3 minutes in three runs with the same tests as before, and a test fails when a step
or a test file is in none of the jobs.
Merged on 2026-12-29 as 7fb4c90 (#53): 165 to 181 s until the common result is there. A test has 20 s instead of 5, because
any of them can be the first to start PowerShell on its runner. What the verifier found on the side is B-120.

### B-118 · `mctl` trusts only its own hub
`done` · S · deps: B-114
Since B-104, and tried on a CI runner with a second user (#49, "The Windows named pipe"): while no hub runs, another user
of the computer can take the names of its pipes and play the hub. `mctl hub status` and `start` then report the foreign
program as the hub, and `mctl hub stop` ends a process of yours that it names. With `mctl hub open` (B-105) the browser
would be sent to a foreign page. Decided by the owner on 2026-12-29: repair it before B-105.
The hub writes a random proof into `hub.json`, which only this user can read, and sends it with every answer.
`mctl` trusts only an answer with that proof, and `stop` ends only the process that is in that record.
The owner approved the proposal (#55, ab736fb) on 2026-12-29, with these answers:
- While somebody else has the names, no hub of yours can start. A plain message says what happened and what to do.
- **No exception for a hub without a proof,** against the advice of the proposal: no hub was ever installed from `main`, so
  there is none to replace. A hub of an old checkout has to be ended by hand, and the message says so.
- The trial with a second Windows user runs once, in a temporary workflow, and not in every run of CI.
Done when: a program of another user that has the names is never reported as the hub, gets no question for a secret, and
`stop` ends nothing that it names (tried on Windows with a second user); an older `mctl` can still stop a newer hub.
Merged on 2026-12-30 as 46490e5 (#55), with both verdicts there. **A rare limit on Windows stays,** and the `cli` spec says
so: a hub was killed, Windows gave its process id to another process of yours, a foreign program has the names and says
nothing. Then `mctl hub stop`, an install and a rollback end that process. An idea to close it, not tried: the hub works in
a folder of its own, and Windows lets nobody remove the working folder of a living process.

### B-120 · Leftovers of the CI split
`done` · S · deps: B-117
Found by the verifier of B-117; the details are in its verdict in #53.
- A Python that is too old looks like a bug of the tool (`TOOL_CRASH`), and `mctl doctor` says that it is fine. Say what
  is wrong and what to do. Look first where the oldest version of a runtime belongs: a tool may need another one.
- `orchestrate`, section 5: after a re-run on the same commit, the check `pnpm verify (Windows)` is the old one for about
  three minutes. The three `Windows, …` checks have to be completed too.
- `test/agent-config.test.ts` misses some ways to weaken the Windows jobs, such as a quoted `'continue-on-error'`.
- Two comments in the tests of stream-deck name the file from before the split, and ROADMAP §7.5 has the times of an
  earlier commit.
Done when: each of the first three has a test or a sentence that catches it, and the last ones are right.
Merged on 2026-12-30 as dadb2e6 (#57). A Python that is too old has never been tried for real, only imitated.

### B-115 · Hub: event stream
`done` · M · deps: B-114, B-117
Part 4 of 4, without the store: the owner cut the item in two on 2026-12-29, see B-119.
A WebSocket event stream: a snapshot, then changes, resumed from a cursor. A topic declares its scope, as a route does.
The `sensitivity` of a session is enforced in the hub. The transport sits behind an interface.
The owner approved the proposal (#52, 4a33d1e) on 2026-12-29.
Decided with B-113: an event carries the whole state of an entity, or says that it is gone. A device that may not see
an entity any more gets the second. It also gets no event for what it may not see, so a gap in the sequence is
normal for a client.
- **Every start of the hub begins a new history,** and a cursor names it. An id of the store is not enough: a restored
  backup keeps it and uses numbers twice. The list of changes can then stay in memory.
- When the hub is not sure about a cursor, it sends a snapshot: another run, too old, damaged, or the device may now see
  other things. A snapshot is complete at its cursor, and nothing after it is missing.
- A session whose sensitivity nobody set is `local-only`, and a device elsewhere gets nothing about such a session.
- `title` and `branch` go only to a device with the scope `content`, and only if it is on this machine or the session is
  `full`. Anyone else who may see the session gets `null` there. `project` goes with the status.
- The topic `sessions` needs the scope `status`.
- **A device that signs in shows up on every screen that is signed in already** (the owner, 2026-12-29). A process of the
  same user can sign in as a browser does and then approve. Nothing on this machine stops that, but it must not go unseen.
  Closing that note on one screen closes it on all, but only from B-209 on, because the hub has to remember it. Until then
  each screen remembers for itself. The stream is the same either way.
- The credential is never in an address and never in a cookie, so a WebSocket sends it in its first message. More in the
  design of B-114, decisions 2, 6 and 10. How to call the gate: `gate.test.ts`, "a connection that sends its credential
  later". Whoever listens for `upgrade` has to answer and end every socket that it refuses.
- While `devices.json` cannot be opened, the hub has another `hubId` until it is started again.
Done when: a client that lost the connection resumes from its cursor and misses nothing, or gets a new
snapshot when the cursor is too old (with tests, on Windows and Linux).
Merged on 2026-12-29 as 13a404c (#52), with both verdicts there. A client offers no subprotocol, or it cannot connect. What
an observer has to call is in `apps/hub/AGENTS.md`, and for B-105 and B-109 in the description of #52.

### B-119 · Hub: store and actions
`done` · M · deps: B-115; decides D-09
Cut from B-115 on 2026-12-29. Needed by B-111 and B-209, not by B-105. The owner approved the proposal (#54, ac4c50f) on 2026-12-29.
A `node:sqlite` store behind repositories, with migrations. An action has an idempotency key and an audit record that
names the device.
- An action that is sent again, also while the first one runs, gets the first answer. The same key with another body is
  refused. After a stop in the middle the answer is `OUTCOME_UNKNOWN`, and it never runs again by itself. A key belongs
  to one device, is kept for at least 24 hours, and is not used up by a request that was refused before it ran.
Decided by the owner on 2026-12-29:
- **An update whose hub cannot change the store:** the store stays as it was, the new version stays, and the message says
  why and how to go back. The installer undoes nothing. That settles what B-116 decided only for now.
- **After a rollback, the older hub goes on** with the store of the newer one, as long as that one only added things. When
  it cannot, it does not start, and the message describes in plain words what happened and what to do.
- **A damaged store:** the hub sets it aside and starts with an empty one. **The user has to be told without asking:** a
  line in `mctl hub status` alone is not enough. Say it where a hub is started, and on every screen of the dashboard.
Done when: the same action sent twice runs once and is in the audit once; the store survives a restart and a migration;
each decision above has a test (all on Windows and Linux).
Merged on 2026-12-30 as cb45978 (#54), with the three verdicts there; the last one lists what a user or a client can notice. Node.js
24.15 or newer is needed now. **There is no action yet:** the first one (B-111 or B-209) has to show the mechanism again, and it
adds the column `subject` to the audit. An answer of an action holds no content.

### B-121 · Leftovers of the store
`done` · S · deps: B-119
Found by the verifier of B-119, none of it urgent; the details are in its last verdict in #54.
- A very large damaged store (1 GB, not in the cache) fails its first start with a false reason, "another program is writing
  it": the limit of 5 s counts the time in which the hub itself reads. A real store has a few MB.
- The spec says that a file that is still being written is not set aside. A copy that pauses for more than a second is. The
  file is kept. Correct the sentence, not the code.
- Of B-118: no test notices when a second `record-not-written` after a repair is not logged, and one scenario of the `cli` spec
  lists `start`, which says something else there.
Done when: the first has a test, and the sentences are true.
Merged on 2026-12-30 as ca3174f (#58), with the verdict there. The owner accepted one difference: a copy that pauses for more
than a second is set aside also when the start is older than 5 s; the file is kept. Left as it is, with no item: above about 1 GB
a cold store takes longer than the 15 s of `mctl hub start`, and a real one has a few MB.

### B-122 · Two packages with known vulnerabilities
`todo` · S · deps: —
**Not before 2027-01-03, 02:00 in Warsaw** (it was 2027-01-02): `tar` 8.2.1 got an advisory of its own, and the version that fixes it has to be 7 days old. No exception is
needed: both packages are only in development tools, not in `mctl` or the hub, and get no input from outside.
- `minimatch` 11.0.22, moderate, CVE-2026-162207: fixed in 11.0.25. ESLint and Stryker bring it in.
- `tar` 8.1.10, low, CVE-2026-161970, and GHSA-h4px-73qx-fmc4: fixed in 8.2.2 (published 2026-12-27 00:59 UTC). OpenSpec brings it in, through `skills`.
Raise the lower limits under `overrides` in `pnpm-workspace.yaml` where they are needed, and take out those that are not.
Done when: `pnpm audit` finds nothing, and `pnpm verify` is green on Ubuntu and Windows.
**Tried on 2027-01-02:** `pnpm update -r --lockfile-only --depth Infinity minimatch tar @isaacs/nonrecursive-glob-match` changes three versions and nothing else. `minimatch` 11.0.26 and its helper 1.1.13 are old enough and clear the three moderate findings; `tar` alone waits. All three `overrides` are still needed, and none
needs a higher limit. The comment there calls Stryker 10.2.0 the newest; 10.3.0 is out and changes nothing for them. OpenSpec 2.5.0, old enough on 2027-01-05, may make `skills>tar` unneeded.

### B-105 · The dashboard's page from the hub, and its sign-in
`done` · M · deps: B-102, B-103, B-115, B-118
Was "Dashboard shell with layout modes" and had grown to 9 to 11 sessions. The owner agreed on 2026-12-30 to cut it into four:
B-105, B-123, B-124, B-125. Where an ADR, the ROADMAP, the design or a done item says B-105, it can mean any of them; the
`openspec/changes/archive/2026-12-30-b-105-page-from-the-hub/design.md`
says for every sentence of the old item where it lands ("The cut").
This part: the workspace `apps/dashboard` in Angular (ADR-0017) with every check of the repo, the hub serves the built page, also
from an installed version, `mctl hub open`, and the sign-in, on one plain page with the logo and the version.
The owner approved the proposal (#59, f8aa0d7) on 2026-12-30, with these answers:
- **The logo is in the repo and not under MIT:** `LICENSE` stays as it is, a sentence in `README.md` and a short text next to the
  images say that the name and the logo are his. It covers the logo in `docs/design/mockup.html` too. A fork uses its own.
- **The files of his brand kit,** by name, are in the `design.md` ("The brand kit"). Here: `brand/logo-on-dark.svg`,
  `brand/logo-on-light.svg`, `favicon.ico`, `favicon.svg`. The kit, `m-control-web.zip`, is not in the repo: ask him for it.
- **The page of this part needs no mockup:** one column as described there. B-124 replaces it.
- `mctl hub open` starts no hub, there is no service worker, and Safari is not tried in CI before Phase 7.
Done when: `mctl hub open` leads the default browser to the page of a hub from a checkout and of an installed one, and it is
signed in; a second time adds no device; the browser reports nothing that the content policy refused; a real browser loads
`packages/contracts` in the built page.
Merged on 2026-12-30 as 267a915 (#59), with the verdict there. The owner accepted what differs from the proposal ("Differs from the
proposal" there). On Windows the file is opened with `shell32.dll,ShellExec_RunDLL`: the way of the proposal did nothing and said
nothing when the folder of the user had a letter such as "ł". Vitest of the whole repo runs on Vite 8.3.8 now, because
`@angular/build` pins it. What the verifier left is in B-123, B-124, B-126 and B-127. What only a real computer can show is O-15.

### B-123 · The page follows the stream
`done` · M · deps: B-105
Proposal in #62, approved by the owner on 2026-12-30 with its advice: 1 B, 2 C, 3 B. So every tile becomes "No reading" while the hub does not
answer (a rule for B-125), a notice is a row in the lane that opens over the board, and `start` gets the time when the hub was
started. Merged after B-124. No page can get the notice of a list that could not be opened: such a hub knows no browser.
Part 2 of 4, cut from B-105 on 2026-12-30. Can run next to B-124. The page keeps the stream open and connects again by itself. How to
use it is in the description of #52, and what the first part found is in its `design.md` ("What the first part forces on the later
ones" and "A laptop that sleeps").
- A client replaces everything with a snapshot, ignores `gone` for what it does not have, and keeps a cursor only after it has
  applied the message. When the hub has another version of the contract, the page loads itself again (B-113), but not in a loop. The
  same goes for a message that is not valid.
- **Never calm with old data.** A hub that is frozen leaves the stream open and silent (tried for 60 s). So the page asks for the
  health, on a timer and when it wakes up, and says within seconds that the hub does not answer, and since when. No heartbeat
  while both are on one machine; Phase 7 needs one, and that is a change of the contract (B-702).
- **The page shows each kind in `start.notices`** (B-119): a new store, a new list of devices, a list that could not be opened. The
  owner asked for that: he wants to be told without asking.
- Left by B-105, in the sign-in that this part changes: a hub that answers later than the page waits still trades the code, so it has a
  device that no browser holds; and of two tabs that open at once in a new browser, one says that the code is used up although the
  browser is signed in by then, or each makes a device.
Done when: a page whose hub is frozen, killed, stopped and replaced says so in time and goes on by itself afterwards (with a real hub
and a real browser); every notice is shown until it is closed. By hand, for O-15: close the lid for a minute.
Merged on 2026-12-30 as ff6e924 (#62), verified there. The contract has version 5. By hand: O-15 part 7. What the verifier found is B-128.

### B-124 · The shell with its layout modes
`done` · M · deps: B-105
Proposal in #60, approved by the owner on 2026-12-30: 1 B, 2 B, 3 B, 4 A, 5 A. For the first one he chose against the advice: the row of tabs
is there from the first day, with "Agents" alone, because more will come. Each other tab comes with the item that makes its place.
Merged before B-123: it brings the lane and the places that B-123 fills.
Part 3 of 4, cut from B-105 on 2026-12-30. Can run next to B-123. Layout modes chosen by aspect ratio and height (strip, desktop,
ultrawide; mobile reserved), navigation, theme switch (system, light, dark), the logo of each layout (`docs/design/README.md`, "Logo
and version") and a PWA manifest. Places inside of the page come after `#`, and the theme is set by a script file in the head.
Approved by the owner for this part, from the kit: `brand/mark-on-dark.svg`, `brand/mark-on-light.svg`, the four images in `icons/`, and
`site.webmanifest`. Ask him for `m-control-web.zip`. Its two colours stay as they are.
Left by B-105: the page takes a code out of its address only when it loads. One that comes after `#` into a tab that is open already stays
there, and from here on that is also where the places are. The plain page has a colour and a smallest unit of its own; they go with it.
Done when: the shell renders correctly at all three viewports, in a low window (844 × 300) and in both themes, and the page can be
installed as an app.
Merged on 2026-12-30 as 3832b76 (#60), verified there. By hand: O-15 part 6. Whether the 5 % at the border of a layout feels right, only a hand can say.

### B-125 · Tiles and the kitchen sink
`done` · M · deps: B-124
Part 4 of 4, cut from B-105 on 2026-12-30. The tile, large and compact, in every status; tooltips for names that are cut
(`docs/design/README.md`, "Names that do not fit"); a kitchen-sink place that shows every component in every state, which `pnpm look`
then checks instead of its specimen, or real components are not covered. A tile that is too low for all its lines becomes the compact
tile of the design, and its status and time are never cut or covered.
While the hub does not answer, every tile is "No reading", hatched, keeps its spot and says what it was last (B-123).
`Hub.isOld()` and `Hub.heard()` give both. From then on the lane says "The board shows what it said last", as the approved picture has it; today
the board is empty then.
The owner on 2026-12-30: build it in the same night after its proposal (#66), following the advice there, but as a draft: **no merge before he has answered its questions** and seen
pictures of the built page. The mockup and `docs/design/README.md` decide how a tile looks.
Done when: `pnpm look` checks the real components in every theme and font, and in a low window (844 × 300, where the spike cut the
minutes) no status and no time is cut.
Built in the night to 2026-12-31 at d80a3e7 (#66), verified there, three runs of CI green. **Answered by the owner on 2026-12-31, as advised:** 1 A, 2 B, 3 A, 4 A, **5 B (a tile that was already "No reading" keeps
its own, older time: a change of what is built)**, 6 B, 7 A now and B with B-111, 8 the sentences stay, 9 A. 
Merged on 2026-12-31 as e5ae3de (#66), verified there. By hand: O-15 part 10, and O-6 on the Xeneon. What is left for later is in B-131.

### B-126 · List and remove signed-in devices
`done` · S · deps: B-105
Found with the proposal of B-105, accepted by the owner on 2026-12-30. `devices.json` only grows: every new browser adds an entry, and
nothing removes one, so a credential that was copied cannot be taken back. `mctl hub devices` lists them and removes one, over the
local channel, and the stream of a removed device ends. **It changes the contract:** the topic `devices` has no `gone`, so no screen
could be told. So its proposal comes first.
Proposal in #64, approved by the owner on 2026-12-30: 1 b, 2 a, 3 a, 4 a. "Last here" and the id on the page tell him which line is which. No
`--unused`: `mctl hub devices remove` takes several ids at once instead. The removed browser is told no more than one that nobody knows. With a full
disk it is out at once, and the hub tries the file again. A backup of `devices.json` that is put back brings a removed device back.
Done when: a removed browser is signed out at once and cannot come back with its old credential, every other screen shows that it is
gone, and the command line itself cannot be removed.
Merged on 2026-12-30 as a8609a7 (#64), verified there. The contract has version 7. By hand: O-15 part 9. What the verifier found is in B-129.

### B-127 · Leftovers of the page from the hub
`done` · S · deps: B-105
Found by the verifier of B-105, none of it urgent; the details are in its verdict in #59.
- `--check` of a version without a page, or without `index.html`, says only "ENOENT" and not what to do. It passes when fonts or the
  folder `brand/` are missing, and it reads a link that leads out of the version. A file under `page/api/` would be served under `/api/`.
- `test/hub-trust.int.test.ts`, "when it starts and stops while mctl asks again and again", failed once on Windows with the outcome
  "silent" (run 52739310020). It was green in every run since, and 12 times on Linux. Find out whether `mctl` can really call a hub silent
  that starts or stops, or whether the test is wrong.
- Found with B-124: `packages/core/test/runner-lifecycle.int.test.ts`, "does not turn into a timeout that passes after the exit", failed once on
  Windows (on c48afd6, where nothing in core had changed). The same question.
- `--check` also passes when an icon is missing that only `site.webmanifest` names (B-124).
Done when: a version whose page is not complete never passes the trial, and its message says what to do; the cause of the second is known
and repaired, or written down here.
Merged on 2026-12-30 as c82588a (#63), verified there. The build writes a list of the files of the page, and the trial compares. `mctl` could call a hub
silent when `mctl` itself had stood still: repaired. The other flaky tests were wrong, each with its measured cause in #63.

### B-128 · Leftovers of the page that follows the stream
`done` · S · deps: B-123
Found by the verifier of B-123, none of it urgent; the details are in its verdict in #62.
- `scripts/smoke-page-stream.mjs`: the step with the frozen tab passes without a freeze, and the one with the hidden tab stops the hub, which a
  hidden tab hears anyway. Nothing in CI covers a tab that is shown again while the hub hangs. It works: tried by hand.
- "Since 14:29" has 24 hours always, and the clock of the shell follows the language of the browser. Both the same way.
- `hub-model.test.ts` fails with seed 14 on its count of the states that it has seen, and not on a rule. Its guide says to try other seeds.
- Two gaps that no hub of today can reach: after a stream that ends with 1013 a code that comes meanwhile is dropped, and an emptied storage in
  another tab is not read again for the closed notices.
Done when: undoing the wake-up of the page fails a test in CI; the times look the same in every language; the other two have a test.
Merged on 2026-12-31 as 35b1954 (#68), verified there. The clock has 24 hours in every language. What was found is in B-130.

### B-106 · Demo mode
`done` · M · deps: B-115
Proposal in #61, approved by the owner on 2026-12-30: 1 C, and a, a, a, c for the others. `mctl hub start --demo` starts a second hub next to the
real one, with made-up sessions, the same in every run. It has a folder and a port of its own, and each refuses the folder of the other. The
page says DEMO and has a light frame around the screen. Its page part waits for B-124 and B-123, and it is merged only with that part.
The attention items follow with B-209 and the providers with B-401. The recorded fixtures left this item on 2026-12-30: nothing reads one yet,
and nobody may invent a recording. B-202, B-203 and B-302 record what they read.
Done when: `mctl hub start --demo` shows the same sessions in every run; a test sets a frame and reads it from the stream without waiting; a
real hub and a demo of one copy run side by side, and afterwards the folder of the real one has nothing of the demo; each refuses the folder of
the other; the page from a demo hub says so in a real browser, and the page from a real hub does not.
Merged on 2026-12-30 as b641381 (#61), verified there. The label stands below the version in most windows, so that nothing moves: the owner saw it and said yes.
The contract has version 6. By hand: O-15 part 8. What the verifier found is B-129.

### B-129 · Leftovers of the demo and of the list of devices
`done` · S · deps: B-106, B-126
Found by the verifiers of B-106 and B-126, none of it urgent; the details are in their verdicts in #61 and #64.
- With `M_CONTROL_STATE_DIR` on the folder of a demo, `mctl hub stop` and `open` without `--demo` mean the demo, and `start` refuses it. All three the same way.
- `mctl hub status --demo` on a real hub that hangs, reached through a link, names a command that leaves that hub alone. A demo that cannot have its port says "The hub did not start".
- `CHANGELOG.md` says that the label is next to the version. The dev server of the page always asks the hub of the checkout, so nobody can work on the page against a demo.
- Two questions for the owner: shall the board of a demo say "8 made-up sessions", and shall the installed app of a demo be called "m-control demo"? Today both say the same as the real one, with
  the label and the frame next to it. Two installed apps with one name and one icon can be mixed up in the taskbar. The orchestrator's advice is yes to both.
  **Answered by the owner on 2026-12-30:** yes to both. The board of a demo says "8 made-up sessions", and the installed app of a demo is called "m-control demo".
- An entry in `devices.json` that calls itself the command line and has a digest is a credential that works, and cannot be removed. Nobody gets one without writing into that file. Refuse only the
  entry without a digest. Two entries with one id cannot be removed by any input.
- "Last here" is noted once an hour, so a browser that was here just after midnight can show the day before. A refusal of the hub in a race is told as "The hub stops", whatever it was.
Done when: every command without `--demo` leaves a demo alone, also there; every credential that works can be removed, but not that of the command line; the messages are true; the two questions are
answered and built.
Merged on 2026-12-31 as 58ec947 (#67), verified there. `mctl hub status` and `devices` refuse the folder of a demo too, as the other commands do: before, `status`
described the demo there. By hand: O-15 part 8. What the verifier found is in B-130.

### B-130 · Leftovers of B-128 and B-129
`done` · S · deps: B-128, B-129
Found by their implementers and verifiers, none of it urgent; the details are in #67 and #68.
- `mctl hub stop --demo` where the folder `demo` leads to a real hub deletes the `open.html` of that hub before it says "It was left alone".
- A removed entry that somebody gave the id of the command line also ends a stream that was opened with the credential of the command line. Nothing opens one today.
- "Let it name the folder above" is wrong when the variable names a link to the folder of a demo.
- `mctl doctor` says '"powershell" not found on PATH' when PowerShell needs longer than 10 s to answer (`doctor.ts`). It made CI on Windows red once (run 52852464805, attempt 1).
  Most likely the same slow start: `apps/hub/test/server.int.test.ts`, "waits for a program that has the file", ran into its 20 s (run 52878549360, attempt 2). Measure how long PowerShell takes there.
- `test/mutation.int.test.ts` can leave a Stryker behind: after a run of the integration tests on a loaded machine, one was still there three hours later, in a folder that was gone.
- **The owner on 2026-12-31: correct the sentence.** The spec `dashboard` wants a tab that is shown again to say within one second that the hub does not answer. With a last answer younger than 7 s it takes two.
- The tab of a demo is titled "m-control", as the real one. **The owner on 2026-12-31:** "m-control demo", as its app.
Done when: the first and the fourth have a test, the sentences are true, and the tab of a demo has its own title.
Merged on 2026-12-31 as 90ba8b8 (#74), verified there. `mctl doctor` ends with 0 now when a runtime was only too slow. By hand: O-15 part 8.

### B-107 · Playwright e2e harness and `ui:shot`
`done` · S · deps: B-106, B-124; better after B-125, with something on the page
A smoke e2e set at the three viewports with touch emulation, plus a
`ui:shot` script that writes screenshots in both themes for agents to look
at. Screenshot baselines are Linux only.
`node scripts/smoke-page.mjs --shots=<folder>` writes pictures of eleven windows already, dark and light, and measures what is cut: say what is left for `ui:shot`, and do not build it twice.
`showDemo()` of `packages/core` sets a frame of the demo at a fixed time. Playwright hides and freezes no tab (B-123). Before B-125 there is nothing on the board, so no baseline of it.
Done when: the PR smoke set stays within budget; `ui:shot` works locally and
in CI, and its smoke set runs on `mctl hub start --demo`.
Merged on 2026-12-31 as e50e1d7 (#71), verified there. `pnpm e2e` has two journeys that `smoke-page` cannot make, 10 to 12 s in CI, and `pnpm ui:shot` writes one scene of the demo in three
windows. No baseline. **The owner on 2026-12-31:** no nightly run (ROADMAP §7.5). What the verifier found is in B-131.

### B-131 · Leftovers of the e2e set and of its CI
`done` · S · deps: B-107, B-125
Found by the implementers and verifiers of B-107 and B-125; the details are in #71 and #66.
- Ctrl+C in `pnpm ui:shot` leaves its demo hub running and its folder in the temp folder. `scripts/smoke-page.mjs` has the same fault. `--place=nowhere` writes six pictures of "no such place" and ends with 0.
- `apps/dashboard/e2e/board.spec.ts` expects "some text" on the board, which is always true. With tiles: a session found by its name begins to wait, and its tile says so.
- From B-132 (#73): `test/agent-config.test.ts` does not see a second YAML anchor `&steps` in the name of a part, which would give the jobs of Windows other steps. Check that `&` and `*` are in `ci.yml` once each.
- `Windows, tests 2 of 2` took 243 s once (#73), above the 4 minutes at which ROADMAP §7.5 asks for one more shard. `Ubuntu, tests` took up to 235 s. Look at the runs of that week and give each that needs it one more.
- The kitchen sink and the faults of the page itself are B-134 since 2026-12-31: with them this was more than an S.
- "The page scrolls" in `scripts/smoke-page-shell.mjs` cannot fail any more for what is inside of `mc-shell`, which cuts it off since #66. Check that no part of the shell reaches past it.
- `resizeWindow()` in `scripts/smoke-page-shell.mjs` waits for the event of the page without a limit: a missing one ends the job after ten minutes without a word. Give it a limit and a message that names the window.
- From B-130 (#74): when the built `index.html` ever lacks the exact line of the title, a demo is titled "m-control", and only `smoke-page` notices.
- From B-111 (#69): `scripts/smoke-page-settings.mjs` waits 1 to 2 s at most in some places, which a slow runner may not hold.
- `scripts/smoke-page-tiles.mjs` looks at its windows in Barlow only. 
Done when: nothing stays behind after Ctrl+C, with a test; the journey fails when a tile keeps its old status; no test job of CI passes 4 minutes in three runs.
Merged on 2026-12-31 as 2a356a5 (#76), verified there; the last two commits after the verdict were read by the orchestrator. CI has nine check runs now: three of Ubuntu, four of Windows, two common results. By hand, whenever
the owner builds in a checkout on Windows: a real Ctrl+C, the three steps are in #76.

### B-135 · Check the mail addresses of new commits
`done` · S · deps: B-133; the merge waits for O-18
`pnpm leaks` reads files. The author, the committer and the text of a commit are published too, and a push cannot be taken back. Asked for by the owner on 2026-12-31.
- **A list of what is allowed, never of what is not:** only addresses that belong to no person, such as the `noreply` ones of GitHub and Anthropic and what Dependabot signs with. A list of forbidden ones would publish them.
- **Looked at:** author, committer and every address in the message (`Co-authored-by`, `Signed-off-by`), of every commit since the check began.
- **What it prints:** the hash, which of the three it is and what to do. Never the address, nor a part of it: the output of CI is public.
- **Where:** a `pre-push` hook, because after a push it is too late, and a step of `pnpm verify`, for a checkout without the hook and for a merge on GitHub. CI fetches one commit today, so it needs the history, without the files.
Done when: a commit with another address in any of the three places stops a push and fails `pnpm verify`, a test proves it for each, a checkout without the history it needs fails with what to do instead of passing, and CI is not slower by more than a few seconds.
Merged on 2026-12-31 as 8b3cffa (#78), verified there. A push also looks at annotated tags. Not found in running text: a part before the `@` of more than 64 characters, and an address directly followed by `_` or a digit. A `Co-authored-by` of
another AI tool is refused until its address is on the list. The hook on Windows was only read: the owner sees "commits: N to push" at his next push (O-18).

### B-134 · The rest of the kitchen sink, and faults of the keyboard
`done` · S · deps: B-111, B-131
Cut from B-131 on 2026-12-31.
- **First, found by the owner on Windows (O-15 part 11): the ring of the keyboard focus is cut in the list of the sections.** `.sections-list` in `apps/dashboard/src/shell/places.css` scrolls, so it cuts what lies outside of its own box:
  the left and right side of every ring, the top of the first one and the bottom of the last one. The board has the same case solved (`.board.is-scrolling` in `tile.css`). No check saw it, nor the verifier: `smoke-page` has to look at
  the ring of every control, in every place and window, and find one that something cuts or covers.
- The kitchen sink of B-125 has the tiles and the top of the lane. Missing: the notices, "No agents", the sign-in, the settings, the bar and the foot. With them, `pnpm look` can drop those screens from its specimen.
- From B-111 (#69): with an open notice the arrow keys take the focus out of the dialog to "Settings" (since B-124). When the window changes between strip and bar, the focus of a control of the bar is nobody's. At
  640 × 480 the right arrow from the open section leads to the bar and not into the page. `smoke-page` does not check `?` under a notice.
- In 640 × 240 the tooltip can lie over the time of its own tile (B-125).
- The spec `dashboard` says that a choice of the look applies "at once"; for a font that is true as soon as its files are there (#76). Correct the sentence.
- From B-131 (#76): `checkScrolling` failed once in some thirty runs with "Keyboard is not whole", and nobody knows why. The brightness in another window, a removed browser and the unlit tiles still have limits of 1 to 2 s that measure the
  runner too. `Windows, checks` is the longest job of CI, up to 373 s of its 600: whoever adds to `smoke-page` says what it costs there.
- **Done first, merged on 2026-12-31 as acb596a (#81), three full attempts of CI:** the three checks that made `main` red wait for what they mean, and nine more places of the same kind. "A killed session" was a fault of
  the test, not of the tool: Windows gives the PID of a process that has just ended to another one, within a second. What is left of that kind is B-136.
Done when: every component of the page is in the kitchen sink, each fault of the keyboard has a test, and a ring that is cut anywhere on the page fails `smoke-page`.
Merged on 2027-01-01 as 618499b (#84), verified there. The ring of the focus is inside of every tile now, and whole. `smoke-page` looks at the ring of every control, and compares pictures for a ring that is inside. "Keyboard is not whole" was not seen again and has no
cause yet. Left: the list of the stages with a ring inside (`INSIDE` in `scripts/smoke-page-ring.mjs`) is kept by hand; no check measures any more that a second browser is counted within two seconds.

### B-136 · Integration tests that measure the runner, or trust a PID
`done` · S · deps: B-134
Cut from B-134 on 2026-12-31 (#81 has the way to do it, and the full list). Each one can turn `main` red on a slow runner, without a fault in the code.
- A limit that holds the start of a whole process: `hub-lock.int.test.ts:380` (`mctl hub status` in 3 s) and `install.int.test.ts:313` (a hook in 1.5 s) first; then `hub-demo.int.test.ts:301`, `hub-trust.int.test.ts:259`.
- The PID of a process that has ended, taken for free, on Windows: `process-runner.int.test.ts:237` also ends whoever has it by then; `runner-lifecycle.int.test.ts:273`, `621`, `785`, `runner-diagnostics.int.test.ts:505`,
  `install-update.int.test.ts:234`. Where a test needs a PID that nobody has: `2 ** 30`.
- `scripts/setup-linters.mjs` asks the PowerShell Gallery once: one 502 from there made `main` red on 2027-01-01 (7441e58), without a fault of ours.
Done when: none of these places has a limit that a slow machine can pass without a fault, or acts on the PID of a process that has ended, and each test was seen failing with what it is there for.
Merged on 2027-01-01 as 0a1810e (#88), verified there. What is left is B-138.

### B-138 · The last tests of the runner and the lock that can be too slow
`done` · S · deps: B-136
Found in B-136 (#88, "Found on the way"). Two tests of `runner-lifecycle.int.test.ts` fail when the start of Node takes 3 s longer: "does not hold up a run whose guardrail could not stop it" and "ends in time when the tool itself cannot be stopped"
(`timeoutMs` of 1.5 s for a tool to start). Less likely: the 8 s and 10 s for a whole run there, and the 8, 10, 20 and 25 s in `hub-lock.int.test.ts`.
Done when: the two tests pass with 3 s added to the start of Node, and the others are changed or named as fine, with the reason.
Merged on 2027-01-01 as 9809233 (#91), three full attempts of CI. Every limit of both files is answered in #91; a third test there had the same fault and is fixed. Left as it is: `hub-open.int.test.ts` has one limit of 20 s that counts the start of Node.

### B-132 · Divide the Ubuntu job of CI
`done` · S · deps: B-117
Cut from B-131 on 2026-12-31. The job takes 368 to 447 s of its 600 with B-125, 297 to 397 s before, and B-111 adds to `smoke-page`.
Measured in seven runs of that day: `test-integration` 134 to 175 s, `smoke-page` 57 to 88 s, `test-unit` 26 to 37 s, the rest of the steps below 25 s each.
Divide it as Windows is (B-117): one part with `test-integration`, one with every other step. By those numbers the slowest run would take about 260 and 195 s.
`pnpm verify` stays the name of the common result, because a merge looks at it. ROADMAP §7.2 promises less than 2 minutes for the integration tests on Ubuntu, which is not true any more.
Done when: no part of Ubuntu takes more than 6 minutes in three runs, `test/agent-config.test.ts` proves that nothing is left out or done twice on either system, and the common result fails when a part fails, is cancelled or is skipped.
Merged on 2026-12-31 as 106fc2d (#73), verified there. The parts take 220 to 268 s and 163 to 207 s. A test job gets one more shard when it passes 4 minutes: `Ubuntu, tests` and `Windows, tests 2 of 2` are close to it.

### B-133 · Record the session files of Claude Code, without anything personal
`done` · M · deps: B-201
Cut from B-109 and B-203 on 2026-12-31: both read the same recording, and every fixture of today is invented. The proposal comes first, because this
is about personal data in a public repository.
- A script that the owner runs on his own machine. It writes only fields that a list names, and replaces ids, paths and names **while it records**, so no raw copy is ever written. It never opens
  the `<pid>.<hash>.key` files, and the credential field of the session files cannot reach the output.
- The end of the log of a session goes with it, for what "finished" and Esc leave there (B-203): never the text of a message.
- The start time of each process, and the version of Claude Code.
- A check in `pnpm verify` for personal paths, addresses and tokens in fixtures. A second pair of eyes that is not the author's, and the owner looks before he hands it over.
- The list of what to record, in an empty folder and with made-up prompts: a new session, a turn to its end, Esc in a turn; a permission given and one denied, a question, two requests at once, a subagent
  and its request; a menu opened and closed, a new chat in the same terminal, a normal end, a killed window; in a terminal, in the desktop app, and in VS Code with a permission prompt open.
- A reused PID cannot be recorded. Whoever makes one from a recording says so in the file.
Proposal in #75, attacked with the real Claude Code on Linux and corrected on 2026-12-31. It is an M now: 21 situations in three parts, one of them the short run that B-109 needs. The reader of recordings for tests and
the made-up reused PID went to B-109. **Answered by the owner on 2026-12-31, as advised:** 1 A (a private Windows computer, if it has Claude Code), 2 A (he attaches the
file in the session of the orchestrator, and a model that did not write the script reads it before the commit), 3 A (the script asks him about a word that it does not know), 4 A (all of it, in two parts with a break). No hooks.
Done when: the owner can record every situation of the list in one go, the check fails on a planted path, address and token, and B-109 and B-203 can use the result.
Merged on 2026-12-31 as 1750cae (#75), verified there three times, also with the real Claude Code on Linux. The recording itself is O-16. Left, for whoever touches it next: `docs/architecture/constraints.md` names the known gap for a session that was "ended by
force", and "that has ended" is what is true; `pnpm leaks` does not find a user's folder in the name of a file such as `x/home/<name>/a.txt`, and stops a made-up address in a comment when its domain is none for examples.

### B-108 · Xeneon kiosk window and autostart on Windows
`done` · M · deps: B-116, B-123, O-6, O-19
**The first question is answered (O-6, 2026-12-31): a tap in a browser on the Xeneon takes the focus,** and the letters no longer reach the window that the owner types in. So a plain browser is not enough, and this is an M: a proposal
first, with the ways side by side and a trial of each on the owner's machine before one is chosen. A native window is the first compiled Windows program of this repository: who builds it, how an install gets it, and what a company laptop
says to an unsigned one belong into the proposal, and into an ADR.
A full-screen window on the Xeneon, which Windows treats as an ordinary touch
monitor, so iCUE is not required. Settle one question first: does tapping a
browser kiosk take focus from the window you are typing in? If it does, use a
small WebView2 window that never activates (SideCrab, MIT, does this on the same
display), and design how the chat box gets the keyboard. Find the Xeneon by its
display id, and place it again after sleep. Start the hub at logon without a
console window or admin rights. Decide also what starts it again after a crash: since B-104, nothing does.
Decide with it what becomes of the exception in the `cli` spec: a program that reads the output of Windows PowerShell
5.1, or of a pipeline in PowerShell 7, waits until a hub started there ends. A hidden PowerShell in between solves it in
0.4 s and about 40 lines, but looks like malware (#48). A hub that the system starts may not need it. Git Bash does
not have that fault (O-15 part 2, 2026-12-31).
The autostart never starts a demo hub (B-106).
If B-109 is merged by then, look here at its real sessions on the strip: a start, an end and a permission prompt within about two seconds.
**The owner chose on 2027-01-01 (O-19): a window of our own, and the company laptop first.** The proposal, ADR-0020 (`Proposed`) and the trials are in #82, attacked and corrected. CI on Windows compiles the trials and runs the first one; nobody has tried a finger or the real WebView2.
Done when: after a reboot, the dashboard comes up on the Xeneon with no manual
step, and a tap does not interrupt typing in another window.
**2027-01-01, the owner:** his two trials are enough, so this is merged without another one, in two parts: the window, then the installer and the
autostart. The autostart is off until he turns it on. The window is for any screen that the user names, and the hub at logon does not need the window (B-141).
**Part 1, the window, was merged on 2027-01-01 as ba536dc (#82).** It is `apps/kiosk`, and runs from a checkout with `scripts/kiosk-try.ps1`. The one
"keyboard" in the log of the trials was a false alarm. Part 2 is groups 3 to 5 of its `tasks.md`, on a branch of its own. From the verifier of part 1, before it runs at every logon:
- It asks for the name of the program with the keyboard four times a second (`Window.cs`). Ask only after a change, and measure the CPU at rest.
- After a restart of its engine while no hub runs, it stays blank (`Window.cs`, `failures`).
- A screen that was named is covered also when it has become the primary one, and a name such as `\\.\DISPLAY2` follows the cable. Decide what the config may hold, and give the window a way to be closed from the screen.
- No test for another version of the page, for the log that is full, and for a demo hub that runs alone.
- Every run on Windows downloads the SDK of 9 MB: cache it by its hash. A slow runner leaves 180 s of the 600.
- `kiosk-try.ps1 -Remove` leaves a device when the last run never signed in, and stops a hub that the user has started later. `Hands.cs` says a letter every 20 ms, and it is about 100.
- In CI, a click of the mouse 300 ms after a drag with a finger did not reach the page, twice. The cause is open.
**Part 2, the installer and the autostart, was merged on 2027-01-02 as 04f4257 (#92),** verified twice; three full attempts of CI. Off until `mctl autostart on`. `window.screen` in the config names the screen, and
`"none"` means no window. Somebody who wants no window downloads nothing and has the hub at logon all the same. **Nobody has seen a real logon yet: O-26.** What is left is B-143.

### B-109 · First real slice: Claude sessions as tiles
`done` · M · deps: B-031, B-123, B-125, B-133, B-201, O-16
Watch Claude's session registry with the reader from B-031 and show read-only
tiles with live status. Do not poll `claude agents --json`: one call takes 5–15 s
on the work machine. Skip the `<pid>.<hash>.key` files in the same folder: they hold
credentials. This item adds the reader to `packages/agents`, which B-201 starts: port it from
`tools/agents/agent-status/lib/claude-sessions.js`. It reads one file after another, not all at once, and lists at most 1,000 sessions and requests (#70).
The package then belongs into the step `build-core`, the session-start hook and `copilot-setup-steps.yml`, and the hub asks for `sessions()` from time to time: a session gets old without an event. The tool keeps its own copy until
B-213 (ADR-0015).
Two times to decide here (B-113). How long may the hub hold back a new `readAt`? Sent at once, 20 sessions are 10 full
messages a second, all day; "read 2 s ago" may be a little too old, but never too fresh. And how long does the hub show
an ended session? It is `changed` to `ended` first, and `gone` only when the hub stops showing it.
A demo hub reads no real session: the reader starts in the one place that the demo takes instead (B-106).
From the verifier of B-201: the timer of the sources must not keep the hub alive when it stops; what a source throws goes into the log and never to a client; and the reader ends its read when the
signal is aborted, or it is not read again until the hub restarts.
It sets the three times of its source: `freshMs` has to be more than `everyMs` plus `limitMs`, or the source is refused (the design advises 10 s). For each held session that is not in the list any more
it says what it knows of the process, or a killed session never ends. An answer above the limit of 1,000 fails as a whole, so the reader leaves out old files itself.
**The owner on 2026-12-31:** it does not wait for B-108 and the Xeneon any more. What it does is seen in a browser on the real machine; B-108 looks at it on the strip.
From B-133 it gets the reader of recordings for tests, and the made-up recording of a reused PID.
Seen on Linux on 2026-12-31 with Claude Code 2.1.358 and a made-up service (the attack in #75), so not yet on Windows: the first version of each session file has no `status`, and 1 of 109 looks found
half a file; a status `shell` while a command runs in the background with no turn; two requests show as `waiting`, 70 ms `busy`, `waiting`, never as two; a new chat keeps the file and `statusUpdatedAt` and changes
`sessionId`; a closed window removes the file, a forced kill leaves it until the next start of Claude Code;
after a helper or a command in the background has ended, the file says `idle` for 4 to 10 ms and then `busy` again; `permissionDecision` in a log is an object, and "No" and Esc at a permission leave the same lines.
**Seen on Windows in the recording of O-16** (line numbers of `claude-code-sessions-windows-terminal.jsonl`, "apps" is the other file). It confirms the list above, but not all of it was recorded: no half file, and a closed window removes the file (269) while a forced end leaves it (294). New:
- The version without `status` lasts 6 to 74 ms. But the desktop app first writes one for a session that never gets a status: 15 s, then it is gone and the real one comes with another pid (apps 10 to 22). The reader has to bear both.
- Not every write changes the status: some change only `updatedAt` (26, 237) or `promptedAt` (19). The first `statusUpdatedAt` is up to 85 ms **older** than `startedAt` (11). `/clear` is one write with a new `sessionId` and an old `statusUpdatedAt` (210).
- The folder reports more events than there are changes, and once the timer saw a change before the folder did (138).
- The end comes in steps: the file goes first, the process 0.4 to 0.8 s later (216 to 218). `procStart` in the file was the start time that the system gives, for all seven processes.
- Desktop app and VS Code say `waiting` / `permission prompt` as the terminal does; `entrypoint` is `claude-desktop` and `claude-vscode` (apps 38, 74).
Its proposal has to say where the start time of a process comes from on Windows. The helper process for it is written down in B-203, and without a start time every tile says "Probably working".
Done when: starting and stopping `claude` in a terminal, and a permission prompt
in it, show up in the browser on the real machine within about two seconds; the reader runs the table of situations of B-201 on its recording.
Merged on 2027-01-01 as 7441e58 (#80), verified there; three full attempts of CI. The real machine is O-20. With the real Claude Code on Linux a start, a prompt and an end showed within a second. Twenty sessions cost about 35 s of CPU and 14,400 messages
in an hour; the helper on Windows takes 83 MB. It reads once a second and watches nothing. Its files of the first look wait for the helper, at most 10 s; a session that only ever said "Starting" leaves no "Ended". What is left is B-137.

### B-137 · Leftovers of B-109
`done` · S · deps: B-109
From its verifier (#80).
- No test notices when the timers of the reading keep the hub alive (`.unref()` in `apps/hub/src/reading.ts`), or when a stop leaves the reading on (`reading?.stop()` in `hub.ts`). It works today, because a stop ends the process.
- The test that the helper on Windows is gone after a stop waits 15 s, where the design says 5 s, and nothing compares a stop with and without it. Mind B-136: wait for what it means, and do not measure the runner.
- The CHANGELOG does not say that a session that only said "Starting" leaves no "Ended", and that after a start of the hub on Windows the sessions that run already can take up to 10 s.
- A file of a running process that can never be read stays "Status unknown" for ever, without a name and with its first reading time. Decide whether it should be shown at all.
Done when: each of the four is done or decided.
Merged on 2027-01-02 as 67b2aac (#95), checked by the orchestrator; three full attempts of CI. Two tests are new, the limit of 15 s stays because it only ends the test (a stop took 202 ms with the helper and 154 ms without), and the CHANGELOG says both things.
A file that can never be read goes on to say "Status unknown" until its process ends: without the tile a wait could be invisible. To hide only the ones that are provably false (the process began after the file was last written) would be an item of its own.

### B-111 · Settings page
`done` · M · deps: B-119, B-123, B-124
Sections on the left and one page on the right, as in `docs/design/`. The lane stays visible,
and a change applies at once. Now: Appearance, Keyboard and About. Agents comes with the
observers (Phase 2) and Alerts with B-209 and B-210: do not show a section before it works.
The shared settings (#54, decision 2) are B-217 since 2026-12-31: none exists yet that does something.
Left by B-124: in Inter, Atkinson and Sofia Sans the heading "Appearance" is cut in a window of 640 px, which can be seen as soon as this item lets
one choose a font. After Esc or "Close" the focus is nowhere, and belongs back on the button "Settings".
Done when: the three sections work by touch, mouse and keyboard on all three screens, and a
screen's own setting stays on that screen.
Proposal in #69, attacked and corrected in the night to 2026-12-31. **Answered by the owner on 2026-12-31, as advised:** 1 D (the shared settings are an item of their own,
B-217), 2 A (About: the version of the page, this screen with since when it is signed in and as which device, and the licences). Next: build it on its branch, after B-125 and B-132.
**Before the merge the owner sees the built page next to the drawings** (2026-12-31). Found by reading before the start: `document.fonts.load()` without a text loads only the Latin file, so a Polish letter can still be missing;
the requirement "The page says which device it is" of `dashboard` would stay next to the new one and contradict it; the tests hold a hub with `SIGSTOP`, which Windows does not have; and nobody has said how a section without a control scrolls by keyboard.
Merged on 2026-12-31 as 0900a84 (#69), with the owner's yes to the pictures, verified there. `smoke-page` takes about 100 to 109 s on Ubuntu now. By hand: O-6 on the Xeneon, and O-15 part 11. What is left is in B-131.

### B-112 · Remove `minimumReleaseAgeExclude`
`done` · S · deps: B-021
Not before 2026-12-30: by then every version in it is older than 7 days. Remove the key, its
entries and its comment from `pnpm-workspace.yaml`.
Done when: they are gone, and `pnpm verify` is green on Ubuntu and Windows.
Merged on 2026-12-30 as 4586998 (#56).

### B-110 · Close Phase 1 and tag v0.5.0
`todo` · S · deps: B-101 to B-109, B-111 to B-134
Done when: the Phase 1 exit criterion in ROADMAP §4 holds on the real
machine.

---

## Phase 2 · Agent observability and attention (the core problem)

### B-201 · Agents package, session model and status machine
`done` · M · deps: B-115, B-013, B-016 to B-018
`packages/agents`; the `AgentSession` spec; a status machine with source and
`verified`. Keep facts apart: process alive, turn running, a **set** of open
requests, unread result, and the age of the last good read. The shown status is
derived from them. `unknown` is a status, and nothing is guessed silently.
Identity is PID plus start time. A failed read keeps the last state and marks it
old. Each source runs isolated, with its own time limit, so one that hangs cannot
blind the others (the lesson of B-023).
B-109 says that it starts `packages/agents`. If this item comes first, it starts the package, and its proposal says what is left for B-109. The contract of a session is there
already (`packages/contracts/src/session.ts`), and the demo makes every status of it (`apps/hub/src/app/demo-scenes.ts`).
Done when: specified in OpenSpec, unit-tested, mutation threshold met; six
situations are tested for every kind of source (working, waiting, idle, killed, reused PID,
subagent), plus two requests open at once. Each item that brings a reader (B-109, B-203 to B-206) runs the same
table on its recording. (The owner, 2026-12-31: "for every agent" before, but no other reader exists yet.)
Proposal and code in #70, built in the night to 2026-12-31 as a draft. **Answered by the owner on 2026-12-31, as advised:** "Done, not read" appears only when a hook or the end of the log
says that the agent has finished (D), so until B-203 a finished turn is "Idle".
Merged on 2026-12-31 as ef00272 (#70), verified there.

### B-202 · Hook ingest and `mctl hub hooks install`
`doing` · M · deps: B-201 · branch: b-202-hook-ingest-and-mctl-hub-hooks-install
An ingest endpoint for hook events (direct `type: http` where the agent
supports it, a tiny shim otherwise; Claude's `SessionStart` accepts only
command hooks). A hook never looks up processes: starting PowerShell took
3.5–5.4 s on the work machine. It sends what it knows, gives up fast when the
hub is down, and never fails the agent. `install|remove|status` per agent and
per profile, with a backup of every settings file it touches. It replaces the
existing `agent-status` Claude hooks, those from before ADR-0016 too, and starts its own through
`app/launch.js --hook`: an agent keeps the command line, so that option has to stay. Payloads must
identify the harness, because Grok Build also reads Claude's and Cursor's
hook files. Hooks are an addition, never a requirement: on the work machine a
managed policy blocks Claude's (B-024), so `status` must say "blocked by policy".
Start Claude hooks in exec form (`command` plus `args`), which needs no shell.
Only the CLI installs hooks, and the dashboard may show the command (ADR-0015). A hook has the
scope `ingest`. An event is bound to its own request: it never changes the text of a request that
is already open, and never closes the request of another hook. Otherwise the owner approves one
text and another command runs.
A hook script imports nothing from the monorepo (ROADMAP §3), but `pnpm boundaries` checks that only
in `.claude/hooks`. Add a rule for the folder where these scripts live.
Its proposal says what is recorded as a golden fixture, on which machine, how it is scrubbed, and who proves that nothing
personal is left (from B-106). The first item that records brings a check for personal paths, addresses and tokens in fixtures.
A demo hub refuses the ingest route.
Left by B-201 (#70): the rule for two sources of one session and the key that joins them, and the number of open requests in the contract, with the line "2 requests are open".
The tile says "The process is gone" for `ended`, which is wrong for a session that ends by the word of its source.
Done when: install, remove and status are idempotent; hooks from other tools
in the same files are left untouched; the old hooks are replaced; the shim
adds under 200 ms on the work machine; harness is identified correctly in tests.
**Proposed on 2027-01-02 in #98, in two parts, and approved the same day (O-28). Part 1 is built first, in #98 and on top of the branch of #93; part 2 is a pull request of its own after it.** **Built the same day:** part 1 in #98 (in its second check), part 2 in #100 (in its first). Both stand on the branch of #93, so they are merged after it: #93, #98, #100. Two events are used, `PermissionRequest`, which only names a wait of the files, and `Notification`, which alone may add one. In no situation that was
played with the real Claude Code did its files miss a wait. No `http` hooks, against the text above: they would need a credential in the settings file of the agent, and they post the whole payload to whoever has the port.

### B-203 · Claude Code observer
`done` · M · deps: B-201, B-031, B-133, O-16, O-22
Base source: the session registry (B-031), watched, with a rescan every 2 s.
Cross-check with `claude agents --json` rarely and on doubt: it is documented but
slow, and one open report says it can leave Git processes behind on Windows. Show
the wait reason. `dialog open` alone never alarms, because it can be a menu the user
opened. It can also block a turn (seen in B-031, when auto mode could not run its
safety check), so treat it as a real wait when the session was `busy` just before.
**That rule may light up the owner's own menu.** Seen on Linux on 2026-12-31 with Claude Code 2.1.358 and a made-up service (the attack in #75), so not yet on Windows: with `/config` opened in a turn, the file said `busy`
until the turn ended and then went straight to `waiting` / `dialog open`, twice. B-201 takes that for a wait and shows "Probably needs an answer". The registry alone may not tell the two apart; the log had the end of the turn
before the dialog, which might (a guess). B-133 records it on Windows, and this item decides the rule. Esc leaves at least three different ends in the log, and with a helper running the main log ends with `end_turn` while the registry says `busy`.
**Seen on Windows in the recording of O-16** (line numbers of `claude-code-sessions-windows-terminal.jsonl`, "apps" is the other file):
- `/config` in a turn waits in the queue. After the turn: `idle` for 3 ms, `busy` for 15 ms, then `waiting` / `dialog open` (198 to 202). So "`busy` just before" holds here too for the owner's own menu, and that rule alone would alarm. The `queue-operation` in the log (196) may tell them apart.
- **In a terminal the log does not show a permission that is open:** the line of the call comes only after the answer, 5.7 to 11.5 s late (59, 75, 88, 119). The registry says it at once. For a question, a helper, the desktop app and VS Code the line is there within 0.4 s (98, 172; apps 39, 75). While an answer is written the log is silent too, for 21.7 s (34 to 37).
- The lines of one write are not in the order of their times (59, 212).
- Unlike on Linux, the main log did not end with `end_turn` while a helper ran: its last line was the call of the helper (153, 155), and the registry stayed `busy`.
- After a command in the background has ended, a turn starts by itself: `shell`, `idle`, `busy`, `idle`, with an old `promptedAt` (136 to 144).
- A closed window and a forced end both leave `busy` as the last status (266, 292). A forced end leaves no line in the log.
- The logs of the desktop app and VS Code have no `turn_duration`, so it cannot be the sign of the end of a turn.
Skip the `<pid>.<hash>.key` files next to the session files: they hold credentials.
One registry per profile. Terminal, VS Code and desktop-app sessions are all in it.
The helper process for start times came with B-109, and so did reading once a second: whether a watcher of the folder is needed at all is for this item to say. Where hooks are allowed (B-202) they add detail:
`PermissionRequest`, `Notification`, `Stop`, `StopFailure`, `Interrupt`. Note that
`Stop` does not fire on an interrupt. Preview from the transcript tail.
Its proposal says what is recorded as a golden fixture, on which machine, how it is scrubbed, and who proves that nothing
personal is left (from B-106). A demo hub starts no observer.
Left by B-201 (#70): read the end of the log when a turn ends, which alone says "finished" without a hook, and record what Esc leaves there. The cases to decide are in the archived
design of B-201, "What it cannot tell": a menu that opens and closes between two reads, a session that was never read, a reused PID without a start time, a new chat in the same terminal.
**The owner answered 1A and 2A on 2027-01-01 (O-22).** The proposal is in #86, attacked with the real Claude Code on Linux and corrected. It reads one new thing, the end of the log of a session, and no text of it. It needs no watcher and no `claude agents --json`, and the preview goes to B-211.
In auto mode a dialog can stop a turn without a word of the registry; the tool call at the end of the log tells it, on Linux.
Done when: golden-fixture tests cover each transition, it works with hooks
blocked, the table of situations of B-201 runs on its recordings, and it matches reality on the real machine,
including a VS Code session at a permission prompt (recorded in O-16).
Merged on 2027-01-01 as 382d390 (#86), verified twice; three full attempts of CI. On Linux with the real Claude Code it matched; on Windows it has only run on the recordings (O-24). Two waits can stay calm, both only in made-up timelines: a dialog up to a second after an answer, and a
turn shorter than a second of which the log has nothing. What is left is B-139.

### B-139 · Leftovers of B-203
`done` · S · deps: B-203
From its verifier (#86).
- A read of a file that hangs makes every session of Claude "No reading" after 13 s, and the stop of the hub is forced after 10 s, where a stop should fit into five. It is so since B-109; B-203 adds places where it can happen.
- A second log of a session is looked for through all folders for 5 s after every change of a status without a write to the log. Bound it, for instance by a number in a minute.
- The CHANGELOG and the design do not say that a menu of the user that opens within a second after Esc or a denied permission lights up. And after a start of the hub, a dialog in a turn younger than a second is a wait also without the call in the log: the CHANGELOG says "Probably idle".
- From the verifier of B-208 (#87): a hub that was started with `CLAUDE_CONFIG_DIR` naming a folder that the list in the config does not name reads nothing there, and only `mctl doctor` says so. It is as specified, and the one way left for a wait to be hidden without a word. Say it in `mctl hub start` and `mctl hub status`.
- From the implementer of B-208: `test/record-claude-sessions.int.test.ts` failed once on Windows (e9a4f1c), with the name P1 for two programs. Likely Windows gave one PID twice, as in B-136. Not proven.
Done when: a hanging file leaves the other sessions readable and the stop within five seconds, or it is decided why not; the search has a bound; the texts say what the code does; and the two points of B-208 are done or decided.
Merged on 2027-01-02 as 7c35dde (#94), checked by the orchestrator; three full attempts of CI. A file that hangs costs its own session after a second, and the stop ends by force when a read still hangs: nothing else can take a thread back. The two failures of the recorder test had two causes, both reproduced and fixed.
Decided and left: a folder whose list hangs takes its own sessions along; while two files hang nothing more is opened; the page says nothing about the folder of `CLAUDE_CONFIG_DIR`, only `mctl` does, because that is a new kind of notice in the contract.
Its new recorder test had a fault of its own on Windows, seen twice in about 12 runs and once on `main` (67b2aac): a program could end before PowerShell had said when it was started. Fixed the same night as 9f1c890 (#96), with the cause made to happen on purpose; three full attempts of CI. The recorder itself was right.

### B-140 · The words "Done, not read" say too much
`done` · S · deps: B-203
From the owner on 2027-01-01, after he saw it with real sessions: he had read the answer and only not replied yet. The hub knows
that a turn ended and that no prompt came after it. It does not know what anybody has read. **Decided by the owner:** the tile says
"Done". When a finished session has the status `done`, and when `idle`, stays as it is. "Read" can come back with a tap that says it (B-209).
Done when: no screen, spec or guide says "Done, not read" any more, but for the archive and what is history.
Merged on 2027-01-01 as 6f49164 (#89). Left for B-209: the spec `agent-sessions` and a field in the code still call such a result "unread".

### B-141 · m-control without a Xeneon
`todo` · S · deps: B-108
From the owner on 2027-01-01: today he has a Xeneon, in a year perhaps another screen, or none. **Decided: the Xeneon is an example and never a
condition.** Three ways to have the board in view, and each has to work without the other two:
- **A screen of its own:** the window of B-108, on any screen that the user names.
- **A place on a normal monitor,** such as a zone of FancyZones: the page as an app of Edge or Chrome. It has a manifest since B-124, and a layout
  for every window from 640 × 240. Nobody has tried it as an app yet: signing in, a new version of the hub, its icon, the same zone after a restart.
- **Opened now and then:** the same app, or a tab.
Also: a zone that is narrow and high, such as a third of a monitor, and one narrower than 640, which scrolls sideways today. Decide whether that needs a
layout of its own, or waits for the phone (B-707). QUICKSTART names the three ways, and begins with the one that needs no hardware.
The hub at logon without a window belongs to B-108.
Done when: each way has been tried on Windows and is in QUICKSTART, and no text, setting or check needs a Xeneon.

### B-143 · Leftovers of B-108
`done` · S · deps: B-108
From the verifier of part 2 (#92).
- **A way to be left without a hub:** `mctl hub stop`, then `mctl hub start`, and that hub crashes before the program has looked at it (it looks every 10 s). It is taken for a stop, three times, and then the program is quiet until the next
  logon (`stopOfBefore` in `Keeper.cs`). Found by reading, not seen. Taking the new time whenever the status says "stopped" would close it.
- An unclear answer at the second look before a start costs one of the three tries (`MayStart` in `Rules.cs`).
- The CPU at rest is printed in `smoke-kiosk.mjs` and has no limit, and it covers neither WebView2 nor the part that looks after the hub.
- No test has: logging off while the hub runs, the question of `install.ps1` to a person, four real crashes in a row.
- In CI, a click of the mouse 300 ms after a drag with a finger did not reach the page, twice. The cause is open.
- `Windows, checks` took 371 to 483 s of its 600 with this. The 10 s at rest are the first thing to cut.
Done when: the first point is fixed with a test, and the others are done or decided.
**Merged on 2027-01-02 as b53870d (#97),** written by Opus and checked twice by Fable with a random model of events; three full attempts of CI. A stop is over when a hub is seen running after it. For a hub that nobody saw, the time of the stop is compared with the time at which that hub was started. The remedy above was wrong: it lost a stop while a first start failed.
- **An unclear answer** right before a start gives the try back, and each next look comes later, from 15 s to 10 minutes.
- **The processor:** the window and its WebView2 may use 600 ms in 3 s, and use 23 to 46. That catches a loop without a pause, and no animation that never ends (about 100 ms). The questions to `mctl` at rest are counted in `KeeperTests.cs`.
- **The tests:** four crashes in a row are a case of `RulesTests.cs`. Logging off is tested through `Leave()`, a real one stays for a person. The question of `install.ps1` gets none: it needs a real console, and O-26 answers it.
- **The click, decided:** Chrome drops a click of the mouse within 500 ms after a finger, also in an empty page without our window. Not our code.
- **The time of CI:** 7 s less here. What helps is the split of the jobs in #93.
- **Left, rare:** after a start that ran into its 60 s, a hub that the user starts in the next pause has only the tries that are left. To begin anew for it would go on for ever.

### B-204 · GitHub Copilot observer, CLI and VS Code
`todo` · M · deps: B-201, B-202
One source for both: `~/.copilot/session-state/<id>/`. A session is live when the
process named in its in-use lock is alive (most locks are stale); in VS Code that is
`copilot-runtime`. In the tail of `events.jsonl`, an open `permission.requested` is a
prompt. The file appears only once a chat is active. Record which field tells VS Code
from the CLI. Hooks add instant changes: `notification` covers permission prompts and
idle. HTTP hooks to localhost need `COPILOT_HOOK_ALLOW_LOCALHOST=1`; otherwise use
the shim. Add our own file under `~/.copilot/hooks/`; never edit someone else's.
VS Code's older local chat does not use this folder as far as we know: show "not
visible" for it.
Run the table of situations of B-201 (`packages/agents/test/situations.ts`) on its recording.
Done when: sessions from both show the correct status, also when the open request is
far back in a long log.

### B-205 · Grok Build (formerly Cursor) observer
`todo` · M · deps: B-202
CLI sessions (hooks, sessions directory) and IDE agents (local state). Support
both generations: machines still run Cursor under its old name (`agent`,
`cursor-agent`, `~/.cursor`) next to the renamed `grok` CLI and `~/.grok`.
Detect what is installed instead of assuming. Replace `agent-status`'s
`cursor` and `cursor-ide` providers; read the IDE database only as B-023 does.
"Waiting" may exist for the Cursor IDE (a field in its database) and Grok 1.x
(hooks, event log), and is not known for the Cursor CLI and Grok 2.x. Prove each
one with a recorded fixture; until then show `unknown`, never "working". For Cursor,
`agent-status` found 0 of 1,856 stored chats recent while Cursor was running, so do
not trust that reader's zero. Take the newest ids from `composerHeaders` by
`recency` (indexed; `lastUpdatedAt` is not) and read each `composerData:<id>` by
exact key, then check `hasBlockingPendingActions` while a command waits for approval.
Do not take every process with the bare word `cursor` in its command line for a running Cursor, as
`agent-status` does: in O-12 a shell that only named it counted.
Run the table of situations of B-201 (`packages/agents/test/situations.ts`) on its recording.
Done when: CLI and IDE sessions show up; each surface is labelled with what it can
tell; a broken IDE-state read shows as a failed source, not as zero sessions.
**2027-01-02 (the owner):** this is the agent that he uses most, in the desktop app of Grok Build, its Agents window. So that surface comes first, and the others only as far as they come for free. It comes right after B-202, with its hooks. Its proposal is written next to B-202.
**Proposed on 2027-01-02 in #99: the local agents of the Agents window, then its two hooks. Nothing is built before O-29.** No public page says what the app writes on disk, and it has no hook event for a permission or a question, so only its files can show a wait. The `grok` CLI and the CLI of Cursor are left out. Its first probe script was checked
and is being written again: it did not read what is only in the WAL, and names could get into its report.

### B-206 · Codex observer
`todo` · M · deps: B-201, B-202
Hooks for changes (Codex has 14 events, `PermissionRequest` among them; each must
be trusted once in Codex) and `codex app-server` for the list. A second app-server
sees history, not another server's live waits. Do not parse rollout files: newer
versions moved history to SQLite. Codex is not installed on the work machine, the
only one that uses m-control for now: ask the owner whether this item is still
wanted before starting it.
Run the table of situations of B-201 (`packages/agents/test/situations.ts`) on its recording.
Done when: CLI sessions show the correct status; tested with two servers that
share one home.
**2027-01-02 (the owner): wanted.** Codex comes to his private computer soon, next to Claude Code, also to work on m-control. It is not on the company laptop. It comes after B-205 and B-204.

### B-207 · Cloud agent observers
`todo` · M · deps: B-201
Grok Build Cloud Agents API and GitHub agent-tasks API, polled within rate
limits, with deep links. Reuse `agent-status`'s cloud code.
Done when: cloud sessions appear alongside local ones with a `cloud` badge
and open in their web UI.

### B-208 · Profiles and accounts per agent
`done` · M · deps: B-201, B-203, O-23
Several config homes per agent (for example a private and a work Claude
profile), labelled, each with its own hooks and status.
**The owner answered A on 2027-01-01 (O-23); it is built after B-203.** The proposal is in #87, attacked and corrected: the folders are named in the config of `mctl`, the word of a folder is content like a title, and one helper on Windows serves all. The hooks for each profile are B-202's. Best built after B-217 and B-203.
Done when: two profiles of one agent show as separate, labelled sessions.
Merged on 2027-01-01 as daa0632 (#87). Left for B-139. To see on Windows: O-25.

### B-217 · Shared settings
`done` · M · deps: B-111, B-119, B-125, O-21
Cut from B-111 on 2026-12-31 (the owner, #69): the table, the shape, the topic and the route of the settings that all screens share (#54, decision 2), with the first two that do
something, the limits of an alert and of the takeover, and the first real action. The design of B-111 has what a shared setting needs: scope, audit, a hub of another version, the last
one wins for each field, a new and a removed device, a damaged store. Right before B-209, which uses the limits; until then they move the marks on the wait bars.
**Merged on 2027-01-01 as 4be0d86 (#85),** verified there. It is contract 8 and the third migration. For Phase 7, or sooner: when the answer of a change gets
to the page before the message of the stream, the row steps back for a moment and a tap in that gap is lost (`limits-changes.ts`). It could not be made to happen on one machine.
Done when: a shared setting reaches the other screens at once, survives a restart of the hub, and is refused for a device without the scope.

### B-209 · Attention engine and the "Needs me" lane
`todo` · M · deps: B-203, B-217
An `AttentionItem` spec; severity and ordering rules; dedupe; acknowledge and
snooze; "Needs me" as a lane and as a filter on the agents view (waiting for
input, waiting for permission, finished, failed). The rules are in `docs/design/README.md`:
the alert and takeover limits come from settings, and a failed session raises an alert.
**Before its proposal: O-17,** what the owner has learned from a week with real sessions.
**"A new device has signed in" becomes one of these items too** (the owner, 2026-12-29): one tap closes it on every screen.
Until then each browser remembers for itself what it has shown (B-105, B-115).
Its lane says "a source has failed", which the contract cannot say yet: I-25 comes first.
The design left these open; decided on 2026-12-24, and the brief is updated with this item:
- An alert is due for the oldest wait that is **not covered** by "Got it" or "Remind me".
- The latest tap wins, for every wait that the alert or the takeover named.
- After a tap, whatever is still due comes next: a failure, or a wait that was not named.
- "Got it" on a failure ends that alert for good. The tile stays red until the session is
  opened.
- Esc never confirms anything while a chat is open: it leads back to the board.
- "Can't tell" also when no session can be read, not only when a source has failed.
- The list of waits adds the title when a project has several sessions.
Done when: every agent status that needs the user produces exactly one item,
and acting on it clears the item; each rule above has a test.

### B-210 · Notifications and escalation
`todo` · M · deps: B-209; decides D-11
In the dashboard: glow and pulse. Normal toasts through the PWA Notification
API. For critical items, a persistent native toast that does not auto-dismiss
**plus** a full-strip takeover on the Xeneon until acknowledged. Optional
sound. Repeat if unacknowledged. Quiet hours and a focus mode. These channels
are shared later by reminders (B-405). A takeover ignores touch **and keys** for its first
second, so that nobody dismisses it by accident. Sound and quiet hours are in the settings.
Done when: each severity reaches the right channels on the real machine, and
nothing critical can disappear without an acknowledgement. Starting the hub raises
nothing for old results, but one item for every wait that is still open; Do not
disturb ends with one summary; an open wait is repeated once, not in a stream.

### B-211 · Read-only session detail and deep links
`done` · M · deps: B-203
A timeline of messages and tool calls, files touched, branch and diff stat.
Links to open the terminal window, the IDE, the Remote Control URL or the
cloud page. Transcripts are read on demand, never stored by the hub. The project, the title
and the branch are there in full, because tiles cut them and touch has no tooltip.
From B-203 (2027-01-01): the preview from the end of the log is this item's, because it reads the text of a message.
Done when: opening any observed session shows what it is doing in at most two
taps.
**Decided by the owner on 2027-01-01,** on top of the approved picture of [an open session](docs/design/images/strip-open-session.png):
- It opens with the steps in short, and with the last answer or question of Claude in full.
- A switch shows the whole conversation instead. The view can also fill the whole window, because answers are often very long.
- It only reads. Writing to a session is Phase 3. The view of a conversation is built so that the chat (B-307) can use it, with messages that do not
  depend on the log of one agent. Nothing of it is stored by the hub, then as now.
- The text appears only after a tap, on a signed-in browser of this computer.
- He looks at the pictures before it is merged. The buttons are B-142.
**Built on 2027-01-02 in #90, accepted by the verifier, the last time at 4c29e6d, merged as 66e0333 the same day, after the owner had looked at the pictures.** A view that nobody closes stays open (A, his answer).
Cut from it, with the reason in its design: the numbers of lines changed ("+18 -41"), because git in the folder of a session can start programs that the folder names, and how long a command took, because the log counts the wait for a permission too.

### B-142 · Buttons of an open session: show the terminal, open the folder
`doing` · M · deps: B-211 · branch: b-142-buttons-of-an-open-session
Cut from B-211 on 2027-01-01. The owner wants both buttons of the approved picture together with the view, and tries them on his Windows himself.
The first is the hard one: the program that a session runs in has to come to the front, from a page in a browser or from the window of B-108, which never has
the keyboard. Windows lets only some programs do that. Windows Terminal has many tabs in one window, and VS Code and the desktop app are other cases.
A button starts something on this computer because a page has asked, so it is an action of the hub with a scope, for a session that the hub knows, and takes no path
and no command from the page.
Done when: each button does what it says for a session in a terminal, in VS Code and in the desktop app, or says why it cannot; and the owner has tried it.
**Windows allows it in one way that a browser can use, seen in CI on 2027-01-02 with a real Chrome, Edge and the window of B-108:** the window pattern of UI Automation. Inside, Microsoft's own code sends a reserved key (0xB9), which an antivirus may look at. Everything else only
flashes in the taskbar. It is being built in #93 on the branch of B-211, and not merged before the owner has tried it.

### B-144 · Leftovers of B-211
`todo` · S · deps: B-211
From its verifier and its implementers (#90).
- **`pnpm mutation (agents)` takes 13 to 14 minutes of its 15,** and 3 is the budget in ROADMAP. Divide it over two runners, or leave files out with a reason. The next item in `packages/agents` can push it over.
- The line `conversation-entry-left-out` comes once for each opening of such a session, and should come once for each session.
- The page drops entries above 2,000 only while the reader is at the end. A view that is open further up for days grows.
- A made-up line of 8 MB can hold the hub for 0.5 s, and a log of blank lines goes back in very small steps.
- **Whoever scrolls down at the end while text arrives stops following it** and sees "To the end" instead (`follow()` and `scrolled()` in `session-view.ts`). A movement towards the end should not count as leaving it.
- On a computer that is slowed down six to eight times, the check "the end, with a finger alone" in `smoke-page` failed once in 40. It is not our code: a bare page with boxes that scroll sideways does the same with made-up touches. Let the check put its finger beside the text (x outside of `.message`): 0 of 30 then. On the Xeneon, flick
  quickly over a block of code some ten times: only a real finger can say whether anybody meets it.
- In the steps, a note such as "summarised" stands above texts that came before it.
- In the whole window a long answer with much code shows only a third more than beside the lane. Two columns of text would help, and Chrome cuts long code there: try it on the Xeneon first.
- What the owner types in VS Code, the desktop app and Remote Control has been seen in no recording. Look at a prompt from each.
- From B-139, which came together with it: no test notices when the patience around the `look` of a log goes, or when each profile gets a patience of its own (`claude-registry.ts`, `index.ts`). And the list of the session files counts in no limit for hanging files: with two files, a conversation and that list, all
  four threads of Node can hang.
- **The check of the focus ring with long names can look too early** (`smoke-page-ring.mjs`, `ringFaults`): seen once on Windows before the merge of #90. It gives the focus to the next tile and waits for two timers, and on a slow moment the names of the tile before still lie there. `tip.ts` is right: they are moved with the next
  drawing. Let the check wait until the names belong to the tile that has the focus and have their place.
- **`checkMoving` in `smoke-page-session.mjs`, "who is at the end goes with what comes",** waited 30 s in vain once on Windows (run 53336015427, attempt 2). It can be the fault above, of whoever scrolls down at the end. This one, the ring, and a slow test of the helper of #93 (`claude-node.int.test.ts`, seen twice) are being looked at since 2027-01-02.
- The first point, the time of the mutation tests, is done in #98: two jobs of about 5 minutes.
Done when: the first point is done, and each other one is done or decided.

### B-145 · The window program shows the terminal, without a key
`todo` · M · deps: B-108, B-142
Found by the probe of B-142. After a tap in the window of B-108, its program may bring another window to the front by itself: no reserved key, no flash, no PowerShell, and it can find the exact one of two terminal windows. In CI 15 of 15.
It needs: a way from the page to the program (web messages are off there on purpose), or from the hub to the program; the walk from the process to the window in C#; and the PowerShell helper stays for a tap in a browser. Worth it when the owner keeps the
buttons, or when the antivirus of the laptop does not like the helper.
Done when: a tap on "Show the terminal" in the window of B-108 brings the right window in an installed version, and the log of no other program sees a key.

### B-212 · Agent tiles: grouping, ordering and touch gestures
`todo` · M · deps: B-209
**Before it starts: O-17.** Tiles grouped by project. They keep their spot and never sort themselves: "attention first"
is the job of the lane (`docs/design/`). A tap opens the chat of a managed session and the
details of an observed one. A long press lifts a tile to move it to another spot (`docs/design/`,
"Moving a tile"). The tile is inserted: only the tiles from the new spot towards the old one, up to
the first empty spot, make room. A tile may leave its project's group, which only decides where a
new session appears (ADR-0017). Start from `spot-drag.ts` and `drag.spec.ts` in `1f388e3` of #43. Two
things are missing there: `place` and `shownAt` in `spots.ts` move every tile between the two spots,
also past an empty one, and no test covers a mouse that leaves the window. There is no swipe, and no
gesture ever approves anything. The approved design shows neither pinning nor a menu: ask the owner
before adding one. Keyboard equivalents for everything.
Done when: usable by touch alone on the Xeneon, and by keyboard alone on the
desktop.

### B-213 · Move agent-status onto the hub
`todo` · S · deps: B-203 to B-207
`mctl agents` reads from the hub when it runs and falls back to local
scanning otherwise; the `agent-status` tool is deprecated for one release,
then removed.
Done when: CLI output matches the dashboard; the deprecation is noted in
CHANGELOG.

### B-214 · Remote approve for Claude sessions (stretch)
`todo` · M · deps: B-202, B-203, B-211, O-9
Only for sessions started in a terminal; sessions the dashboard starts answer
through the SDK (B-303). Needs Claude hooks to be allowed on the machine, and the
work machine blocks them (B-024), hence O-9. A blocking
`PermissionRequest` hook waits a configurable time for a decision
from the dashboard, then falls back to the terminal prompt. Each answer is bound to
one request id and checked again when it is sent; any failure leaves the terminal
in charge and never means "deny". Every decision goes into the audit log. The rules in
`docs/design/README.md`, "When Approve and Deny work", hold here too. What the owner sees is
exactly what the answer is bound to: no later event can change it (B-202).
Done when: a permission prompt from a terminal session can be approved or
denied on the Xeneon, and a timeout leaves the terminal prompt intact.

### B-215 · Close Phase 2 and tag v0.6.0
`todo` · S · deps: B-201 to B-213
Done when: a week of daily use without cycling windows to find a waiting
agent (owner's call).

### B-216 · Answer Copilot in VS Code from the dashboard (stretch)
`todo` · M · deps: B-204, B-211
Watching needs only B-204. Answering goes through the local endpoint of VS Code's
agent host: one file per window under `agent-host/local-endpoint/entries/`, with a
named pipe and a token. Use Microsoft's MIT client for the Agent Host Protocol. Check
that the owning process is alive, because old entries stay behind. The token gives
full control of that host, so read it when connecting and never store or log it.
Done when: a tool confirmation in VS Code can be allowed or denied on the Xeneon, or
the spec records why not; a failure leaves the prompt in VS Code.

---

## Phase 3 · Managed sessions: native chat

### B-301 · Spike and decide the driver strategy (ADR)
`todo` · M · deps: B-215; decides D-07
Start from native drivers for Codex and Copilot and ACP for Grok Build (D-07).
Run ACP against Copilot and against Claude/Codex through their adapters too;
measure gaps (images, interrupt, approvals, resume, model and mode) against
the native SDKs. Also measure the universal fallback: the agent's own CLI in a
terminal the hub owns (I-08), including `claude attach` for Claude background
sessions. It works the same for every agent and avoids D-08, at the price of
a terminal instead of a native chat. Note that the Claude ACP adapter is built
on the Agent SDK, so ACP does not avoid D-08.
Include two requests open at once and a reconnect while one is open.
Done when: the ADR names a driver per agent, with the measured reasons.

### B-302 · Driver interface, capability flags and the ACP driver
`todo` · M · deps: B-301
`spawn`, `send`, `interrupt`, `approve`, `attach`, `resume`, plus capability
flags the UI reads; an ACP client driver; one writer per session enforced. Clear
`CLAUDE_CODE_CHILD_SESSION` and `CLAUDECODE` when starting an agent, or its
sessions can be hidden from every list. Drivers and agent SDKs live in `apps/hub`, not in
`packages/agents` (ADR-0015). That holds for B-303 to B-306 too.
Its proposal says what is recorded as a golden fixture, on which machine, how it is scrubbed, and who proves that nothing
personal is left (from B-106). A demo hub starts no driver.
Done when: an agent running over ACP can be driven end to end against
fixtures and against the real agent.

### B-303 · Claude managed driver
`todo` · M · deps: B-302, D-08
ADR-0009, rule 4, says how the hub handles a credential from an agent's files, not that it may
use one: whether an agent's own login token may be used is D-08. Settle with it whether the hub
may hand an API key to an agent process through its environment. Hooks and the agent's shell
inherit that.
Done when: D-08 is settled and recorded, and a Claude session can be
started, chatted with, interrupted and approved from the dashboard.

### B-304 · Copilot managed driver
`todo` · M · deps: B-302
The SDK moved: `@github/copilot-sdk` is deprecated in favour of
`@microsoft/copilot-sdk` 2.x.
Done when: the same as B-303, for Copilot.

### B-305 · Codex managed driver
`todo` · M · deps: B-302
Done when: the same as B-303, for Codex.

### B-306 · Grok Build managed driver
`todo` · M · deps: B-302
Done when: the same as B-303, for Grok Build.

### B-307 · Chat UI
`todo` · L, split before starting · deps: B-302, B-101
Streaming messages; tool-call cards; markdown and code; a diff viewer;
attachments (file picker, drag and drop, pasted screenshots, links);
stop/interrupt; inline approvals; model and mode picker; resume. Composer
history and drafts. Build the request sheet by `docs/design/README.md`, "When Approve and Deny
work": a double tap must never answer a request that nobody has read. The design shows two open
requests; add a layout for three and more. The chat shows the project, the title and the branch
in full, as the details do (B-211).
Done when: the B-303 scenario works fully by touch on the Xeneon and by
keyboard on the desktop; each of those rules has a test, by touch, mouse and keyboard.

### B-308 · New-session flow
`todo` · M · deps: B-307
Choose agent, profile, repository or directory, optionally a fresh git
worktree (parallel agents without conflicts), a starting skill or prompt
template, and a model.
Done when: a session is two taps away from the agents view.

### B-309 · Remote approve for Copilot, Grok Build and Codex where hooks allow
`todo` · M · deps: B-214, B-204 to B-206
Copilot's `permissionRequest` hook fires before its own rules run, for calls
it would have allowed anyway, so a hook that always waits would slow every
tool call.
Done when: each supported agent's terminal prompts can be answered from the
dashboard, with the same timeout fallback as B-214; unsupported ones are
listed in the spec.

### B-310 · Skills and commands catalog panel
`todo` · M · deps: B-307
Project and global skills and commands for each agent (Claude, Copilot,
Grok Build, Codex) in a side panel. Clicking one inserts it into the composer
or starts a new session with it.
Done when: the catalog matches each agent's own listing for a given directory.

### B-311 · Continue an ended external session here
`todo` · S · deps: B-302
Once the external process has ended, "continue here" resumes the session as
managed. While it still runs, it stays read-only (one writer).
Done when: covered by tests for both cases.

### B-312 · Audit log of actions on agents
`todo` · S · deps: B-302
Every prompt sent, approval and interrupt from the dashboard is recorded with
time, session and decision.
Done when: the audit log is viewable in the dashboard and exportable.

### B-313 · Close Phase 3 and tag v0.7.0
`todo` · S · deps: B-301 to B-312
Done when: the Phase 3 exit criterion in ROADMAP §4 holds.

---

## Phase 4 · Extension platform: capabilities, providers, widgets

### B-401 · Capability, provider and widget model (ADR and specs)
`todo` · M · deps: B-215; decides D-10
Additive manifest field `provides: [{ capability, version, ops }]`; the
`{ op, args }` request shape over Tool Protocol v1; result validation against
the capability schema; caching; refresh by polling or file watch; providers
emitting attention items; freshness and failure shown on every widget. ADR-0009, rule 4, does not
name a token that a service returns when the hub signs in: if a provider brings one, add it to
what the rule covers.
Done when: the ADR is Accepted and the specs are archived.

### B-402 · Provider kit: schemas, conformance and scaffolder
`todo` · M · deps: B-401
JSON Schema per capability, exported from contracts. `mctl provider test <id>`
runs the capability's conformance kit. `new:provider --capability=…` for
node, python and powershell.
Done when: a scaffolded provider passes its kit with no edits beyond sample
data.

### B-403 · Widget host
`todo` · M · deps: B-401, B-105
A tile grid; per-layout arrangement with drag and drop on touch; widget
instances bound to one or more providers, with merged results; `markDone` and
similar actions routed to the owning provider and hidden when it is
read-only. A moved widget is inserted, as in B-212. The spike of B-103 (ADR-0017, commit
`1f388e3` of #43) has a start for both: a widget named by data and loaded when it is shown
(`widget-host.ts`), and a drag over equal spots. Widgets of different sizes, and a
board that scrolls, were not tried: its tiles set `touch-action: none`.
Done when: the arrangement survives restarts, per layout mode.

### B-404 · The `wire-provider` skill: describe it, an agent builds it
`todo` · M · deps: B-402
Works from any agent that loads repo skills; it does not need managed
sessions. Describe the data you want ("my todos from Microsoft Graph plus a markdown
file in my vault"); the agent builds the provider in the right
bucket (generic, personal or client), runs the conformance kit, registers it
in config, and shows a preview to accept. The agent gets tools to check the
result, read its errors and see a picture of it. It never grants permissions.
Guardrails: no secrets in code; bucket rules enforced.
Done when: one real provider has been built this way end to end.

### B-405 · `todo@1`: local todos and loud reminders
`todo` · M · deps: B-402, B-210
A built-in local provider (title, due date, remind-at, done, snooze); the hub
scheduler fires reminders through B-210's channels; `mm todo add …` for
quick capture from a terminal, a Stream Deck key or an Actions Ring item. The command fails
while the hub is off (ADR-0015), and a key or a Ring item has to show that.
Done when: a reminder cannot be missed (persistent until acknowledged), and
quick capture works from the CLI and never loses a todo without saying so.

### B-406 · `checklist@1`: the Today widget (opt-in)
`todo` · M · deps: B-402
A generic checklist widget, separate from todos. The contract carries stable
item ids, groups in a fixed order (meetings, act today, reviews, know, still
open), links, due times and a footer naming sources that failed. Marking done
toggles the checkbox in the source file: re-read first, write atomically,
touch nothing else, and leave the file alone if it changed meanwhile. A
`refresh` operation may start the agent run that produces the list. The
example provider reads a markdown checklist file. Work-specific adapters (a daily-plan skill's output
and its "mark done" path) are built on the work machine, in the client's own
directory, through B-404 or a prompt, and never committed here.
Done when: the widget works with the example provider, and a work adapter
exists locally on the work machine.

### B-407 · Personal tools section behind a feature flag
`todo` · M · deps: B-403
Run tool actions from the dashboard with typed inputs (an additive manifest
`inputs` schema) and live progress from protocol events. First: yt-download.
Done when: hidden unless enabled, and a download can be started and tracked
from the dashboard.

### B-408 · First personal provider in m-control-personal
`todo` · S · deps: B-402, B-020
For example, todos from an Obsidian markdown file.
Done when: it lives in m-control-personal, passes its kit, and feeds
`todo@1`.

### B-409 · Close Phase 4 and tag v0.8.0
`todo` · S · deps: B-401 to B-408
Done when: the Phase 4 exit criterion in ROADMAP §4 holds.

---

## Phase 5 · Work sections

### B-501 · `pull-requests@1` with a GitHub provider
`todo` · M · deps: B-409
Mine; review requested from me (personal and team, with noise rules for
shared repositories); unanswered asks addressed to me. Reuses agent-status's
GitHub code. The Azure DevOps provider is B-506, so nothing in the contract may be true for GitHub
only.
Done when: both lists match what GitHub shows, and each item states why it is
there.

### B-506 · Azure DevOps provider for `pull-requests@1`
`todo` · M · deps: B-501
The same lists as B-501, from Azure DevOps. Its organization, projects and token stay in the local
config, never in this repo. The fixtures are invented.
Done when: the provider passes the same conformance kit as the GitHub one, and both lists match what
Azure DevOps shows on the work machine.

### B-502 · `work-items@1` with Azure DevOps and Jira providers
`todo` · M · deps: B-409
Work items assigned to me that changed, are blocked, or are due soon. Client
configuration stays local.
Done when: the lists are correct on the work machine.

### B-503 · One-tap agent actions on PRs and work items
`todo` · M · deps: B-501, B-506, B-308
Review a PR, address review comments, test a branch: each starts a managed
session with the matching skill and context.
Done when: each action starts a working session in at most two taps, for a pull request from GitHub
and for one from Azure DevOps.

### B-504 · Review requests and asks in "Needs me"
`todo` · S · deps: B-501, B-209
Done when: they appear with the right severity and clear when answered at the
source.

### B-505 · Close Phase 5 and tag v1.0.0
`todo` · S · deps: B-501 to B-504, B-506
Done when: the Phase 5 exit criterion in ROADMAP §4 holds.

---

## Phase 6 · Comfort layer

Accepted extras. None of them blocks an earlier phase, and each can be pulled
forward once its own dependencies are done. B-601 is the best candidate: it
needs only Phase 2.

### B-601 · Stream Deck live keys
`todo` · M · deps: B-209; B-214 for approve
A Stream Deck plugin: attention count, a blinking key for critical items, tap
to open the newest one, approve and deny. Keys are placed through the existing
deck specs, so the generator stays the only source of the profile. The plugin is an app under
`apps/` and a client of the hub's API (ADR-0015). The design says that no single key approves
anything (`docs/design/README.md`), and this item asks for exactly that: settle it with the owner
first.
Done when: a waiting agent is visible on the deck within ~2 s, and the
generated profile still passes its checks.

### B-602 · MX Master Actions Ring actions for the hub
`todo` · S · deps: B-214, B-405
Approve, deny, next attention item, quick todo, placed through the logi-options
specs. An approval always shows what is being approved before it is sent. The same question as in
B-601: the design allows no approval by a single press.
Done when: each action works from the Ring and is in the audit log.

### B-603 · Local voice dictation in the composer
`todo` · M · deps: B-307
Speech-to-text that never leaves the machine. The hub runs on a laptop without
a large GPU, so start with a spike: measure a small local model there (CPU,
integrated GPU or NPU) for Polish and English with code terms. Sending audio to
the home PC's GPU would need Phase 7.
Done when: dictating a prompt is faster than typing it on the hub's own
machine, or the item is dropped with the measurements.

### B-604 · Usage and limits meter per account
`todo` · M · deps: B-208
Where the agent reports it: Claude plan windows (an experimental SDK call),
Codex rate-limit percentages, Copilot credits. Shown per profile, with "not
available" where it is not. A call that needs an agent SDK belongs to `apps/hub`, also when it only
reads: `packages/agents` may not import one. ADR-0009, rule 4, is no permission to read usage
with an agent's own login token: that is D-08.
Done when: the numbers match each agent's own usage view.

### B-605 · End-of-day digest of agent work
`todo` · S · deps: B-211
What each session did, what is still open, what needs a decision tomorrow.
Done when: one tap produces the digest from the day's sessions.

### B-606 · Command palette and global quick capture
`todo` · S · deps: B-212, B-405
`Ctrl+K` in the dashboard, plus a hotkey route (Stream Deck or Actions Ring)
to capture a todo or a prompt from anywhere.
Done when: every dashboard action is reachable from the palette.

### B-607 · Prompt suggestions while typing
`todo` · M · deps: B-307
Suggestions in the composer from context: the session, the skills, history.
Done when: suggestions appear without slowing typing, can be turned off, and
their cost per day is visible.

### B-608 · Close Phase 6 and tag v1.1.0
`todo` · S · deps: B-601 to B-607, done or dropped
Done when: the Phase 6 exit criterion in ROADMAP §4 holds.

---

## Phase 7 · Trusted devices: tablet, phone and other computers

The hub keeps running on one machine; other devices watch it and, if allowed,
act on it. Whoever controls the hub can run code on that machine, so security
comes first here, not last.

### B-701 · Content-free push notifications to the phone
`todo` · S · deps: B-210, D-15
Outbound only, through a self-hosted ntfy or similar. The message says that
something needs attention ("1 agent is waiting"), never the repository, the
ticket or the prompt.
Done when: a critical item reaches the phone, and a test proves that no
session content is in the payload.

### B-702 · Threat model and remote access ADR
`todo` · M · deps: B-215, D-15; decides D-14
Cover a stolen or shared device, a compromised relay, a malicious web page, a
leaked credential, and injected text in a session that asks for approval.
Choose the transport: a private network or an end-to-end encrypted relay,
always outbound from the hub.
From B-115, two questions that only a device elsewhere raises. A session was `full`, then `local-only`, and is `full` again
when the device comes back: it still gets the title from before that (never the one from between). Is that enough? And such
a connection can be dead without anybody noticing, so the stream needs a sign of life then.
Done when: the ADR is Accepted, and each threat names its control and the test
that proves it.

### B-703 · Device pairing, identity and revocation
`todo` · M · deps: B-702
Pair by a short-lived QR code shown on the hub's own screen and confirmed
there. Each device gets its own key pair with a non-exportable private key,
short-lived credentials bound to it, an expiry, and a name in a device list
where it can be revoked at once.
Done when: a copied credential is useless on another device, and revoking a
device cuts its open connection within seconds.

### B-704 · Scopes, sensitivity and step-up for remote devices
`todo` · M · deps: B-703
A new device can only see status. Reading content, approving, and controlling
sessions are granted one by one. Sessions marked `local-only` never leave the
hub, and `status-only` ones leave without titles, branches or content, but with the name of the project
(owner, 2026-12-28). Approving and
controlling remotely need a fresh confirmation (passkey or biometrics). One
switch turns all remote access off.
Done when: tests cover every scope and sensitivity combination on the hub
side, not in the UI.

### B-705 · Remote transport
`todo` · M · deps: B-702, B-703, B-704
Implement the transport the ADR chose, behind the same API and event stream.
No inbound port is opened. The hub works unchanged when the transport is off.
Done when: a paired tablet follows status over the internet, and a network scan
of the hub's machine shows nothing new.

### B-706 · Several hubs in one dashboard
`todo` · M · deps: B-705
Merge sessions and attention items from several machines by `hubId`, and show
clearly when one is offline or stale.
Done when: two hubs show side by side, and losing one never looks like "nothing
is waiting".

### B-707 · Tablet and phone layouts
`todo` · M · deps: B-705, B-105
An installable web app with the reserved mobile layout mode: status first, then
approve and reply where the device is allowed to. With the phone sideways, a tile that is too low
becomes the compact one, so that status and time are never cut or covered (B-105).
Done when: "what needs me, and act on it" works one-handed on a phone.

### B-708 · Independent security review
`todo` · M · deps: B-701, B-703 to B-707
A review by someone, or an agent, that did not build it, against the threat
model, plus an attempt to break pairing, scopes and revocation.
Done when: no open finding above low severity.

### B-709 · Close Phase 7 and tag v2.0.0
`todo` · S · deps: B-708
Done when: the Phase 7 exit criterion in ROADMAP §4 holds.

---

## Ideas (not accepted yet)

Promote an idea by giving it a B-number in a phase. Drop it by setting it to
`dropped` with a reason.

Promoted on 2026-12-21: I-01 → B-607, I-02 → Phase 7, I-03 → B-601, I-04 → B-602, I-05 → B-603, I-06 → B-604, I-09 → B-605, I-10 → B-606, I-12 → B-706.

### I-07 · Chat with cloud agents from the dashboard
`idea` · M
Follow-ups and stop for cloud agents through their APIs.

### I-08 · Interactive terminal sessions through a hub-owned PTY
`idea` · L
`mm claude` (and similar) starts the agent in a PTY the hub owns, mirrored to
the terminal, so a "terminal" session is fully interactive from the
dashboard too. B-301 measures this as the fallback for managed sessions.

### I-11 · More harnesses through ACP
`idea` · M
Antigravity, Gemini CLI, OpenCode and others, once the ACP driver exists.

### I-13 · Session search and history
`idea` · M
Search past sessions across agents by repository, text or date.

### I-14 · Session templates and presets
`idea` · S
Saved combinations of agent, profile, repository, skill and model as
quick-launch tiles.

### I-15 · Kubernetes pod inspector
`idea` · M
Carried over from the old PROJECT-CONTEXT "what's next".

### I-16 · Presentation mode
`idea` · S
Hide titles and content on every dashboard while the screen is shared or
someone is nearby. Uses the same sensitivity levels as B-704.

### I-17 · Hidden mini-games for the wait
`idea` · S
A few small games of our own, hidden in the dashboard, to pass the time while an agent works.
Playable by touch on the strip and in a window, and offline. A game never hides what needs the
owner: when an agent waits or fails, it pauses at once, the attention item shows on top, and the
game goes on where it stopped. A game loads only when it is opened, and it sends nothing. It can
be switched off. Not before the dashboard shows real sessions.

### I-18 · Launcher for Obsidian notes
`idea` · S
Open a chosen note, or today's, with one tap on the dashboard or a Stream Deck key. It opens
Obsidian and does not show or edit notes itself. From the old VISION.

### I-19 · Generated commit messages
`dropped` · S
From the old VISION. Dropped on 2026-12-25: the coding agents already write them.

### I-20 · A small app for the watch (Wear OS)
`idea` · M
What needs me, on the wrist: the number of waiting agents on the watch face or in a tile, and a short
vibration when something critical comes. The owner has a Galaxy Watch Ultra. Try B-701 first: Android
shows the notifications of the phone on the watch too, so that may be enough without an app. An app of its
own is a paired device like any other (B-703, B-704): status only at first, and approving from the wrist
needs the same fresh confirmation. Not before Phase 7.

### I-21 · Session notes: m-control reads what your own workflow already writes
`idea` · M
From the owner (2026-12-28). His skills work in phases and write the phase and the estimated time left to a
`progress.json`. The dashboard should show such things on the tile, for any developer and any format.
**m-control adapts to the workflow, never the other way round:** nobody has to change a skill or a script for it.
- **A small contract of our own** for what a note can be: first `progress` (phase, step of steps, percent, time left)
  and `label`. The dashboard decides how it looks. No HTML and no templates.
- **An adapter per format, set up by the user:** where the file is, how it belongs to a session, and which field is
  what. A mapping in the config for simple JSON or text, a small script for the rest. An agent writes it from an example
  file and shows a preview, as in B-404. It reads the format without a model: no AI at every reading.
- **Which session wrote the file** is the hard part. The folder alone is not enough: two sessions can share a repository.
  Without a session id in the file, look at who wrote it: a hook (B-202) or the log of the session may name the file. When
  it stays unclear, show the note for the project or not at all, and never guess.
- A note never changes the status. It has an age, fades when it is old, and goes with its session. An estimate of an agent
  is shown as one ("~12 min"). Its text counts as content (`sensitivity`), like a title.
- Prove that it is general with two formats that have nothing in common: the owner's `progress.json`, and the task list of
  an OpenSpec change ("7 of 12").
Not before B-201 and B-202. B-401 has to know about it, so that this does not become a second kind of provider.

### I-22 · `mctl setup`: an agent that sets up m-control with you
`idea` · L
From the owner (2026-12-28), for the day when others use m-control: a colleague first, later perhaps more. An
interactive guide after the install. It says what is possible, asks what the user wants and how they work, and then sets
up the config, the hooks, the providers (B-404) and the adapters of I-21, and writes those that are missing.
- The install itself stays a plain script that always does the same (ADR-0016). The guide starts after it, and m-control
  works without it.
- The agent only asks, writes and explains. Everything it does goes through commands and schemas that work without it, and
  `mctl doctor` checks the result.
- Start as a skill for the coding agent that the user already has, so that m-control needs no model and no key of its own.
- It shows each file and each hook before it changes it, and all of it can be undone.
Not before B-404. `docs/VISION.md` says that m-control is no product: decide that again before others get it.

### I-23 · The page says when a newer hub has taken over
`idea` · S
Found with the attack on B-111 (#69). A page that stays open keeps its own version when the hub is updated and the contract is the same: the page said 0.4.0 next to a
hub of 0.5.0. It loads itself again only for another contract. The start of the stream could name the version, and the page could load itself again when nobody touches it.

### I-24 · The board in the forced colours of Windows
`idea` · S
Found by the verifier of B-125 (#66). With a contrast theme of Windows, every tile is black without an edge, a lit one looks like the others, and the wait bar is gone but
for its mark. Words and icons stay. The theme "High contrast" of m-control is not affected.

### I-25 · The stream says how each source is doing
`idea` · S
Found with the proposal of B-201 (#70). The design has "a source has failed" and "no sources set up", and the contract cannot say either: `notices` are fixed when the hub
starts. It needs a third topic with one entry for each source. After B-109, and before B-209, whose lane says it.

### I-26 · `mctl doctor` and a runtime that cannot be started, or does not end
`idea` · S
Found with B-130 (#74), and older than it. Every fault of a start is "not found on PATH", also a file without the right to run it. A runtime that is a wrapper leaves its child running after the 10 s,
and one that ignores the end signal holds `doctor` until it ends by itself.

### I-27 · Dim a screen in the evening
`idea` · S
From the owner (O-6, 2026-12-31): in a dark room the Xeneon is a little too bright, by day it is right. Two ways. The page draws itself darker, by one more choice in Appearance or by the hour: easy, works everywhere, and the light behind
the panel stays as it is. Or the hub sets the brightness of the monitor itself, which Windows can do for monitors that allow it (DDC/CI): nobody has tried whether the Xeneon does. The buttons of the monitor work until then.

### I-28 · What the night of 2026-12-31 taught about running agents
`idea` · S
For `.claude/skills/orchestrate/cloud.md` and `SKILL.md`, section 5. A merge through the API gets the address of the account that GitHub gives at that moment: look at the author of `merge_commit_sha` of the pull request first, because the address of
#81 came from a setting that had changed after its CI (acb596a). A restart of the process can also stop the agents; those that were running go on with a message to their id. And `pnpm verify` is red on every pull request while one commit in `main` fails `commits`, so that comes before any other work.
