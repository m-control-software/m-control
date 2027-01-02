# Design

## The gist

- **Windows lets only a program that the user has just used bring a window to the front.** The hub never is that
  program. Measured in CI: every plain request from it left the window behind and flashed the taskbar, from Chrome,
  from Edge and from the window of B-108. Explorer opened behind the browser too.
- **One documented call of Windows made both buttons work, in every try: the window pattern of UI Automation,**
  asked to give the window the state that it has. **The library of Microsoft behind it sends one reserved key
  (0xB9), inside our own hidden PowerShell.** No line of m-control sends a key, and a security product sees our process do it. This is said here, in the spec, in the `CHANGELOG.md` and in the
  steps for the owner, and it is the open question for him.
- **After asking, the hub looks which window has the focus,** and says `shown` or `behind`. The page never says more.
- **One hidden Windows PowerShell for each tap does it,** for both buttons. It compiles nothing. A tap costs about
  half a second for a window and one and a half for a folder, and the first one twice that.
- **A tab of Windows Terminal cannot be chosen,** and of two windows of a program the one that was used last comes.
  The page says so.
- **The folder is checked by the helper, right before Explorer is started:** a fixed disk, a folder that is there,
  never a file. `explorer.exe` runs a file that it is given. The folder is in no answer, log, error, store or audit.
- **Two actions with the scope `control`,** for a browser on this machine. The body is an id and a key.
- **Linux:** both buttons say that m-control cannot do it there.

For ten minutes: this, the table, decisions 2 and 4, and the open question.

## What the probe said

Run by the attacker of this proposal on `windows-latest` (Windows Server 2025, build 26100), with a real Chrome and
Edge, the real window of B-108, and a "hub" that is related to nobody. The foreground lock was on: the controls C0 and
C1 prove it. A hook watched every key. T is the window that is wanted. The runs are in the pull request.

| In front before | Way | T in front | Key sent |
|---|---|---|---|
| A clicked window | C0: the hub starts a program that calls `SetForegroundWindow(T)` | 0 of 15, flash | none |
| A clicked window | C1: the clicked window calls it itself | 15 of 15 | none |
| Chrome, Edge, a clicked window, the window of B-108 | `WScript.Shell.AppActivate`, `Interaction.AppActivate`, UI Automation `SetFocus`, `SwitchToThisWindow` | 0 of all, flash | none |
| Chrome, Edge | **The window pattern** | **6 of 6 each** | **0xB9** |
| A clicked window | The window pattern: T normal, minimised, maximised | 15 of 15, 15 of 15, 3 of 3 | 0xB9 |
| The window of B-108, after a tap | The window pattern | 6 of 6 | 0xB9 |
| The window of B-108, after a tap | **Its own process calls `SetForegroundWindow(T)`,** or hands its right on | **15 of 15** | **none** |
| Chrome, Edge | The page opens an address scheme of ours | 12 of 12 | none |
| A clicked window | `wt.exe -w 0 focus-tab` | 6 of 6, tab kept. A minimised window came back behind | none |
| Edge | `explorer.exe`, and three other ways to open a folder | 0 of 6 each, flash | none |
| Edge | `explorer.exe`, then the window pattern on its new window | 6 of 6 | 0xB9 |
| A hub that was started in a terminal, as from a checkout | `SetForegroundWindow` | 0 of 18 | none |
| Edge | **Both helpers as they are built below,** console and terminal, normal, minimised, maximised, and a folder | **27 of 27, and the word matched the screen each time** | 0xB9 |

What else it showed:

- `Interaction.AppActivate` does attach to the input of another thread inside, and still only flashed. It said "true"
  while the window was behind.
- The window pattern with the state "normal" made a maximised window small. With the state that the window has, it
  stayed as it was.
- Comparing processes lies: the focus of a plain console is in `conhost`, and its window belongs to the shell.
- `explorer.exe` ran `file.cmd` and opened `note.txt` in Notepad. For a path with `/` and for one that is not there
  it opened "Documents". No **name of a folder** started anything: `tool.exe`, `script.cmd`, `-x`, commas, `&`, `%TEMP%`.
- A mapped drive letter is not a disk of this computer. `DriveType` told them apart.
- A shell that Windows handed to the default terminal has no terminal among its parents. `Get-Process` found the
  window of a plain console, and the parents were read in 220 to 390 ms.
- **Not shown by CI:** VS Code and the desktop app, which are not there. A window "as administrator". The company
  antivirus. A process id that was used again.

## Decisions

### 1. From a session to a window

The hub hands the helper the PID of the session and its start time, which `packages/agents` has for each session. The
helper:

1. **Checks that the PID is still that process,** by its start time. Otherwise: `ended`.
2. **Looks at the process itself, then at its parent, and so on, eight steps at most,** for the first one with a main
   window. A parent counts only when it was started before its child: a PID that was used again is younger.
