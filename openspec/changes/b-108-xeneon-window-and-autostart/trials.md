# Trials on the owner's Windows computer

Five small trials for [design.md](design.md). Each takes a few minutes. They answer what no document can: what a tap does on
this screen, and what this Windows lets a program do. **Everything in `trials/` is a trial and is deleted after the decision**
(task 1.3).

**Nobody has run any of this.** It was written on Linux, where there is no PowerShell and no C# compiler. The C# was checked by
eye against the documentation files inside the WebView2 SDK, and that is all. An error of a script or of the compiler is a
result: paste it, and the trial gets fixed.

## What the trials do to the computer

- They need no administrator rights. Run them in a shell that is **not** elevated, or trial 4 proves nothing.
- They install no program. **Trials 2 and 3 download one file, and ask first:** the WebView2 SDK of Microsoft, version
  1.0.4191.47, 9 MB, from nuget.org. A window of our own cannot talk to the browser engine of Windows without its three DLLs. The
  script checks the hash of the download and that Microsoft has signed the DLLs.
- They change nothing in the installed m-control, and use only the **demo hub of the checkout**, so real sessions play no part.
- Everything they write is in one folder, `%LOCALAPPDATA%\m-control-trial-b108`. Trial 4 registers a task and removes it
  before it ends. They write no key in the registry and no shortcut.
- Trial 3 leaves an unsigned program, `TrialWindow.exe`, in that folder until you remove it.

## Before the first trial

In a checkout of this branch, in **Windows PowerShell** (`powershell.exe`, not `pwsh`: trial 2 needs the .NET Framework that only
that one has):

```powershell
git fetch origin
git switch b-108-xeneon-kiosk-window-and-autostart-on-windo
$env:PATH   # Node 24 has to be on it, as for every build
pnpm install --frozen-lockfile
pnpm build
node apps\mctl\dist\bundle\index.js hub start --demo
```

The last line says that the sessions are made up, and gives the address `http://127.0.0.1:29643`. Trial 4 stops this demo hub, so
start it again after it.

If `powershell -File …` answers that running scripts is disabled, add `-ExecutionPolicy RemoteSigned` after `powershell`. That
holds for this one process and changes no setting.

`$t` below is only shorter to type:

```powershell
$t = 'openspec\changes\b-108-xeneon-window-and-autostart\trials'
```

## The trials

### 0. What this computer has (1 minute, changes nothing)

```powershell
powershell -File $t\Trial-Facts.ps1
```

**You should see** about twelve lines: versions, `Language mode FullLanguage`, and one line for each monitor, such as
`\\.\DISPLAY2  2560x720 at 0,1440  scale 100%  model [CRXED00]`. It shows no user name and no serial number. **Paste all of it.**
If the Xeneon has another model id than `CRXED00`, or a scale other than 100 %, that changes the design.

Look also at Windows Security → App & browser control → Smart App Control, and note whether it is On, Evaluation or Off.

This is the one trial that is worth running on the other laptop too, some day: it only reads. Whether to run anything there is
yours to decide.

### 1. The Edge of Windows, changed from outside (5 minutes)

```powershell
powershell -File $t\Trial-EdgeApp.ps1
```

**You should see** Edge without tabs on the Xeneon, with the demo. The script then asks the same thing three times: type in
Notepad, tap a tile, type on. A is Edge as it is (the letters should be lost, as in O-6). B is with the style "do not activate"
set from outside. C gives the keyboard back each time, and ends with two numbers.

### 2. A window of our own, run by PowerShell (5 minutes)

```powershell
powershell -File $t\Trial-Window.ps1 -Mode AddType
```

**You should see** the question about the download, then a window without a border that covers the Xeneon and shows the demo,
signed in. The script lists six things to try, and prints the log of the window at the end. The line to look for:
`This window had the keyboard 0 time(s).`

Only if a tap still took the keyboard, run it once more with `-Pointer` at the end.

