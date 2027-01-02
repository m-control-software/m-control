# Design

## The gist

- **Windows lets only a program that the user has just used bring a window to the front.** The hub is never that
  program: the tap was in a browser or in the window of B-108. So by the documentation, a request from the hub is
  expected to **flash the button in the taskbar and leave the window behind.**
- **So the first task is a probe in CI on Windows,** on the real desktop, after a real click: which way brings
  another window to the front, and which only flashes. Nothing about the foreground in this document was run by
  anybody. It is documented, reported or thought, and marked so.
- **What is built tonight works with either result.** The hub finds the window, asks Windows once, in a documented
  call, and then **asks Windows whether the window is in front.** The page says "in front" or "Windows kept it behind.
  Its button in the taskbar may flash." It never claims more.
- **The two ways that Windows documents for this are not built tonight.** Both need the program that got the tap to
  help: a browser can start a program of ours, and the window of B-108 can hand its permission on. Each needs an
  installer or the unfinished window. They are open questions 1 and 2.
- **No trick.** A faked key press and attaching to the input of another thread are the well-known ways around the
  rule. They are named in decision 2 and not used.
- **Who does it: one hidden Windows PowerShell for each tap,** as the hub already starts one for start times. It
  compiles nothing. The window program of B-108 would be the better one, and no install has it yet.
- **A tab of Windows Terminal cannot be chosen,** and neither can one of two windows of a program. The page says so.
- **"Open the folder" starts the file manager of the system** with the folder of the session, read from the session
  file at the tap. The folder is in no answer, log, error, store or audit.
- **Two actions with the scope `control`,** for a browser on this machine. The body is an id and a key.

For ten minutes: this, decisions 1, 2 and 5, the choices and the open questions.

## What is known, and how

**[D]** documented by Microsoft or by the program. **[S]** read in source of this repository. **[R]** reported by
others. **[T]** thought, by the author, and checked by nobody. WebFetch was not allowed in this session, so no page was
read in full: every [D] is from the orchestrator's reading of learn.microsoft.com or from a well-known page, and the
implementer reads the page before relying on a detail.

### Who may bring a window to the front

| Fact | Mark |
|---|---|
| A process may set the foreground window only if no menu is open, the foreground process has not locked it (`LockSetForegroundWindow`), and one of these holds: it is the foreground process; it was started by the foreground process; it received the last input event; there is no foreground process; one of the two is being debugged | [D] `SetForegroundWindow`, Remarks |
| When it may not, the window stays behind and **its button in the taskbar flashes** | [D] the same page |
| A process that may do it can hand the right to another with `AllowSetForegroundWindow(pid or ASFW_ANY)`. It lasts until the next input of the user | [D] `AllowSetForegroundWindow` |
| Even with a condition met, Windows may refuse | [D] |
| "The permission is given, never stolen" | [R] Raymond Chen, The Old New Thing, 2009-02-20 |
| The ways around it: a faked key press (`SendInput` or `keybd_event` of Alt), which makes the caller the one with the last input; `AttachThreadInput` to the thread in front; minimise and restore; setting the lock timeout to 0 | [R] well known, and named as ways around the rule |
| VS Code ships a module only to hand the right from a second instance to the first (`windows-foreground-love`) | [R] npm |
| The hub is started at logon or by `mctl`, has no window and gets no input | [S] ADR-0020, `apps/hub/AGENTS.md` |
| The window of B-108 has `WS_EX_NOACTIVATE`: a tap never makes it the foreground window | [S] `apps/kiosk/AGENTS.md`, ADR-0020 |
| That window shows the page in WebView2, and web messages from the page are switched off | [S] `apps/kiosk/src/Window.cs:272` |
| A tap in WebView2 is delivered to a process of WebView2, not to the program that hosts it. Whether the host then "received the last input event" | [T] not known |
| The installer does not install the window program yet. B-108 is `doing` | [S] `scripts/install.mjs`, `BACKLOG.md` |

**The two cases:**