3. **Stops without a window** at Explorer, at a process that it cannot read, and at the top: `not-found`.
4. **Names the program with a word from a list:** `windows-terminal`, `vscode`, `desktop`, `console`, `other`. No
   name that is not in its list, no title and no path leaves the helper.

| Case | Result |
|---|---|
| Two windows of Windows Terminal or of VS Code | The one that was used last comes. The page says so |
| The tab | Not chosen. "Look for `<project>`" |
| A terminal that Windows opened for a program (the default terminal; probably also PowerShell from the Start menu) | `not-found`, and the page says what helps |
| WSL, SSH, a session without a verified process | `not-found` |

_Later, with a program of ours:_ the console that a process is attached to led to its own window in every try of the
probe. That gives the right one of two, and is part of the follow-up below.

### 2. Bringing it to the front

**The helper asks with the window pattern of UI Automation** (`WindowPattern.SetWindowVisualState`), **for the state
that the window has.** Only a minimised window is asked to be normal.

- **What it is:** an interface of Windows for programs that operate other programs, documented by Microsoft.
- **What it does inside:** the library of Microsoft sends one key, 0xB9, which is reserved and means nothing to any
  program, so that Windows takes the caller for the one with the last input. The hook of the probe saw it each time. The
  taskbar also flashes for a moment.
