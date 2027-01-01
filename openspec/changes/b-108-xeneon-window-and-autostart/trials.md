# Trials on the owner's Windows computer

For the two questions in [design.md](design.md). **Trials 0 and 1 are enough to answer them**: about 20 minutes with the
preparation. The others are there for when trial 1 fails, or when you are curious.

| Trial | What it answers | When | Time |
|-------|------|------|------|
| **0** | What this computer has | Always | 1 minute |
| **1** | Does a window of our own leave the keyboard alone, and does Windows let it run? | Always | 10 minutes |
| 2 | The same window without a program on the disk | Only if Windows blocked trial 1 | 5 minutes |
| 3 | Can Edge do it, with a helper? | Only if you would rather have no window of ours | 5 minutes |
| 4 | Can the Task Scheduler start the hub and start it again? | Only if trial 1 fails, so there is no window to do it | 3 runs of 3 minutes |

**What was checked, and what was not.** CI compiles the scripts and the window in Windows PowerShell 5.1, runs trial 0, and opens
and closes the window with a stand-in for WebView2 (`test/trials-b108.int.test.ts`). Nobody has run trials 1 to 4 with a Xeneon,
a finger, the real WebView2 or the Task Scheduler. An error is a result: paste it, and the trial gets fixed.

Everything here is deleted after the decision (task 1.3).

## What the trials do to the computer

- No administrator rights, no installation. Use a shell that is **not** opened as administrator.
- **Trial 1 downloads one file, and asks first:** the WebView2 SDK of Microsoft, 9 MB, from nuget.org. The script checks its hash,
  and that Microsoft has signed the three DLLs that it uses.
- They do not touch the installed m-control or its hub. They use the **demo hub of the checkout**, with made-up sessions.
- They write into one folder, `%LOCALAPPDATA%\m-control-trial-b108`, and the scripts write nothing into the registry. The demo hub
  keeps its made-up state in `.m-control\state-dev\demo` of your home folder. Trial 4 registers a task and removes it at its end.
- **What an antivirus may say.** Trial 1 makes a program that nobody has signed and starts it. Trial 2 lets PowerShell compile
  code. Trial 4 with `Headless` uses a switch that malware uses too. On a private Windows 11 most likely nothing happens, but each
  of them can set off an alarm of Defender or of Smart App Control. **If so, allow nothing and switch nothing off.** Note the
  words of the message: that is the answer of the trial.

## 1. Prepare (5 minutes, most of it waiting)

In your checkout, in the shell that you always use for it. Each trial starts the right PowerShell by itself.

```powershell
git fetch origin
git switch b-108-xeneon-kiosk-window-and-autostart-on-windo
pnpm install --frozen-lockfile
pnpm build
```

Stay in this folder for all that follows.

## 2. Trial 0: what this computer has

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Facts.ps1
```

**You should see** about fifteen lines, and one for each monitor, such as
`\\.\DISPLAY2  2560x720 at 0,1440  scale 100%  model [CRXED00]`. It only reads, and shows no user name and no serial number.
**Paste all of it.**

Three lines decide how to go on:

- `Smart App Control ON`: trial 1 will probably be blocked. Run it all the same, the block is the answer. Then run trial 2.
- `Language mode` is not `FullLanguage`: stop here, no other trial can run.
- The Xeneon has another model than `CRXED00`: add `-Display '\\.\DISPLAY2'`, with its name from the list, to trials 1 to 3.

## 3. Trial 1: a window of our own

It makes a program on your computer and starts it, so see "What an antivirus may say" above.

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Window.ps1 -Mode Exe
```

It asks about the download (`y`), and then has two parts:

1. The program starts the demo hub. **Watch for a black console window.** None should appear, also not for a moment. The script
   then says `THE PROGRAM STARTED THE HUB.`
2. The window covers the Xeneon and shows the demo. The script lists six things to try. **The first one is the question of the
   whole item:** type in Notepad, tap a tile on the Xeneon, type on. Do the letters arrive in Notepad?