- **(a) The tap is in a browser.** The browser is the foreground process and got the input. The hub is neither, and
  nothing that the hub starts is "started by the foreground process". **Expected: the taskbar flashes.** [D] The
  documented way: the browser starts a program of ours, through a registered address scheme such as `m-control:`.
  That program was started by the foreground process, so it may do it, or hand the right on. [D for the condition, T
  for the rest: the browser asks "Open m-control?" first, and a scheme is an entry in the registry of the user.]
- **(b) The tap is in the window of B-108.** The foreground process is whatever the owner types in. The hub has no
  right here either. **Expected: the taskbar flashes.** The documented way: the window program got the input, so it
  can call `AllowSetForegroundWindow` when the page tells it of a tap. Whether it really "received the last input"
  depends on the [T] above.

### From a session to its window

| Fact | Mark |
|---|---|
| The hub knows the PID of Claude Code for each session, and its start time as a FILETIME, from the session file, and compares it with what Windows says | [S] `packages/agents/src/processes.ts`, `sessions.ts:80` |
| In Windows Terminal that was opened by the user: `claude` → shell → `WindowsTerminal.exe`. `OpenConsole.exe` is a child of the terminal beside the shell, not a parent | [R] |
| Windows Terminal runs all of its windows and tabs in one process | [R] since 1.18 |
| When Windows Terminal is the "default terminal" and another program starts a console program (Run, Explorer, a shortcut), the shell is **not** a child of the terminal. The walk ends at Explorer | [R] |
| A plain console: the window belongs to `conhost.exe`, a **child**. But Windows reports the console window as the window of the console program, so .NET finds it as the main window of the shell | [R] |
| VS Code, integrated terminal: `claude` → shell → `Code.exe` (a helper without a window) → `Code.exe` (all windows). The extension: the same, through the extension host | [R] |
| The desktop app, a JetBrains terminal: the program with the window is a parent | [T] |
| Git Bash: `claude` → `bash.exe` → `mintty.exe`, which has the window | [R] |
| WSL, SSH: Claude Code does not run on this Windows. Its PID means nothing here, and the hub has no verified process for it | [T] |
| `Process.MainWindowHandle` of .NET gives **one** window of a process: the first visible one without an owner, in the order of Windows, which is front to back | [D] that it is one; [R] which |
| Windows keeps the PID of a parent that has ended, and gives that number to a new process later | [R] Raymond Chen, 2011-01-07 |
| `wt -w <window> focus-tab -t <index>` takes an index. Nothing documented says which tab a process is in | [D] for the command; [T] that nothing does |
| UI Automation lists the tabs of Windows Terminal by their titles | [R] |

### The helper

| Fact | Mark |
|---|---|
| Node has no way to call `user32`. A package for that is a new dependency with a compiled part | [T] |
| The hub starts one Windows PowerShell 5.1 by its full path, hidden, with its script readable on the command line. "A start takes seconds" | [S] `packages/agents/src/node/powershell.ts`, `start-times.ts:4` |
| PowerShell can call `user32` only by compiling C# (`Add-Type`). ADR-0020 ruled that out: "a hidden PowerShell that compiles code and calls Windows is what antivirus programs look for" | [S] ADR-0020, 1C |
| Without compiling, PowerShell has: `Get-Process` (main window), `Get-CimInstance Win32_Process` (parent, creation time), `Microsoft.VisualBasic.Interaction.AppActivate(pid)`, `WScript.Shell.AppActivate`, and UI Automation (`SetFocus`, and the process of the focused element) | [D] each exists |
| `Interaction.AppActivate` attaches to the input of the target thread inside | [T] from memory of its source. **If so, it is the trick, done by Microsoft.** The implementer reads `Interaction.vb` on source.dot.net before he uses it |
| A policy that puts PowerShell into Constrained Language Mode refuses the method calls of both helpers | [T] |
| The window program of B-108 is compiled on the machine, ran on the company laptop, and no antivirus said a word | [S] ADR-0020 |

## What the probe said

Nothing yet. Task 1.3 writes the table of CI here, and which call the helper uses.

## Decisions

### 1. From a session to a window

