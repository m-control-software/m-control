# Design

## Context

[proposal.md](proposal.md) says why. **Nothing is built and nothing is decided.** The owner runs trials 0 and 1 of
[trials.md](trials.md), about 20 minutes, and answers two questions. The rest of this file is for whoever wants the reasons.
The decision is [ADR-0020](../../../docs/adr/0020-a-window-for-the-xeneon-that-takes-no-focus-and-a-hub-that-s.md), `Proposed`.

What is given:

- The Xeneon Edge is an ordinary touch monitor for Windows, 2560 × 720. A tap in a browser there takes the keyboard from the
  window that the owner types in (O-6).
- Two computers: a private one, and a company laptop without administrator rights, where an antivirus may look at unsigned
  programs and scripts.
- An install is a copy of one commit that the installer builds on the machine (ADR-0016). The repository has no compiled Windows
  program.
- Since B-104 nothing starts the hub at logon, and nothing starts it again after a crash.

How sure a statement is: **[D]** documented by whoever makes it. **[S]** read in source code at a named commit. **[R]** somebody
reports it, not checked. **[T]** only thought. The links are in [Sources](#sources). What was run: the scripts and the window
compile and start in Windows PowerShell 5.1 on the Windows of CI, without a Xeneon, a finger or the real WebView2.

## Goals / Non-Goals

**Goals:** the owner can choose with the trials done; what a user can rely on is written down before a way is chosen (`specs/`).

**Non-Goals:** building any of it; the keyboard for a chat box (B-3xx: only which way leaves it possible); Linux and macOS;
dimming the screen (I-27); a second Xeneon.

## Questions for the owner

Answer with a line such as `1A 2A`. Question 1 waits for the trials.

**1. What shows the dashboard on the Xeneon?**

| | What it is | Leads to |
|---|------|------|
| **A** | A small window of our own. The installer makes it on your computer, with a compiler that every Windows has | A tap leaves your keyboard alone. It comes up at logon and starts the hub. Windows may block it on a computer with strict rules. **Advice, if trial 1 passes** |
| B | The same window, made by GitHub and downloaded by the installer | More modern tools for us, but first a pipeline for releases, and Windows may warn about a downloaded program that nobody signed |
| C | The same window, made anew by PowerShell at each start | No program on the disk, but it looks the most like malware. Only if trial 1 was blocked and trial 2 works |
| D | Edge, and a small helper that keeps it from taking the keyboard | Only if step B of trial 3 passes. Any update of Edge can end it without a warning |
| E | The browser, as today | A tap goes on taking the keyboard. The hub can still start at logon, with a task as in trial 4 |

**2. On which computer does it have to work first?**

| | Leads to |
|---|------|
| **A** | The private one. The work laptop keeps the browser until you want to look at it there. D-01 in the ROADMAP names the laptop, and gets a note. **Advice** |
| B | The work laptop. Then trials 0 and 1 have to run there before you answer question 1, and whether its rules allow that is yours to judge |

**What we take without asking.** Each can be changed later without losing anything. Say so if you want one of them otherwise.

| | We take | Why, and what else there is |
|---|------|------|
| What starts it at logon | An entry in the list of startup apps of your user (the Run key). Task Manager shows it and can switch it off | A task can also start it, but is harder to see. With 1E it is a task |
| Who turns that on | You, once, with a command of `mctl`. A second command turns it off | An installer that does it would change what your computer does at logon, without a question |
| After a crash of the hub | The window starts it again, three times at most, and never after you have stopped it | With 1E: nobody, the page says it |
| The exception about Windows PowerShell 5.1 in the spec `cli` | It stays: nothing at logon meets it | A window program could end it later, as an item of its own |
| A monitor that is not the Xeneon but has its size | No window there. Only the id of the model counts, or one that you name in the config | Trial 0 shows whether your Xeneon has the id that we expect |

## Decisions

Nothing is decided. These are the findings.

### 1. Why a tap takes the keyboard, and what stops it

- Windows makes a window the active one when it is clicked, unless it has the style `WS_EX_NOACTIVATE` **[D]**. The style has a
  gap, and the cure is to answer the question `WM_MOUSEACTIVATE` with "do not activate" as well **[D]**. For a finger there is a
  second question, `WM_POINTERACTIVATE`, which goes up to the top-level window when nobody answers it **[D]**.
- **A browser window says yes by itself.** In Chromium, `OnMouseActivate` of a window with a frame returns "activate" before it
  looks at the style, and a comment there says that a press of the mouse in a page also calls `Activate()`, which takes the
  foreground **[S]**. So the style set from outside should not help for the mouse, and one report agrees **[R]**.
- **For a finger it is open.** While a finger is down, the same function says "do not activate", and the question for a finger is
  left to Windows **[S]**. Whether something else then activates the window was not found. Trial 3, step B, shows it.
- **WebView2 leaves the question to us.** It draws in a child window, and the question reaches the window of the program that
  hosts it **[S]** **[D]**. SideCrab does this on the same display: the style, shown without activation, and "do not activate" for
  every `WM_MOUSEACTIVATE` **[S]**. Its README says that typing goes on elsewhere **[R]**. It does not answer the question for a
  finger. The trial answers both, and counts how often each was asked.
- Giving the keyboard back afterwards is the weak way. Windows lets only some programs do it, and a helper that watches from
  outside is normally not one of them **[D]**. Letters typed in between are lost **[T]**. Trial 3, step C, shows it.

### 2. The ways side by side

| | A: compiled by the installer | B: built in CI, .NET 10 | C: PowerShell compiles | D: Edge and a helper |
|---|------|------|------|------|
| **A tap leaves the keyboard alone** | Expected, as SideCrab **[S][R]**. Trial 1 | As A **[T]** | As A. Trial 2 | Not for the mouse **[S][R]**, open for a finger. Trial 3 |
| **A chat box later (B-3xx)** | The page asks, the window takes the keyboard for that box and gives it back **[T]** | As A | As A | The helper cannot know when **[T]** |
| **How an install gets it** | The source is in the commit. The installer fetches the WebView2 SDK of Microsoft by its hash (9 MB, three DLLs) and compiles. ADR-0016 holds | A download, by its hash. **Breaks "a copy of one commit, built here"**. Needs the .NET 10 runtime, or 141 MB instead of 28 **[S]** | Source files in the version, and the SDK as in A | Edge is there. The helper as A or C |
| **What the guards of Windows say** | SmartScreen looks at downloaded files, so not at this one **[D]**. **Smart App Control, where it is on, blocks unsigned programs, and has no exception for one [D].** A company policy can forbid it | SmartScreen warns about a download that nobody signed **[D]**. The rest as A | **Refused where a policy puts PowerShell into Constrained Language Mode [D].** A hidden PowerShell that compiles is what antivirus programs look for (#48) **[R]** | Edge always runs. The helper as A or C |
| **What can break it** | WebView2 updates itself, and its interface is a promise of Microsoft **[D]** | As A. .NET 10 ends its support in November 2028 | As A | **How Chromium answers a click is no promise to anybody** |
| **To maintain** | One C# file of some hundred lines, in the C# of 2012 | Modern C#, and a release pipeline that we do not have | As A, and each start takes seconds longer **[T]** | Little code, and nothing to rely on |
| **To throw away** | A folder, a step of the installer, an entry at logon | Those, and the pipeline | A script and an entry | The helper and an entry |

**Ruled out without a trial:**

- **Tauri:** B with Rust, a second language and toolchain for one window.
- **Electron:** brings a browser of 100 MB and more **[T]** to show a page that Windows can already show.
- **The iFrame widget of iCUE:** needs iCUE, and the hub forbids every frame on purpose (`apps/hub/src/adapters/page.ts`) **[S]**.
- **The page as an app of Edge (PWA):** the same kind of browser window as D without a helper, so it says yes too **[S]**.
- **An extension, such as the one of `chrome-bridge`:** it acts inside the browser and after the tap. It can focus windows of the
  browser, not the editor that lost the keyboard **[T]**.
- **`SetWinEventHook`, which tells a helper at once that the keyboard went:** faster than step C of trial 3, but later than the
  loss all the same, and with the same limits for giving it back **[D]**.
- **A second virtual desktop:** Windows has one active window for all of them, and a switch takes every monitor along **[T]**.
- **The kiosk of Windows (assigned access):** takes over the session of an account, and is not for one monitor beside your work
  **[D]** **[T]**. The `--kiosk` of Edge is only D in full screen, and forgets the sign-in **[D]**.

**Advice:** A, if trial 1 passes. It is the only way that downloads no program of ours, needs no toolchain and keeps ADR-0016.
Where a policy refuses an unsigned program, no way of ours is likely to pass, and the browser stays the way there.

### 3. Finding the Xeneon, and staying on it

- **By the id of its model, never by its number.** For the Xeneon Edge that is `CRXED00` **[S]** (SideCrab). `\\.\DISPLAY2` changes
  with the cable and the order. Not found, or found twice, means no window on any screen, and a message.
- **Placed again** when Windows reports a change of the displays, after sleep, after unlocking, and every few seconds anyway,
  because some reports come before the monitor is back **[S]** (SideCrab).
- **Real pixels, topmost, in no taskbar and not in Alt+Tab.** The window tells Windows that it knows the scaling of each monitor.
- Windows caps a window at about the size of the primary monitor **[R]** (SideCrab measured it). On a laptop screen that is
  narrower than the Xeneon, so the window has to raise the cap. The one of the trial does.

### 4. Starting at logon, without a console window and without administrator rights

| | Rights | Starts again after a crash | To see and to remove |
|---|------|------|------|
| **Run key** of the user | None **[D]** | No | Task Manager → Startup apps |
| **Startup folder** | None | No | A shortcut in a folder |
| **Task at logon** | None, for the user's own logon and running as that user **[D]** | "If the task fails", which Microsoft does not define **[D]**. One report says that a crash does not count **[R]**. Trial 4 | Task Scheduler. A place where company tools look for intruders **[T]** |
| **A service** | Administrator rights | Yes | It cannot show a window, so it is not a way |

**The console window decides.** `node.exe` is a console program, so whatever starts it from the desktop shows a console.

- **A window program of ours starts it without one**, with a documented switch (`CREATE_NO_WINDOW`) **[D]**. Trial 1 does exactly
  that. One entry then starts the window, the window starts the hub, and there is no order to get wrong.
- `conhost.exe --headless` works by reports, and is not documented **[R]**. Rules for security teams name it as a trick of malware
  **[D]** (Elastic). Trial 4.
- `wscript.exe` needs VBScript, which is off by default from 2027 **[D]**. A hidden PowerShell flashes, and looks like malware (#48).

**Always through the launcher**, whose path no update changes (ADR-0016). A window program lies outside of the versions for the
same reason, and an update has to replace it while it runs. That is the largest cost of A and B in the installer.

**Never a demo.** What runs at logon has no `--demo`, and the command that turns it on refuses the option.

**After a crash:** `mctl hub status` already tells a crash from a stop by the user, so the window can start the hub again after
the first and never after the second. A task would have to run the hub in the foreground, and loses it at the next update.

### 5. Signing

Not needed for A. For a program that travels: Artifact Signing of Microsoft is open to single developers in the USA and Canada
only **[D]**. SignPath is free for licences of the OSI, and ours is not one (ADR-0019) **[D]**. A certificate costs 150 to 300 $ a
year, and does not spare the warning of SmartScreen at first **[D]**.

### 6. Where the code would live

In a folder of its own under `apps/`, which imports nothing of the monorepo and reaches the hub through `mctl` and the page.
`pnpm boundaries` gets its rule. The commands are made through the `change-contract` skill.

## Risks / Trade-offs

- **A finger may not behave as the mouse does.** For touch, the word of SideCrab is the evidence. → Trial 1 logs whether the
  window ever had the keyboard, and what Windows asked.
- **CI cannot tap.** → It compiles the window on its Windows runner. What only a hand can check goes to O-15.
- **A compiler that an installer starts can look like an attack to the tools of a company.** → Question 2. Nothing of ours is
  tried on that laptop before its owner has judged it.
- **The NuGet package is a dependency outside of pnpm.** → Pinned by its hash, and older than seven days.

## Sources

Read on 2026-12-31.

**Windows**
- [Extended window styles](https://learn.microsoft.com/en-us/windows/win32/winmsg/extended-window-styles): `WS_EX_NOACTIVATE`, `WS_EX_TOOLWINDOW`, `WS_EX_TOPMOST`
- [My window has the WS_EX_NOACTIVATE extended style, but it got activated anyway](https://devblogs.microsoft.com/oldnewthing/20240919-00/?p=110283) and [How can I have a window that rejects activation but still receives pointer input?](https://devblogs.microsoft.com/oldnewthing/20160912-00/?p=94295) (Raymond Chen, Microsoft)
- [WM_POINTERACTIVATE](https://learn.microsoft.com/en-us/windows/win32/inputmsg/wm-pointeractivate)
- [SetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow): who may take the keyboard
- [EnumDisplayDevices](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumdisplaydevicesw)
- [Run and RunOnce registry keys](https://learn.microsoft.com/en-us/windows/win32/setupapi/run-and-runonce-registry-keys)
- [MS-TSCH, task registration security checks](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-tsch/d90eccec-83e9-450c-b144-17633c47be9a): what a user without rights may register
- [RestartOnFailure](https://learn.microsoft.com/en-us/windows/win32/TaskSchd/taskschedulerschema-restartonfailure-settingstype-element)
- [.NET Framework versions in Windows](https://learn.microsoft.com/en-us/dotnet/framework/install/on-windows-and-server)
- [about_Language_Modes](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_language_modes): Constrained Language Mode and `Add-Type`
- [Process creation flags](https://learn.microsoft.com/en-us/windows/win32/procthread/process-creation-flags): `CREATE_NO_WINDOW`
- [Assigned access](https://learn.microsoft.com/en-us/windows/configuration/assigned-access/overview): the kiosk of Windows
- [VBScript deprecation: frequently asked questions](https://techcommunity.microsoft.com/blog/windows-itpro-blog/vbscript-deprecation-frequently-asked-questions/4581478)

**WebView2 and Edge**
- [Distribute your app and the WebView2 Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
- [Windowed vs. visual hosting](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/windowed-vs-visual-hosting)
- [Microsoft.Web.WebView2 on NuGet](https://www.nuget.org/packages/microsoft.web.webview2): .NET Framework 4.6.2 and newer. Version 1.0.4191.47 was opened here: its licence, its three DLLs and their documentation files
- [WebView2Feedback #2707](https://github.com/MicrosoftEdge/WebView2Feedback/issues/2707): the child window of another process shares the input queue of its host
- [Configure Microsoft Edge kiosk mode](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-configure-kiosk-mode)
- [Edge in kiosk mode on two monitors](https://learn.microsoft.com/en-us/answers/questions/1162281/what-is-syntax-for-command-line-to-run-edge-in-kio) (answers of users: `--app`, `--window-position`, `--user-data-dir`)

**Source code**
- Chromium, [`ui/views/win/hwnd_message_handler.cc`](https://github.com/chromium/chromium/blob/d60d6fb9630c6434df2fbcd185ea91068eb66087/ui/views/win/hwnd_message_handler.cc) at `d60d6fb`, the head of `main` on the day it was read: `OnMouseActivate`, `OnPointerActivate`, `Activate`
- SideCrab, [`PanelForm.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/PanelForm.cs#L220-L243), [`Displays.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/Displays.cs), [`PanelLogic.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/PanelLogic.cs#L19), [`SideCrab.Common.ps1`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/setup/SideCrab.Common.ps1#L738-L747) and [its README](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/README.md), at `d658d41`, MIT

**Others**
- [What winapi could be hooked to prevent Chrome from being activated](https://stackoverflow.com/questions/72538740/what-winapi-could-be-hooked-to-prevent-chrome-from-being-activated) (a report: the style on a Chrome window did not help)
- [Proxy Execution via Console Window Host](https://www.elastic.co/docs/reference/security/prebuilt-rules/rules/windows/defense_evasion_indirect_exec_conhost) (a rule of Elastic for security teams that names `conhost --headless`)
- [Electron, BaseWindow](https://electronjs.org/docs/latest/api/base-window) and [Tauri, configuration](https://v2.tauri.app/reference/config/): `focusable`
- [Things you can do in iCUE with the Xeneon Edge](https://www.corsair.com/us/en/explorer/gamer/monitors/things-you-can-do-in-icue-with-the-xeneon-edge/) (Corsair): the iFrame widget
- [SmartScreen reputation](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation), [Smart App Control, questions](https://support.microsoft.com/en-us/topic/smart-app-control-frequently-asked-questions-285ea03d-fa88-4d56-882e-6698afdb7003), [Artifact Signing, who may use it](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart), [code signing options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options) (Microsoft), and [the terms of SignPath Foundation](https://signpath.org/terms)
