# Design

## Context

[proposal.md](proposal.md) says why, and [ADR-0020](../../../../docs/adr/0020-a-window-that-covers-one-screen-and-takes-no-keyboard.md)
what was decided on 2027-01-01 after the owner ran the trials: **1A, a window of our own that the installer compiles, and 2B, the company
laptop first.** All of it is built. What a real logon and two screens do is checked by hand.

What is given:

- The Xeneon Edge is an ordinary touch monitor for Windows, 2560 × 720. A tap in a browser there takes the keyboard from the
  window that the owner types in (O-6).
- Two computers: a private one, and a company laptop without administrator rights, where an antivirus may look at unsigned
  programs and scripts.
- An install is a copy of one commit that the installer builds on the machine (ADR-0016). The repository has no compiled Windows
  program.
- Since B-104 nothing starts the hub at logon, and nothing starts it again after a crash.

How sure a statement is: **[D]** documented by whoever makes it. **[S]** read in source code at a named commit. **[R]** somebody
reports it, not checked. **[T]** only thought. The links are in [Sources](#sources). **[C]** seen in CI on Windows with the
real WebView2. **[O]** seen by the owner on his Xeneon.

## Goals / Non-Goals

**Goals:** a tap never interrupts typing; the dashboard is on the screen that the user chose after a logon without a step; the Xeneon is an
example and never a condition; an install stays a copy of one commit
that needs no second toolchain.

**Non-Goals:** the keyboard for a chat box (B-3xx: only which way leaves it possible); Linux and macOS;
dimming the screen (I-27); more than one window; a place on a normal monitor, or an app that is opened now and then (B-141: the page as an app
of the browser).

## What was taken without asking

The owner has seen the list and left it as it was. Each can be changed later without losing anything.

| | We take | Why, and what else there is |
|---|------|------|
| What starts it at logon | An entry in the list of startup apps of the user (the Run key). Task Manager shows it and can switch it off | A task can also start it, but is harder to see |
| Who turns that on | The user, once, with a command of `mctl`. A second command turns it off | An installer that does it would change what a computer does at logon, without a question |
| After a crash of the hub | The window starts it again, three times at most, and never after the user has stopped it | Nobody, and the page says it |
| The exception about Windows PowerShell 5.1 in the spec `cli` | It stays: nothing at logon meets it | A window program could end it later, as an item of its own |
| Which screen, when the user names none | The Xeneon Edge, by the id of its model. Its size does not count | The Xeneon of the owner has the id that was expected **[O]** |

## Decisions

### 1. Why a tap takes the keyboard, and what stops it

- Windows makes a window the active one when it is clicked, unless it has the style `WS_EX_NOACTIVATE` **[D]**. The style has a
  gap, and the cure is to answer the question `WM_MOUSEACTIVATE` with "do not activate" as well **[D]**. For a finger there is a
  second question, `WM_POINTERACTIVATE`, which goes up to the top-level window when nobody answers it **[D]**.
- **A browser window says yes by itself.** In Chromium, `OnMouseActivate` of a window with a frame returns "activate" before it
  looks at the style, and a comment there says that a press of the mouse in a page also calls `Activate()`, which takes the
  foreground **[S]**. So the style set from outside should not help for the mouse, and one report agrees **[R]**.
- **WebView2 leaves the question to us.** It draws in a child window, and the question reaches the window of the program that
  hosts it **[S]** **[D]**. SideCrab does this on the same display: the style, shown without activation, and "do not activate" for
  every `WM_MOUSEACTIVATE` **[S]**. It does not answer the question for a finger. Our window answers both.
- **The style is what does the work [C].** With it alone, 408 of 408 letters arrived in the other window after taps. With the two answers alone
  78 of 443, with neither 76 of 416. With all three 418 of 418, and 338 of 338 with the mouse.
- **The first tap sends a false alarm [C].** WebView2 gives its page the focus, and with it this window becomes the active one of its own
  thread. `WM_ACTIVATE` comes, and so does the event for a new foreground window with this one as its name, and `GetForegroundWindow` goes
  on naming the other one. The log of the trial believed the message. The window asks `GetForegroundWindow`.
- A list, a box of the page and `window.focus()` do not take the keyboard either, and when the window that has it closes, Windows gives it to the
  next ordinary one, never to ours **[C]**.
- Giving the keyboard back afterwards is the weak way. Windows lets only some programs do it, and a helper that watches from
  outside is normally not one of them **[D]**. Letters typed in between are lost **[T]**. Our window does it as the
  second net only: given the keyboard on purpose, it gave it back after 17 ms **[C]**.

### 2. The ways side by side

| | A: compiled by the installer | B: built in CI, .NET 10 | C: PowerShell compiles | D: Edge and a helper |
|---|------|------|------|------|
| **A tap leaves the keyboard alone** | Yes **[C][O]** | As A **[T]** | As A **[T]** | Not for the mouse **[S][R]**, open for a finger |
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
- **A helper that gives the keyboard of a browser back:** later than the loss, and Windows normally does not let it **[D]**.
- **A second virtual desktop:** Windows has one active window for all of them, and a switch takes every monitor along **[T]**.
- **The kiosk of Windows (assigned access):** takes over the session of an account, and is not for one monitor beside your work
  **[D]** **[T]**. The `--kiosk` of Edge is only D in full screen, and forgets the sign-in **[D]**.

**Chosen: A.** It is the only way that downloads no program of ours, needs no toolchain and keeps ADR-0016.
Where a policy refuses an unsigned program, the browser stays the way there.

### 3. Finding the screen, and staying on it

- **The user names it, by the id of its model.** Its name works too, and changes with the cable. Without a name it is the Xeneon Edge. For that one that is `CRXED00` **[S]** (SideCrab) **[O]**. `\\.\DISPLAY2` changes
  with the cable and the order. Not found, or found twice, means no window on any screen, and a message.
- **Placed again** when Windows reports a change of the displays, after sleep, after unlocking, and every few seconds anyway,
  because some reports come before the monitor is back **[S]** (SideCrab).
- **Real pixels, topmost, in no taskbar and not in Alt+Tab.** The window tells Windows that it knows the scaling of each monitor.
- Windows caps a window at about the size of the primary monitor **[R]** (SideCrab measured it). On a laptop screen that is
  narrower than the chosen one, so the window raises the cap **[O]**.
- **Two monitors that show the same picture** are one screen for Windows. The window would be on both, so there is none.

### 4. Starting at logon, without a console window and without administrator rights

| | Rights | Starts again after a crash | To see and to remove |
|---|------|------|------|
| **Run key** of the user | None **[D]** | No | Task Manager → Startup apps |
| **Startup folder** | None | No | A shortcut in a folder |
| **Task at logon** | None, for the user's own logon and running as that user **[D]** | "If the task fails", which Microsoft does not define **[D]**. One report says that a crash does not count **[R]** | Task Scheduler. A place where company tools look for intruders **[T]** |
| **A service** | Administrator rights | Yes | It cannot show a window, so it is not a way |

**The console window decides.** `node.exe` is a console program, so whatever starts it from the desktop shows a console.

- **A window program of ours starts it without one**, with a documented switch (`CREATE_NO_WINDOW`) **[D][O]**. One entry then starts the window, the window starts the hub, and there is no order to get wrong.
- `conhost.exe --headless` works by reports, and is not documented **[R]**. Rules for security teams name it as a trick of malware
  **[D]** (Elastic).
- `wscript.exe` needs VBScript, which is off by default from 2027 **[D]**. A hidden PowerShell flashes, and looks like malware (#48).

**The hub does not depend on the window.** One program does both, and the hub comes first: it is started before a screen or WebView2 is looked for, and
without either the program stays, shows nothing, and goes on looking after the hub. Somebody without a second screen has the hub at logon and
uses the page in a browser or as an app.

**Always through the launcher**, whose path no update changes (ADR-0016). A window program lies outside of the versions for the
same reason, and an update has to replace it while it runs. That is the largest cost of A and B in the installer.

**Never a demo.** What runs at logon has no `--demo`, and the command that turns it on refuses the option.

**After a crash:** `mctl hub status` already tells a crash from a stop by the user, so the window can start the hub again after
the first and never after the second. A task would have to run the hub in the foreground, and loses it at the next update.

### 5. Signing

Not needed for A. For a program that travels: Artifact Signing of Microsoft is open to single developers in the USA and Canada
only **[D]**. SignPath is free for licences of the OSI, and ours is not one (ADR-0019) **[D]**. A certificate costs 150 to 300 $ a
year, and does not spare the warning of SmartScreen at first **[D]**.

### 6. The window and the hub

- **In `apps/kiosk`,** which imports nothing of the monorepo and is no npm package. The source is C# 5.
- **It asks `mctl hub open --no-browser` for the way.** That command talks only to a hub that has proven to be the one of this user, and
  without `--demo` never to a demo. It gives a file with a one-time code, and the window opens that file. So the code is on no command line.
- **Each time the same way, also when the window is signed in.** The page uses its credential first and a code only when it has none that the hub
  knows, so the hub gets no second device **[C]**.
- **The dashboard says by itself when its hub is silent, and keeps the last board.** So the window leaves it there. It has a page of its own only
  for when there is no dashboard yet.
- **A hub that was away is asked for again, and the page is loaded anew:** after an update it has a newer page, and it may have forgotten its
  devices. The window asks every five seconds for the head of the page. A changed mark (`ETag`) is the sign of another version.
- **The engine starts with the first time that the screen is there,** because it takes some hundred MB. When it ends by itself, another one starts.
- **A test looks into the page** through the debugging door of WebView2. The product does not open it: only a program that is compiled with
  `SMOKE` does.
- **The commands of the autostart** are made through the `change-contract` skill (group 4), and so is the key of the config that names another
  screen. `--screen` of the program is for one time, by hand.

### 7. The program, the installer and the autostart

- **The sources are in the version, the program is not.** `after-switch.js` of a version compiles them (`scripts/launcher/window.js`), after an
  install and after a rollback, so there is one way for both. It makes the program next to the old one, tries whether Windows lets it start, ends
  the old one, renames, and starts it again only when it ran. A hash of the sources and of the SDK spares the work when nothing has changed.
  A program in each version was the other way: two builds of the same sources are never the same bytes, so a second install of one commit would
  find a "damaged" one.
- **Without the SDK the same program is compiled without `Window.cs`** (`NO_WINDOW`). So nobody has to download 9 MB for the hub at logon. A
  second program for that would be a second thing to replace, to start and to explain.
- **The question is in `install.ps1`**, before the build, and only for a person. `install.mjs` gets the answer as an option. PowerShell does the
  download, because it uses the proxy of a company.
- **The entry is the same text for everybody**, with `%USERPROFILE%` in it, as in `mctl.cmd`. So reg.exe prints no name that its code page does not
  have, and "is it the one that we would write" is a comparison of two texts.
- **The Node is not in the entry.** `node.txt` has it, and every install, rollback and `mctl autostart on` writes it anew. First that one, because it
  has worked; then the PATH, for a Node that was updated to another folder; then the folder of its installer.
- **A hub is watched without a question:** the program waits for the end of its process, and asks `mctl hub status` only then. While none runs it
  looks at the time of `hub.json` every ten seconds. After the end it waits three seconds, in which an update starts the next one.
- **It reads the words for people of `mctl hub status`.** A new option would be cleaner, and a rollback can put an older `mctl` under the program,
  which has only these words. A test compares both sides.
- **A stop that needed force leaves the same record as a crash.** `mctl hub stop` therefore writes into it that it was asked for.
  It also writes when it was run (`hub-stop.txt`). The program compares that right before each start, and asks `mctl hub status` once more: a stop can
  come in the pause before a start, and after a first start that failed there is no record that could tell of it.
- **A screen of the config is not covered while it is the primary one.** With the lid of a laptop closed, or the others unplugged, the window would
  lie over all there is.
- **The window is closed by a finger that stays in its corner.** Something to see there would take room from the board for what is needed once a
  month. A script that the window puts into the page sees the finger, because WebView2 has it, and the question is labels of Windows over the page.

## Risks / Trade-offs

- **An update of WebView2 or of Windows changes what a tap does.** → CI taps on each run, with the WebView2 that its Windows has then.
- **CI has one screen, no sleep and no cable.** → What only a hand can check goes to O-15.
- **The window lies over everything on its screen**, and comes to the top again every three seconds. → The chosen screen is for it alone. For a
  zone of a normal monitor the page as an app of the browser is the way.
- **A compiler that an installer starts can look like an attack to the tools of a company.** → It was tried
  there first, and nothing was said **[O]**. The compiler runs in the open, and the script says what it does before.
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