The hub hands the helper two numbers: the PID of the session and its start time. The helper:

1. **Checks that the PID is still that process,** by its start time, as the reader does. Otherwise: `ended`.
2. **Looks at the process itself, then at its parent, and so on, eight steps at most,** for the first one with a main
   window. A parent counts only when it was started **before** its child: a PID that was used again is younger.
3. **Stops without a window** at Explorer, at a process that it cannot read, and at the top. Then: `not-found`.
4. **Names the program with a word from a list:** `windows-terminal`, `vscode`, `desktop`, `console`, `other`. The
   list of process names is in the helper. No name that is not in it, no title and no path leaves the helper.

**Where it breaks, and what the page says:**

| Case | Result |
|---|---|
| Two windows of Windows Terminal or of VS Code | The one that was used last comes. The page says that it cannot choose |
| The tab | Not chosen. "Look for `<project>`" |
| A terminal that another program opened (the default terminal) | `not-found` |
| WSL, SSH | `not-found`: the hub has no verified process |
| The parent has ended | The walk stops there: `not-found` |
| A session without a start time (`unchecked`) | `not-found`: a PID alone names no process |

**The tab is not chosen tonight.** `focus-tab` wants an index, and only titles could give one: a title is a text of
the user, and two tabs can have the same one. _Later, with the window program as the helper:_ the console that a
process is attached to leads to its own window [R], and UI Automation can select a tab.

### 2. Bringing it to the front: the probe decides, and the page says the truth

**Task 1 is `scripts/smoke-front.mjs`, on the desktop of CI.** A window F gets a real click (`Hands`). A window T of
another process is behind it. Then one way is tried, and `GetForegroundWindow` says who is in front. Each row is run
three times, and the table is printed in the log of CI:

| Row | Way | Expected |
|---|---|---|
| P1 | A hidden PowerShell that Node started asks with `WScript.Shell.AppActivate` | T stays behind [D] |
| P2 | The same with `Interaction.AppActivate` | T comes, if it attaches inside [T] |
| P3 | The same with UI Automation `SetFocus` | not known |
| P4 | F starts a program, and that one calls `SetForegroundWindow(T)`. This is what a browser does with a scheme | T comes [D] |
| P5 | F calls `AllowSetForegroundWindow(ASFW_ANY)`, then P1 | T comes [D] |
| P6 | As P5, but F has `WS_EX_NOACTIVATE` and was tapped while a third window has the keyboard. This is the window of B-108 without WebView2 | not known |
| P7 | A console program in a plain console: does `Get-Process` find its window | yes [R] |
| P8 | How long the helper takes from its start to its answer, in ms | 500 to 3000 [T] |

**What is built, by what the probe says:**

- **The helper asks once, with the first of P1, P3, P2 that brought T to the front in all three runs.** If none did,
  it asks with P1, so that the taskbar flashes.
- **If only P2 works, it is used, and named:** the design, the `CHANGELOG.md` and the pull request say that the call
  is Microsoft's own, that it attaches to the input of another thread inside, and that the owner can say no (open
  question 3).
- **After asking, the helper waits 200 ms and asks UI Automation which process has the focus.** The window's process:
  `shown`. Another one: `behind`. No answer: `asked`.
- **P4, P5 and P6 build nothing tonight.** They say whether open questions 1 and 2 are worth an item.

**Not used, whatever the probe says:** a faked key press, `AttachThreadInput` of our own, minimise and restore, a
change of the lock timeout, and compiling C# in PowerShell. An antivirus has reason to flag each: a hidden process
that sends keys or attaches to the input of another program is what a keylogger does [T].

### 3. Who does it

| | The PowerShell of Windows, one for each tap | The window program of B-108 | A program of its own |
|---|---|---|---|
| Is it there | On every Windows | Only after `kiosk-try.ps1`. No install has it | Needs what B-108 built, once more |
| Can do | Main window, parents, one documented request, who has the focus | Everything of `user32`: every window of a process, a plain `SetForegroundWindow`, a flash, the console of a process | The same |
| Cost at a tap | 500 to 3000 ms [T], P8 measures it | About 100 ms [T] | About 100 ms [T] |
| A company laptop | The same kind of process as the start-time helper, which runs there. Nothing compiled, nothing encoded, the script readable on the command line | Ran there without a word [S] | Unknown |
| New dependency | None | None | None |