At the end it prints a log. **Paste the log.** The line that counts is the last one: `This window had the keyboard 0 time(s).`

Only if the letters arrive, but the page does not react to your finger: run it again with ` -MouseOnly` at the end.

## 4. What you saw

Copy this into your answer. "?" is an answer too, and so is a line of your own words.

| | Question | What you saw |
|---|----------|--------------|
| 0 | All lines of trial 0 | |
| 1a | Did Windows or an antivirus say or block anything? The exact words | |
| 1b | Part 1: a console window, also for a moment? | |
| 1c | **Do the letters arrive in Notepad after a tap?** | |
| 1d | Does a tap press what it hits, and does a finger scroll? | |
| 1e | Taskbar covered, nothing cut at an edge? | |
| 1f | After Win+L and signing in again: still there and right? | |
| 1g | Cable out and in, if you tried it: on no other monitor, back within 10 seconds? | |
| 1h | The log at the end | |

**How to read it.** 1c yes, and nothing under 1a: answer `1A`. Something blocked it: run trial 2. 1c no: no window of ours helps,
so run trials 3 and 4 before you answer.

## 5. Remove everything

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Remove-Trials.ps1
git switch main
```

**You should see** two lines that end in `False`. It also stops the demo hub. After `git switch main`, run
`pnpm install --frozen-lockfile` and `pnpm build` again before you use the checkout.

## Only when needed

Trials 2 and 3 need a demo hub. Trial 1 leaves one running. After trial 4 or `Remove-Trials.ps1`, start it again:

```powershell
node apps\mctl\dist\bundle\index.js hub start --demo=twenty
```

### Trial 2: the same window, run by PowerShell

PowerShell compiles code and calls Windows here, which an antivirus may report.

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Window.ps1 -Mode AddType
```

**You should see** the same window, and the same six things to try. Note the same as for 1a and 1c to 1h.

### Trial 3: Edge, changed from outside

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-EdgeApp.ps1
```

**You should see** Edge without tabs on the Xeneon, with the demo. Its window has a title bar, and an address may show: that does
not matter here. The script asks the same thing three times: type in Notepad, tap a tile, type on.

| | Question | What you saw |
|---|----------|--------------|
| 3 A | Edge as it is: do the letters arrive? (No is expected, as in O-6) | |
| 3 B | With "do not activate" set from outside: do they arrive? Does a tap press, and a finger scroll? | |
| 3 C | The keyboard is given back each time: the two numbers, letters lost, anything that flickers | |

If the second number of step C is 0, Windows does not let a helper give the keyboard back. That is an answer.

### Trial 4: a task that starts the hub

The task exists only while the script runs. `Headless` is the switch that an antivirus may report. Leave the second and third
command out if you do not want that.

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Autostart.ps1 -Way Start -Console Direct
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Autostart.ps1 -Way Start -Console Headless
powershell -NoProfile -ExecutionPolicy RemoteSigned -File openspec\changes\b-108-xeneon-window-and-autostart\trials\Trial-Autostart.ps1 -Way Foreground -Console Headless
```

**You should see**, each time: `REGISTERED the task …`, and after Enter `The demo hub answered after … s`. With `Direct`, a console
window is expected. The third run kills the demo hub, waits up to two minutes, and says `STARTED AGAIN` or `NOT STARTED AGAIN`. If
not, run it once with `-Way Foreground -Console Direct`: `conhost` may have hidden the crash from the scheduler.

| | Question | What you saw |
|---|----------|--------------|
| 4 a | `Start` and `Direct`: registered? A console window, for how long? | |
| 4 b | `Start` and `Headless`: a console window? Did an antivirus say anything? | |
| 4 c | `Foreground` and `Headless`: started again, after how long? | |

## What is not tried, and why

- **The ways that design.md rules out** show nothing about a tap that trials 1 and 3 do not.
- **The keyboard for a chat box** is B-3xx.
- **A real logon.** Trial 1 shows what the entry at logon would start, and the first real install shows the logon itself.