- **Who sends it: our own hidden PowerShell.** The library runs in it. Shown in CI ([run](https://github.com/m-control-software/m-control/actions/runs/53236770082)):
  with `SendInput` taken out of that one process, no key came and the window stayed behind, 3 of 3. With another function
  taken out, both came, 3 of 3. **So this is the well-known trick, in a library of Microsoft and in a process of ours,**
  and that is what a security product sees.
- **What no line of m-control does:** send a key or any input, attach to the input of another program, minimise a window
  to restore it, change a setting of Windows, or compile code in PowerShell.
- **What an antivirus may say:** a hidden PowerShell that loads UI Automation, sends a key and brings the window of
  another program to the front can look like an attack. The probe could not show it. ADR-0020, 6, holds: where a policy refuses it, nothing gets around
  it, and the page says `failed`.
- **It can be taken out in one line:** without that call the helper still finds the window, and says `behind`.

**Then the helper waits 200 ms and asks which window has the focus:** from the focused element up to a window, and
that window is compared with the one that was asked for. The same: `shown`. Another: `behind`. No answer: `asked`.

_Not taken:_ `wt.exe -w 0 focus-tab` needs no key, but works for one program only, and leaves a minimised window
behind. A scheme for browsers and the window of B-108 need no key either, and are option C of the open question.

### 3. Who does it

**One hidden Windows PowerShell 5.1 for each tap,** started as the helper for start times is
(`packages/agents/src/node/powershell.ts`): by its full path, without a profile, its script readable on the command
line. It reads its input, answers one line and ends. The hub ends it after 10 s. One runs at a time.

- **Measured:** a window in 490 to 550 ms, the first in 1100. A folder in 1360 to 1410 ms, the first in 3480.
- **Its input is digits, and for a folder one line with the path, in UTF-8.** Nothing of a session is on its command line,
  where every program of the user can read it.
- **Its answer is one line of words from lists,** read with one pattern. Anything else is `failed`.
- _Not the helper for start times:_ a fault there costs the status of every tile.
- _Not the window program of B-108 tonight:_ a checkout does not have it, and it does not help a tap in a browser.
  After a tap in it, it can do all of this with no key. That is the follow-up.

### 4. Open the folder

- **In what:** Explorer. _Cut:_ a program that the user names in his config, which is a change of a contract.
- **Which folder:** the `cwd` of the session file. The reader keeps only its last part. **The source reads the
  session file of that process again at the tap,** and hands the folder to the hub for this one request.
- **The hub looks at the text only:** absolute, no control character, no line break. It does not touch the disk: a
  drive that does not answer would hang one of the four threads that Node has for files.
- **The helper checks the rest, right before it starts anything,** because it can be ended:
  1. `/` becomes `\`.
  2. The drive is a fixed disk of this computer. Otherwise: `not-local`.
  3. It is a folder that is there. A file, a shortcut and a path that is gone: `no-folder`.
  4. It starts `explorer.exe`, by its full path, with the folder in quotes as one argument.
  5. It waits up to 3 s for the new window of Explorer, and brings it to the front as in decision 2.
- **This check is a safety rule:** Explorer runs a file. What is left is a folder that is swapped for a file within
  milliseconds, by somebody who can already write there. Accepted.
- **What Windows itself can write down:** m-control writes the folder nowhere, but it is on the command line of
  `explorer.exe`. Where a company records the start of each process, it is in that record. With the module logging of
  PowerShell, the arguments of `Start-Process` are in the event log, and the folder is one of them. m-control cannot
  prevent either, and should not.
- **The answer is `shown`, `behind` or `asked`,** as for a window. `asked`: Explorer was started, and no new window
  was seen.
- **A session that has ended** has no session file: `ended`. **git is not run** (B-211, decision 10).

### 5. The contract, and who may

**Two routes,** so that the audit tells them apart: `POST /api/session-window` and `POST /api/session-folder`. Scope
`control`. Body: `Action` with `session`, an id. A strict object refuses a path, a command or a program.

**The answer, `SessionActed`:** `hubId`, `id`, `outcome`, `program`. Every field is always there.

| `outcome` | What it says |
|---|---|
| `shown` | Windows says that this window has the focus now |
| `behind` | It was asked, and another window has the focus |
| `asked` | It was asked, and nobody could tell what came of it |
| `not-found` | No window belongs to this session, as far as the hub can tell. Only for the window |
| `no-folder` | The hub has no folder for it, or it is no folder that is there. Only for the folder |
| `not-local` | The folder is not on a fixed disk of this computer. Only for the folder |
| `ended` | The session has ended |
| `not-here` | This hub cannot do it on this system |
| `demo` | A demo starts nothing |
| `busy` | Another one of these runs right now |
| `late` | The helper was ended after 10 s without an answer. The window can have come before that |
| `failed` | The helper did not start, or what it said was no answer |

`program`: `windows-terminal`, `vscode`, `desktop`, `console`, `other`, `file-manager`, or null when none was found.

- **Who may:** a signed-in browser on this machine with `control` that gets all of this session on the stream.
  Everybody else with the scope, and an id that nobody has: `NOT_FOUND`. `mctl` has no `control`. The hub asks again
  right before it starts the helper.
- **Every word above is an answer with 200,** and no error.
- **The same key twice:** the first answer, and nothing is started again, as for every action. The answer is kept for
  a day, and has ids and words from lists only.
- **Two taps:** the page disables both buttons until the answer is there. A second key meanwhile gets `busy`.
- **A hub that stops in the middle:** `OUTCOME_UNKNOWN`.
- **The audit:** the device, the name of the action, the key, the names of the fields. **The log:** `session-window`
  or `session-folder`, the outcome, the program, the PID and the milliseconds.
- **The stream carries nothing of it.** `CONTRACT_VERSION` goes up by one.

### 6. The page

- **Where:** in the right column, below "Answer in the terminal", and in the head of the whole window, before the
  switch (B-211, decision 7).
- **The names:** "Show the terminal", "Show VS Code" or "Show the Claude app", by `surface`; "Show its window" when
  that is not known. "Open the folder". In the whole window on the strip: "Terminal", "VS Code", "Claude app" or "Window", and "Folder".
  A screen reader says the whole name.
- **While it waits:** both are disabled, and a line says "Looking for the window." or "Opening the folder."
- **One sentence in a live region,** in the place of "m-control only watches this session" above the buttons, so that it
  moves neither of them away from the finger. In the whole window it is one line below the head, and on the
  strip, whose head has one row for reading, it stands in the place of the names and the status for 15 seconds. `<program>` is "Windows Terminal", "VS Code", "the Claude
  app", "Explorer" or "its window":

  | Outcome | Sentence |
  |---|---|
  | `shown`, Windows Terminal | "Windows Terminal is in front: the window that you used last. m-control cannot choose the tab: look for `<project>`." |
  | `shown`, VS Code | "VS Code is in front: the window that you used last. Look for `<project>`." |
  | `shown`, else | "`<program>` is in front." |
  | `behind` | "Windows kept `<program>` behind. Its button in the taskbar flashes." |
  | `asked` | "m-control asked Windows for `<program>`, and cannot tell whether it came." |
  | `not-found` | "m-control found no window for this session. Open Windows Terminal first, and start Claude in it. In WSL and over SSH it finds none." |
  | `no-folder` | "m-control does not know the folder of this session, or it is not there any more." |
  | `not-local` | "The folder is not on a disk of this computer. m-control opens only those." |
  | `ended` | "This session has ended." |
  | `not-here` | "m-control can do this on Windows only." |
  | `demo` | "A demo starts nothing." |
  | `busy` | "Something else is being opened. Try again in a moment." |
  | `late` | "No answer came in time. It may have come to the front all the same: look at your windows." |
  | `failed` | "It did not work. The log of the hub says more." |

- **A session that has ended, and a hub that does not answer:** the buttons are disabled.
- **The requirement "no button that would show the terminal" of B-211 is replaced.**

### 7. Linux, the demo and the trial

- **Linux:** both actions answer `not-here`, and nothing is started.
- **A demo hub** answers `demo` to both, and reads, starts and asks nothing.
- **The trial of a version (`--check`)** runs both actions with a made-up helper, and starts no program.

### 8. Tests

- **Everywhere:** the shapes and routes; the use case with a made-up helper, for each outcome, the replay, `busy`, who
  may not, and a device that is removed while it waits; the pattern for the answer of the helper; what the hub
  refuses of a folder as text; a marked folder that is in no answer, log, store or audit; the sentences.
- **One smoke in CI on Windows, `scripts/smoke-front.mjs`, about 20 s:** the built hub, a made-up session whose
  process runs in a console, and a folder. After a real click elsewhere, the word of the hub is compared with the
  window that is really in front: **`shown` only when it is, `behind` only when it is not.** A file and a mapped
  letter start nothing.
- **Only the owner can see** what is in the steps below.

## Choices that were taken

Each can be undone later and loses nothing.

1. **The window pattern of UI Automation, for both buttons** (the orchestrator, after the probe). See the open question.
2. **One PowerShell for each tap,** which also starts Explorer.
3. **The tab is not chosen, and of two windows the one that was used last comes.**
4. **The folder opens in Explorer.** A program from the config is a later item, with `change-contract`.
5. **Only a folder on a fixed disk of this computer is opened.**
6. **On Linux both buttons only say that it is for Windows.** Opening a folder there is a few lines later.
7. **Two routes, and every result that is not "may not" is an answer, not an error.**
8. **The folder is read from the session file at the tap,** and kept nowhere.

## Open question for the owner

**With the one call that works, our hidden PowerShell sends a reserved key (0xB9).** A library of Microsoft does it there. It is Microsoft's interface, used for
what it is made for. It is also the mechanism that the rule of Windows is there to prevent, and an antivirus may
look at it.

- **A. Keep it.** Both buttons work from a browser and from the window of B-108. This is what gets built.
- **B. Only flash.** The helper asks in the plain way. The taskbar flashes, and the page says "Windows kept it behind".
- **C. Wait for the ways without a key:** the window program of B-108 after a tap in it, and for a browser an address
  scheme that the installer registers, with one "Open m-control?" of the browser. Until then, B.

Advice: **A, and the follow-up below for the window of B-108.** Going from A to B is one line.

## The follow-up, for the backlog

> **The window program brings a window to the front, without a key.** After a tap in the window of B-108, its own
> process may call `SetForegroundWindow`, or hand its right to the helper (probe: 15 of 15, no key, no flash). It
> needs: a way for the page to tell the window program of a tap (web messages are off there, and it cancels address
> schemes), the call in `apps/kiosk`, and the hub knowing that the tap came from that window. It can also find the
> exact window of a session through its console. It does not help a tap in a browser. deps: B-108, B-142.

## Risks

- **The company antivirus.**
- **A policy that puts PowerShell into Constrained Language Mode:** both buttons end with `failed`, as soon as PowerShell
  has started. Tested in CI, with that mode set for the two scripts. Nothing gets around it.
- **VS Code, the desktop app and a window "as administrator" were not tried.** A program that is not in the list of
  the helper is "its window".
- **`not-found` will be common** for a terminal that was not opened as Windows Terminal first.
- **The walk over the parents and the call that brings a window run as one script in `smoke-front`,** in a plain console and in
  Windows Terminal. They took 0.8 to 0.9 s, and the first one 1.6 s. A folder took 1.6 s, and the first one 4.6 to 6.1 s.
- **CI:** `Windows, checks` has 600 s. The smoke adds about 20 s. The implementer reports the time of that job.

## What the owner checks on his Windows

After `pnpm build`, with the hub of the checkout: **a checkout behaves as an install here,** the probe found no
difference. A real session in each place. For each: open the session, tap, read the sentence, compare with the screen.

1. **In a browser, Windows Terminal with two tabs,** the session in the second, another program in front. The terminal
   comes, and the sentence says that the tab is not chosen.
2. **Two windows of Windows Terminal:** the one that was used last comes. **A maximised and a minimised one** keep and
   get their size.
3. **A session in the terminal of VS Code,** and one of the extension. **A session of the desktop app.**
4. **PowerShell from the Start menu, and `cmd` from Win+R:** expect "found no window".
5. **In the window of B-108,** while typing in another program: 1 again.
6. **"Open the folder"** for each: the right folder, in front. Once with a space, a comma and an `&` in its name.
7. **The log of the hub:** `session-window` and `session-folder` with their milliseconds. No path, no title.
8. **The company laptop: did the antivirus say a word?** The helper loads UI Automation, and sends the key
   0xB9 through it. If it objects, the answer to the open question is B or C.