**Taken: the PowerShell, one process for each tap on "Show the terminal".** It reads two numbers from its input,
answers one line and ends. The hub ends it after 10 s. One runs at a time.

- _Not the start-time helper:_ its script and its answers are one strict protocol, and a fault there costs the status
  of every tile.
- _Not kept alive:_ that is the second half of `start-times.ts` once more. If P8 says more than 1.5 s, the follow-up
  is the window program, not a second long-lived PowerShell.
- **The answer is one line of three words from lists and is read with one pattern.** Anything else is `failed`.

### 4. Open the folder

- **In what:** the file manager of the system. `explorer.exe` by its full path in the folder of Windows, and
  `xdg-open` on Linux. It is the one program that imposes no editor. _Cut for tonight:_ a program that the user names
  in his config. That is a key of the config, so a change of a contract, and the first command that the hub takes from
  a file. See "Choices".
- **Which folder:** the `cwd` in the session file. The reader does not keep it today: it keeps its last part, as the
  project [S] `claude-file.ts:118`. **The source reads the session file of that process again at the tap,** picks
  `cwd`, and hands it to the hub for this one request. No state holds it.
- **It is started only when all of this holds,** checked as text first, and then with one look at the disk:
  - it is an absolute path of this system;
  - on Windows it begins with a drive letter. A path that begins with `\\` is on a network, in WSL or a device: a look
    at it can hang, and Node has four threads for files. Then: `not-local`;
  - it has no control character;
  - it is a folder that is there. Otherwise: `no-folder`. Explorer opens "Documents" for a path that is not there [R],
    which would be a lie.
- **How:** `spawn` with a list of arguments, no shell, detached, nothing of its output read. On Windows the path is
  handed over in quotes, as it is (`windowsVerbatimArguments`): Explorer splits its arguments at commas [R], and a
  path on Windows cannot have a quote in it. No name can be read as a command, because no shell reads it.
- **The answer is `opened`: the program was started.** Explorer always ends with code 1 [R], so nobody can tell more.
  Whether its window is in front is the same question as in decision 2, and the page says "asked", not "opened for you".
- **A session that has ended** has no session file any more: `ended`.
- **git is not run,** for the reasons of B-211, decision 10.

### 5. The contract, and who may

**Two routes,** so that the audit tells them apart: `POST /api/session-window` and `POST /api/session-folder`. Scope
`control`. Body: `Action` with `session`, an id. Nothing else: a strict object refuses a path, a command or a program.

**The answer, `SessionActed`:** `hubId`, `id`, `outcome`, and `program`. Every field is always there.

| `outcome` | Route | What it says |
|---|---|---|
| `shown` | window | Windows says that the program has the focus now |
| `behind` | window | It was asked, and another program still has the focus |
| `asked` | window | It was asked, and nobody could tell what came of it |
| `not-found` | window | No window belongs to this session, as far as the hub can tell |
| `opened` | folder | The file manager was started with the folder |
| `no-folder` | folder | The hub has no folder for it, or the folder is not there |
| `not-local` | folder | The folder is not on a disk of this machine |
| `ended` | both | The session has ended |
| `not-here` | both | This hub cannot do it on this system |
| `demo` | both | A demo starts nothing |
| `busy` | both | Another one of these runs right now |
| `failed` | both | The helper or the program did not start, or did not answer in time |

`program`: `windows-terminal`, `vscode`, `desktop`, `console`, `other`, `file-manager`, or null when none was found.

- **Who may:** a browser that is signed in, on this machine, with `control`, that gets all of this session on the
  stream: the rule of a conversation, with the other scope. Everybody else with the scope gets `NOT_FOUND`, as does an
  id that no session has. `mctl` has no `control` [S] `devices.ts:100`, so the gate refuses it. The hub asks again
  right before it starts anything: the helper for the folder can wait for a read.