### 3. The same window as a program of its own (3 minutes)

```powershell
powershell -File $t\Trial-Window.ps1 -Mode Exe
```

**You should see** `Compiled …\TrialWindow.exe (… bytes, not signed)`, then the same window. Try the same six things. What counts
here is also what Windows says to an unsigned program that was made on this computer: a question of SmartScreen, a notice of the
antivirus, or nothing.

### 4. A task that starts the hub (3 runs, 2 to 4 minutes each)

```powershell
powershell -File $t\Trial-Autostart.ps1 -Way Start -Console Direct
powershell -File $t\Trial-Autostart.ps1 -Way Start -Console Headless
powershell -File $t\Trial-Autostart.ps1 -Way Foreground -Console Headless
node apps\mctl\dist\bundle\index.js hub start --demo
```

**You should see**, each time: `REGISTERED the task …`, then after Enter `The demo hub answered after … s`. Watch for a black
console window: with `Direct` one is expected for a moment, with `Headless` none. The third run kills the hub and says
`STARTED AGAIN after … s` or `NOT STARTED AGAIN`. The task is removed at the end of each run.

One thing by hand, for the Run key and the Startup folder, which start a program just as Win+R does. Stop the demo hub
(`node apps\mctl\dist\bundle\index.js hub stop --demo`), press Win+R, and paste this with the path of your checkout:

```
node "C:\path\to\m-control\apps\mctl\dist\bundle\index.js" hub start --demo
```

Does a console window appear, and for how long?

## What you saw

Copy this table into your answer and fill in the last column. "?" is an answer too.

| # | Question | What you saw |
|---|----------|--------------|
| 0a | The lines of `Trial-Facts.ps1` (paste them below the table) | |
| 0b | Smart App Control: On, Evaluation or Off | |
| 1A | Edge as it is: do the letters reach Notepad after a tap? | |
| 1B | With the style set (`"Do not activate" is set: True`?): do the letters reach Notepad? Does a tap still press, a finger still scroll? | |
| 1C | Giving back: the two numbers. Letters lost? Flicker? | |
| 2a | Window by PowerShell: did it compile and show the demo, signed in? | |
| 2b | Do the letters reach Notepad after a tap? `had the keyboard … time(s)` | |
| 2c | Does a tap press, a finger scroll? | |
| 2d | Taskbar covered, nothing cut? The line `the page sees …` | |
| 2e | After Win+L and sign-in: still there and right? | |
| 2f | Cable out and in (if tried): on no other monitor, back within 10 s? | |
| 2g | Only if 2b failed: the same with `-Pointer` | |
| 3a | Program: did csc.exe compile it? Did Windows or the antivirus say anything? | |
| 3b | The same as 2b to 2e, if anything differs | |
| 3c | `WebView2 ran in … processes with … MB` | |
| 4a | `Start` + `Direct`: registered without rights? Console window? The task's state and result | |
| 4b | `Start` + `Headless`: console window? | |
| 4c | `Foreground` + `Headless`: console window? Started again after the kill, after how long? | |
| 4d | Win+R: console window, how long? | |

## Removing everything

```powershell
powershell -File $t\Remove-Trials.ps1
git switch main
```

**You should see** two lines that end in `False`: the task and the folder are gone. The script also stops the demo hub. The branch
itself can go with `git branch -D b-108-xeneon-kiosk-window-and-autostart-on-windo` once the decision is made.

## What is not tried, and why

- **.NET 10, Tauri and Electron** each need a toolchain installed first. Nothing that they would show about a tap differs from
  trial 3: Tauri and a .NET 10 window use the same WebView2 and the same window style.
- **The iCUE widget** cannot show the page at all while the hub forbids every frame, see design.md.
- **The keyboard for a chat box** is B-3xx. Trial 2 and 3 show the base that it needs.
- **A real logon.** Trial 4 runs the task by hand. That the trigger fires at logon is documented, and the first real install
  shows it.