- **These are no errors:** every word above is an answer with 200. It is what happened for that key. A `Refused` is
  only for who may not.
- **The same key twice:** the first answer, and nothing is started again. That is what every action does [S]
  `actions.ts`. The answer is kept for a day, and has ids and words from lists only.
- **Two taps quickly:** the page disables both buttons until the answer is there. A second request with another key
  while one runs gets `busy`. One helper and one start at a time, for the whole hub.
- **A hub that stops in the middle:** `OUTCOME_UNKNOWN`, as for every action. The page says "Nobody knows whether it
  was done", and the next tap is a new key.
- **The audit** has one record for each action that ran: the device, the name of the action, the key, and the names
  of the fields of the body. No id of a session, no folder, no program.
- **The log of the hub** gets one line for each: `session-window` or `session-folder`, the outcome, the program, the
  PID and the milliseconds. All words from lists and numbers.
- **The stream carries nothing of it.** `CONTRACT_VERSION` goes from 10 to 11.

### 6. The page

- **Where:** in the right column, below "Answer in the terminal". In the whole window: in the head, before the
  switch, as B-211 decided (decision 7). On the strip they are a second row there.
- **The names:** "Show the terminal", "Show VS Code" or "Show the Claude app", by `surface`, and "Show its window"
  when that is not known. "Open the folder".
- **While it waits:** both are disabled, and a line says "Looking for the window." or "Opening the folder."
- **One sentence below the buttons, in a live region,** until the view closes or the next tap. `<program>` is "Windows
  Terminal", "VS Code", "the Claude app", or "its window":

  | Outcome | Sentence |
  |---|---|
  | `shown`, Windows Terminal | "Windows Terminal is in front. m-control cannot choose the tab or the window: look for `<project>`." |
  | `shown`, VS Code | "VS Code is in front. If it has several windows, look for `<project>`." |
  | `shown`, else | "`<program>` is in front." |
  | `behind` | "Windows kept `<program>` behind: only a program that you have just used may bring a window to the front. Its button in the taskbar may flash." |
  | `asked` | "m-control asked Windows for `<program>`, and cannot tell whether it came." |
  | `not-found` | "m-control found no window for this session. That happens in WSL, over SSH, and when another program has opened the terminal." |
  | `opened` | "Asked the file manager to open the folder." On Windows: "Asked Explorer…" |
  | `no-folder` | "m-control does not know the folder of this session, or it is not there any more." |
  | `not-local` | "The folder is on a network. m-control opens only folders on this computer." |
  | `ended` | "This session has ended." |
  | `not-here` | "m-control cannot bring a window to the front on this system." |
  | `demo` | "A demo starts nothing." |
  | `busy` | "Something else is being opened. Try again in a moment." |
  | `failed` | "It did not work. The log of the hub says more." |

- **A session that has ended, and a hub that does not answer:** the buttons are disabled.
- **A screen elsewhere** (a phone, later) does not get the buttons: they start something on the computer of the hub.
  The page knows its place from its sign-in [T: the implementer checks; if it does not, the buttons stay and the
  answer is `NOT_FOUND`, shown as "This screen may not do that."].
- **The requirement "no button that would show the terminal" of B-211 is replaced.**

### 7. Linux, the demo and the trial

- **Linux:** "Show the terminal" answers `not-here`. Nothing is started. On Wayland no program may do it at all [R].
  "Open the folder" starts `xdg-open`. Without it: `failed`.
- **A demo hub** answers `demo` to both, and reads, starts and asks nothing, as the rule for a demo says.
- **The trial of a version (`--check`)** runs both actions with a made-up helper and a made-up start, in memory, and
  starts no program.

### 8. Tests

- **Everywhere:** the shapes and routes; the use case with a made-up helper, for each outcome, the replay, `busy`, a
  device that may not, and a device that is removed while it waits; the rules for a folder as a pure function, with
  paths of Windows and of Linux; the pattern for the answer of the helper; a marked folder that is found in no answer,
  log, store or audit (`test/hub-conversation.int.test.ts` is the model); the sentences of the page.
- **In CI on Windows, `scripts/smoke-front.mjs`:** the probe, and then the built hub with a made-up session whose
  process runs in a console that the script has opened. It sends the action after a real click elsewhere and compares
  the word of the hub with `GetForegroundWindow`: **`shown` only when it is in front, `behind` only when it is not.**
  Then the folder: a window of Explorer with the name of a throwaway folder appears, and is closed.
- **Only the owner can see:** Windows Terminal with tabs, VS Code, the desktop app, the company laptop and its
  antivirus, the window of B-108. The steps are below.

## Choices that were taken

Each can be undone later and loses nothing.

1. **The helper is a PowerShell for each tap,** not the window program. Slower, and there on every Windows.
2. **The request is tried once, and the truth is told.** No way around the rule of Windows.
3. **The tab and the window among several are not chosen.** The page says so.
4. **The folder opens in the file manager of the system.** A program from the config comes later, as an item of its
   own with `change-contract`: it is an optional key, so nothing breaks then.
5. **A folder on a network is not opened.**
6. **Two routes, not one with a word.** The audit tells them apart.
7. **Every result that is not "may not" is an answer, not an error.**
8. **The folder is read from the session file at the tap,** and kept nowhere.
9. **The buttons are named after where the session runs.**

## Open questions for the owner

None stops the build of tonight.

1. **A tap in a browser: shall the browser start a program of ours?** That is the documented way (P4). It needs an
   address scheme in the registry of the user, written by the installer, a small program without a console, and one
   "Open m-control?" of the browser. **Advice: yes, as an item of its own, if P4 says yes and the button only flashes
   for you.** Not tonight: it changes the installer.
2. **A tap in the window of B-108: shall that window hand on its permission?** The page would tell the window program
   of a tap, and it would call `AllowSetForegroundWindow`. Web messages are off there on purpose. **Advice: decide it
   with B-108, after P6.** It is some twenty lines there, and the only way that can work on the Xeneon.
3. **If only `Interaction.AppActivate` brings the window (P2), and it attaches to input inside: keep it?** **Advice:
   yes.** It is a documented call of Microsoft that is made for this, we send no key and attach nothing ourselves,
   and the page still says the truth when it fails. Say no, and the helper asks with P1 and the button flashes.

## Risks

- **The button may only ever flash.** That is what the documentation says for both cases. The sentence is then the
  product, and questions 1 and 2 are the way on.
- **A helper in Constrained Language Mode answers nothing:** `failed`, after a wait.
- **The wrong window of two comes,** and the page has said that it cannot choose.
- **A tap costs seconds** where PowerShell starts slowly. The line "Looking for the window." covers it. P8 measures.
- **The list of process names is short,** and a program that is not in it is "its window".
- **CI.** `Windows, checks` has 600 s. The probe and the smoke add about 40 s, as a guess. The implementer reports
  the time of that job. Above 520 s he tells the orchestrator before he adds more.
- **Nothing here ran on Windows.** The probe is the first thing that does.

## What the owner checks on his Windows

After `pnpm build`, with the hub of the checkout and a real session in each place. For each: open the session, tap
"Show the terminal", read the sentence, and compare it with the screen.

1. **In a browser, Windows Terminal with two tabs,** the session in the second, another program in front. Does the
   terminal come, or flash? Does the sentence say the same?
2. **The same with two windows of Windows Terminal.**
3. **A session in the terminal of VS Code,** and one of the extension, with two windows of VS Code.
4. **A session of the desktop app.**
5. **A terminal that was started from the Run box** (Win+R, `cmd`): the sentence should be "found no window".
6. **In the window of B-108** (`scripts/kiosk-try.ps1`), while typing in another program: 1 again. Do the letters still
   arrive where they should when it only flashes?
7. **"Open the folder"** for each: does Explorer open the right folder, and is it in front? Once with a folder that
   has a space, a comma and an `&` in its name.
8. **The log of the hub:** the lines `session-window` and their milliseconds. No path, no title.
9. **The company laptop:** did the antivirus say a word?
