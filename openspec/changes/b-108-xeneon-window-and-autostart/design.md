# Design

## Context

[proposal.md](proposal.md) says why. This is a **proposal with trials**: nothing of it is built, and the owner chooses after the
trials in [trials.md](trials.md). The decision is [ADR-0020](../../../docs/adr/0020-a-window-for-the-xeneon-that-takes-no-focus-and-a-hub-that-s.md),
`Proposed`.

What is given:

- The Xeneon Edge is an ordinary touch monitor for Windows, 2560 × 720. A tap in a browser there takes the keyboard from the
  window that the owner types in (O-6).
- Two computers: a private one, and a company laptop without administrator rights, where an antivirus may look at unsigned
  programs and scripts. [ROADMAP §5](../../../docs/ROADMAP.md#5-decision-register), D-01, names the laptop as the machine of the
  first version.
- An install is a copy of one commit that the installer builds on the machine (ADR-0016). The repository has no compiled Windows
  program, and its licence is not one of the OSI (ADR-0019).
- `mctl hub open --no-browser` already writes a file that signs any browser in ("A window of its own" in the spec `cli`). The
  page keeps its credential, so a window with a profile of its own is signed in once.
- Since B-104 nothing starts the hub at logon, and nothing starts it again after a crash.

How sure each statement below is:

| Mark | Meaning |
|------|---------|
| **[D]** | Documented by whoever makes it. The link is in [Sources](#sources) |
| **[S]** | Read in source code, at the commit named |
| **[R]** | Somebody reports it. Not checked |
| **[T]** | Only thought. A trial or the first build has to show it |

Nothing here was run on Windows.

## Goals / Non-Goals

**Goals:** the owner can choose with the trials done; what a user can rely on is written down before a way is chosen
(`specs/`); the tasks start after the choice.

**Non-Goals:** building any of it; the keyboard for a chat box (B-3xx: only which way leaves it possible); Linux and macOS, where
`mctl hub open` and the autostart of the desktop stay the way; dimming the screen (I-27); a second Xeneon.

## Decisions

Nothing is decided. These are the findings, and [Questions for the owner](#questions-for-the-owner) has the choices.

### 1. Why a tap takes the keyboard, and what stops it

- Windows makes a top-level window the active one when it is clicked, unless the window has the style `WS_EX_NOACTIVATE` **[D]**.
  That style has a gap that Microsoft's own engineer describes, and the cure is to answer the question `WM_MOUSEACTIVATE` with
  "do not activate" as well **[D]**. A finger asks with `WM_POINTERACTIVATE`, which goes up to the top-level window when nobody
  answers it **[D]**.
- **Chromium answers that question itself for a browser window, before it looks at the style.** In `OnMouseActivate`, a window
  with a frame of its own returns "activate" when it can be activated, and only a window without one looks at `WS_EX_NOACTIVATE`
  or passes the question on **[S]** (`ui/views/win/hwnd_message_handler.cc` at `d60d6fb`). An Edge or Chrome window, also with
  `--app` or `--kiosk`, is the first kind. So setting the style on it from outside should not help for the mouse **[T]**, and one
  report says that it did not **[R]**. For a finger nobody says. Trial 1B shows it.
- **WebView2 is the second kind.** It draws in a child window, and the question reaches the window of the program that hosts it
  **[S]** **[D]**. SideCrab does exactly this on the same display: `WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE`, shown
  without activation, and `MA_NOACTIVATE` for every `WM_MOUSEACTIVATE` **[S]** (`panel-host/SideCrab.Panel/PanelForm.cs`, lines
  220 to 243, at `d658d41`, MIT). Its README says that a tap then reaches the page and typing goes on elsewhere **[R]**. It does
  not answer `WM_POINTERACTIVATE`, and it has no text box, so it never needs the keyboard.
- Giving the keyboard back afterwards is the weak way. Windows lets a program do that only in a few cases, and a helper that
  watches from outside is in none of them **[D]**. The window that lost the keyboard has already closed its menus and lists by
  then **[T]**. Trial 1C shows it.

### 2. The ways side by side

| | Way | A tap leaves the keyboard alone | Touch and scrolling | A chat box later (B-3xx) |
|---|-----|------|------|------|
| **W1** | Our window with WebView2, C# for .NET Framework 4.8, compiled on the machine by the `csc.exe` of Windows | Expected, as SideCrab **[S][R]**. Trials 2 and 3 | The page gets the finger as in Edge: it is the same engine **[D]** | The page asks the window, the window takes the keyboard for that box and gives it back to the window before. Allowed, because the tap was the last input **[D]**; not tried **[T]** |
| **W2** | The same window in C# for .NET 10, built in CI or with the SDK | The same code path as W1 **[T]** | As W1 | As W1 |
| **W3** | The same window, compiled in memory by PowerShell (`Add-Type`). No program of ours on the disk | As W1. Trial 2 | As W1 | As W1 |
| **W4** | Edge with `--app` or `--kiosk`, and a helper that sets the style from outside or gives the keyboard back | Not expected for the mouse **[S][R]**, unknown for a finger. Trial 1 | Edge itself | The helper cannot know when the page wants the keyboard, unless the hub tells it **[T]** |
| **W5** | Tauri | Its window has an option `focusable` **[D]**. It uses WebView2 too, so as W1 **[T]** | As W1 | As W1, in Rust |
| **W6** | Electron | Its window has an option `focusable` **[D]**. Whether a finger respects it is not documented | Its own Chromium | As W1, in JavaScript |
| **W7** | The iFrame widget of iCUE | Unknown. SideCrab was such a widget and left it **[R]** | Unknown | Unknown |

| | Who builds and signs it | How an install gets it | SmartScreen, antivirus, WDAC or AppLocker |
|---|------|------|------|
| **W1** | The installer, with a compiler that every Windows has (.NET Framework 4.8 is a part of Windows 10 since 1903 and of 11 **[D]**). Nobody signs: the program never travels | The source is in the commit. The installer fetches the WebView2 SDK of Microsoft by its hash (9 MB, three DLLs used, BSD-style licence **[S]**) and compiles. ADR-0016 holds | SmartScreen looks at downloaded files, so not at this one **[D]**. **Smart App Control, where it is on, blocks unsigned programs also when they were made on the machine, and has no exception for one program [D].** A company policy can forbid programs from the user's folder, and can read a compiler started by a script as an attack **[T]**. Trial 3 |
| **W2** | CI on a Windows runner, or the installer with a .NET 10 SDK (some hundred MB to install first **[T]**). Signing needs a certificate, see decision 6 | A download of a release, by its hash. **That breaks "a copy of one commit, built here" (ADR-0016)**, and needs the .NET 10 Desktop Runtime installed, or 141 MB of program instead of 28 MB **[S]** (SideCrab measured both) | A downloaded unsigned program gets the warning of SmartScreen **[D]**. The rest as W1 |
| **W3** | Nobody. PowerShell compiles at each start | Two source files in the version | **Refused entirely where PowerShell runs in Constrained Language Mode, which a company policy switches on [D].** A hidden PowerShell that compiles and calls Windows is what antivirus programs look for (#48) **[R]**. Trial 2, and trial 0 on the laptop |
| **W4** | Microsoft, for Edge. The helper is W1 or W3 again, only smaller | Edge is there. The helper as W1 or W3 | Edge always runs. The helper as W1 or W3 |
| **W5** | CI, with Rust and the Tauri toolchain. Signing as W2 | As W2 | As W2 |
| **W6** | CI. Signing as W2 | As W2, about 100 MB and more **[T]** | As W2 |
| **W7** | Corsair | iCUE has to be installed and running, which needs administrator rights **[T]** | iCUE itself |

| | Size and memory | What an update of Windows or Edge can break | To maintain, and to throw away |
|---|------|------|------|
| **W1** | About 1 MB on the disk **[S]**. The engine is the one of Windows: a few processes, 150 to 300 MB **[T]**, trial 3 measures | The engine updates itself; its interface is Microsoft's promise **[D]**. Windows 10 without the runtime needs it installed once, per user and without rights **[D]** | One C# file of some hundred lines in the language of 2012 (C# 5: the compiler of Windows knows no newer one). CI can compile it on its Windows runner but cannot tap. To throw away: a folder, a step of the installer, an entry of the autostart |
| **W2** | 28 MB, or 141 MB with its runtime **[S]**. Memory as W1 | As W1, and .NET 10 ends its support in November 2028 | Modern C#, tests as SideCrab has them. A build and a release pipeline that the repository does not have. To throw away: those too |
| **W3** | Nothing on the disk. Memory as W1, plus PowerShell | As W1. Windows PowerShell 5.1 is no longer developed | The same source as W1, and each start takes seconds longer **[T]** |
| **W4** | Edge: more memory than W1 **[T]** | **How Chromium answers a click is no promise to anybody.** `--app` and `--window-position` are switches that Microsoft does not document for this **[R]**; `--kiosk` is documented, runs InPrivate and so forgets the sign-in **[D]** | Little code, and nothing to rely on |
| **W5** | A few MB. Memory as W1 | As W1 | A second language and toolchain for one window |
| **W6** | 100 MB and more, with a Chromium of its own to keep patched | Nothing of Windows, everything of Electron | A second, large dependency that needs updates for its security |
| **W7** | iCUE | Whatever Corsair changes | Nothing of ours. **The hub forbids every frame today** (`frame-ancestors 'none'` and `X-Frame-Options: DENY` in `apps/hub/src/adapters/page.ts`) **[S]**, so this way needs a hole in that protection first |

**What follows without a trial:** W6 and W7 are not worth one. W6 brings a browser to show a page that Windows can already show.
W7 needs iCUE, which the item wants to do without, and a weaker hub. W5 is W1 with a toolchain that nobody here knows. W2 is W1
with better tools and a pipeline to build: worth it when W1's old compiler becomes a burden, not before.

**Advice:** W1, if trials 2 and 3 pass. It is the only way that installs nothing, downloads no program of ours, and keeps
ADR-0016 as it is. Where a company policy refuses an unsigned program, no way of ours is likely to pass, and the browser that
`mctl hub open` starts stays the way there, with the tap that takes the keyboard. That is question 2.

### 3. Finding the Xeneon, and staying on it

- **By what it is, never by its number.** Windows gives each monitor an interface name with the id of its model in it, for the
  Xeneon Edge `CRXED00` **[S]** (SideCrab; trial 0 shows whether the owner's unit says the same). `EnumDisplayDevices` with
  `EDD_GET_DEVICE_INTERFACE_NAME` reads it **[D]**. Names such as `\\.\DISPLAY2` change with the cable and the order.
- **Not found means no window.** Not on the primary monitor, not on the next best. Two monitors with the id mean no window too,
  and a message. The config can name another id. Whether a monitor of exactly 2560 × 720 may stand in is question 7.
- **Placed again** when Windows reports a change of the displays (`WM_DISPLAYCHANGE`), after sleep, after unlocking, and every few
  seconds anyway, because some of these arrive before the monitor is back **[S]** (SideCrab does all four). While the monitor is
  away, the window is hidden, and the hub goes on.
- **Real pixels.** A program that does not declare that it knows the scaling of each monitor gets sizes that Windows has divided
  **[T]**. The window declares it. If the Xeneon is set to more than 100 %, the page gets fewer CSS pixels, as in the browser of
  O-6; SideCrab corrects that with the zoom **[S]**. The trial prints what the page sees.
- **Above the taskbar.** A window that is never active does not make the taskbar step back **[T]**, so it is topmost, as
  SideCrab's **[S]**. It is in no taskbar and not in Alt+Tab.
- Windows caps a window at about the size of the primary monitor **[R]** (SideCrab measured it). With a laptop screen as the
  primary one that is narrower than 2560, the window has to raise that cap. The log of trial 2 shows the size that the window got.

### 4. Autostart without a console window and without administrator rights

| | Rights | A console window | Starts again after a crash | To see and to remove | Else |
|---|------|------|------|------|------|
| **Run key** of the user | None **[D]** | For a program of ours: none. For `node`: yes, until `mctl` ends **[T]**, trial 4d | No | Task Manager → Startup apps lists it and can switch it off | A line of 260 characters at most. Windows may delay it **[D]** |
| **Startup folder** | None | As the Run key | No | A shortcut that everybody can see | Needs a shortcut file, which only a script host or a program can write |
| **Task at logon** | **None, for the user's own logon and running as that user [D]** (the protocol of the Task Scheduler says so). Trial 4a | The same as above: "hidden" hides the task in the list, not its window **[T]**. Trial 4a and 4b | **Only a program that the task itself still runs [D][T]**: `mctl hub start` ends when the hub answers, so the task would have to run the hub in the foreground. SideCrab waits a minute between tries **[S]**. Trial 4c | Hidden in the Task Scheduler. A second place to forget | SideCrab uses it, with three restarts **[S]**. Tasks are a place where company tools look for intruders **[T]** |
| **A service** | Administrator rights | None | Yes | Services | Runs outside the desktop of the user, and cannot show a window. Not a way |

**The console window is the real question, and the way of the window answers it.** `node.exe` is a console program, so whatever
starts it from the desktop shows a console for as long as it runs. The ways around it:

- **A window program of ours starts it** (W1, W2): Windows lets a program start another without a console. One entry then starts
  the window, the window starts the hub with `mctl hub start` and waits for it, and there is no order to get wrong.
- `conhost.exe --headless`: works by reports, and Microsoft documents it nowhere **[R]**. Trial 4b.
- `wscript.exe` with a script in VBScript: VBScript is switched off by default from 2027 **[D]**.
- A hidden PowerShell: flashes, and looks like malware (#48).

**Always through the launcher.** The entry names `mctl.js` in `~/.m-control`, whose path no update changes (ADR-0016), so it
survives an update and a rollback. A window program has to lie outside of the versions for the same reason, and an update has
to replace it while it runs: rename, copy, start again, in `after-switch.js`. That is the largest cost of W1 and W2 in the
installer.

**Never a demo.** What the autostart runs has no `--demo`, the command that turns it on refuses the option, and the window asks
for the page of the real hub only. A demo hub that is still running from the day before is not started again at logon, because
nothing starts one.

### 5. What starts the hub again after a crash

`mctl hub status` already tells a hub that ended without a clean stop from one that the user stopped. So whoever watches can
start it again only after a crash, and never against the user's `mctl hub stop`.

| | What the user notices | Cost |
|---|------|------|
| Nobody | The page says since when the hub does not answer (B-123). One key starts it | Nothing |
| The window | The page is back after some seconds. After three crashes in a row it stops trying and says why | About 30 lines in the window program. Only with W1, W2 or W5 |
| The Task Scheduler | Back after a minute, three times | The hub runs under the task in the foreground. After an update, the new hub is no longer the task's, so nothing watches until the next logon |

### 6. Signing

Nothing has to be signed when the program is compiled on the machine that runs it (W1). For a program that travels (W2, W5, W6):

- Artifact Signing of Microsoft, about 10 $ a month, is open to single developers in the USA and Canada only **[D]**.
- SignPath gives free signing to projects under a licence of the OSI, without commercial double licensing **[D]**. PolyForm
  Shield is not one (ADR-0019).
- A certificate from a CA costs 150 to 300 $ a year and needs a hardware key. Since 2024 even the expensive kind does not spare
  the warning of SmartScreen until enough people have run the program **[D]**.

A company that allows only signed programs allows those of signers that it has chosen **[T]**. No signature of ours changes
that.

### 7. The exception in the spec `cli`

It is about a person's script in Windows PowerShell 5.1 that reads the output of `mctl hub start`. **An autostart does not touch
it:** neither the Run key nor a task has a PowerShell in between. So B-108 can leave the sentence as it is. Two ways could take
it away, and both need their own trial on Windows:

- A window program of ours can start the hub for `mctl` and pass on nothing of the caller. That is the one thing that Node
  cannot do **[T]**.
- `mctl hub start` could ask the Task Scheduler to run the task, so that the hub is a child of the system. Then `start` depends
  on a task that a checkout and a demo do not have.

### 8. Where the code would live

`apps/<client>` in [ROADMAP §3](../../../docs/ROADMAP.md#3-target-architecture) is made for this: a folder such as
`apps/xeneon-window`, which imports nothing of the monorepo and reaches the hub through `mctl` and the page. `pnpm boundaries`
needs its rule. The commands to turn the autostart on and off are new commands of `mctl`, through the `change-contract` skill.
SideCrab's code may be taken with its notice (ADR-0019, point 3). The trial was written from the documentation of Windows.

## Questions for the owner

Answer with a line such as `1A 2A 3A 4A 5B 6A 7A`. Questions 1, 3 and 5 are best answered after the trials.

**1. Which way for the window?**

| | Leads to | |
|---|------|---|
| **A** | W1: our window, compiled by the installer with the compiler of Windows. Tasks 2 to 4 as written | **Advice, if trials 2 and 3 pass** |
| B | W2: .NET 10, built in CI, downloaded by the installer. A pipeline for releases first, and a change of ADR-0016 | When C# 5 is too old for you |
| C | W3: PowerShell compiles it at each start. The least on the disk, the most that looks like an attack | Only if 3 fails and 2 passes |
| D | W4: Edge and a helper | Only if trial 1B passes cleanly, and then with open eyes: nothing promises that it stays so |
| E | Nothing now. The browser stays, and a tap takes the keyboard | If every trial fails |

**2. Which computer does it have to work on first?**

| | Leads to | |
|---|------|---|
| **A** | The private one. On the laptop, trial 0 alone says what its policy allows, when you choose to run it there. Until then the browser is the way there | **Advice** |
| B | The laptop. Then trials 0, 2 and 3 run there before question 1 is answered. Whether to run an unsigned program there is yours to judge, not mine | D-01 says so today |
| C | The private one only. D-01 changes | |

**3. What starts it at logon?**

| | Leads to | |
|---|------|---|
| **A** | The Run key of the user. Visible in Task Manager, removed with one line, no restart by Windows | **Advice, with a window program (1A or 1B)** |
| B | A task at logon. Can restart, harder to see | If trial 4a passes and you want question 5C |
| C | A shortcut in the Startup folder | No gain over A |

**4. Who turns the autostart on?**

| | Leads to | |
|---|------|---|
| **A** | You, with a command of `mctl`, once. The installer names the command and changes nothing at logon by itself. A second command turns it off and leaves nothing | **Advice** |
| B | The installer, always. ADR-0015 reads like this ("the hub starts at logon") | An update then changes what the computer does at logon, without a question |
| C | The installer asks | A question in a script that agents also run |

**5. What starts the hub again after a crash?**

| | Leads to | |
|---|------|---|
| A | Nobody. The page says it, you start it | With 1D or 1E |
| **B** | The window, after an unclean end only, three times at most | **Advice, with 1A or 1B** |
| C | The Task Scheduler. Needs 3B, and the hub in the foreground under the task | If trial 4c passes and you want it also without the Xeneon attached |

**6. The exception about Windows PowerShell 5.1 in the spec `cli`?**

| | Leads to | |
|---|------|---|
| **A** | It stays. The autostart does not meet it | **Advice for B-108** |
| B | A new item: the window program starts the hub for `mctl` too, after a trial of its own | Worth it once 1A is built |
| C | A new item: `mctl hub start` through the task | Ties `start` to the autostart |

**7. May a monitor of exactly 2560 × 720 stand in, when none has the model id of the Xeneon?**

| | Leads to | |
|---|------|---|
| **A** | No. The id, or an id that you name in the config. Otherwise no window, and a message | **Advice: "never on another screen by mistake" comes first** |
| B | Yes, if it is the only one and not the primary monitor | What SideCrab does. Works with a Xeneon whose id differs, without a setting |

## Risks / Trade-offs

- **No trial was run by its author.** → Each script says so, the first lines of each trial are cheap, and an error is pasted and
  fixed before anything is chosen.
- **A finger may not behave as the mouse does.** The documents agree for the mouse; for touch, SideCrab's word is the evidence.
  → Trials 2 and 3 log whether the window ever had the keyboard, and `-Pointer` is the second try.
- **The first compiled Windows program in a repository that CI builds on Linux.** → It imports nothing, CI compiles it on the
  Windows runner, and what only a hand can check goes to O-15.
- **A compiler that the installer starts can look like an attack to a company's tools.** → Question 2. Nothing of ours should be
  tried on that laptop before its owner has judged it.
- **The NuGet package is a dependency outside of pnpm.** → Pinned by its hash, as old as the rule of seven days asks, and three
  files of it are used.
- **Advice from documents.** Which way is best was judged from documents, source and SideCrab's experience. → The trials are
  there to overrule it.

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
- [VBScript deprecation: frequently asked questions](https://techcommunity.microsoft.com/blog/windows-itpro-blog/vbscript-deprecation-frequently-asked-questions/4581478)

**WebView2 and Edge**
- [Distribute your app and the WebView2 Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
- [Windowed vs. visual hosting](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/windowed-vs-visual-hosting)
- [Microsoft.Web.WebView2 on NuGet](https://www.nuget.org/packages/microsoft.web.webview2): .NET Framework 4.6.2 and newer. Version 1.0.4191.47 was opened here: its licence, its three DLLs and their documentation files
- [WebView2Feedback #2707](https://github.com/MicrosoftEdge/WebView2Feedback/issues/2707): the child window of another process shares the input queue of its host
- [Configure Microsoft Edge kiosk mode](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-configure-kiosk-mode)
- [Edge in kiosk mode on two monitors](https://learn.microsoft.com/en-us/answers/questions/1162281/what-is-syntax-for-command-line-to-run-edge-in-kio) (answers of users: `--app`, `--window-position`, `--user-data-dir`)

**Source code**
- Chromium, [`ui/views/win/hwnd_message_handler.cc`](https://github.com/chromium/chromium/blob/d60d6fb9630c6434df2fbcd185ea91068eb66087/ui/views/win/hwnd_message_handler.cc) at `d60d6fb`, the head of `main` on the day it was read: `OnMouseActivate`, `OnPointerActivate`
- SideCrab, [`PanelForm.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/PanelForm.cs#L220-L243), [`Displays.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/Displays.cs), [`PanelLogic.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/PanelLogic.cs#L19), [`SideCrab.Common.ps1`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/setup/SideCrab.Common.ps1#L738-L747) and [its README](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/README.md), at `d658d41`, MIT

**Others**
- [What winapi could be hooked to prevent Chrome from being activated](https://stackoverflow.com/questions/72538740/what-winapi-could-be-hooked-to-prevent-chrome-from-being-activated) (a report: the style on a Chrome window did not help)
- [Electron, BaseWindow](https://electronjs.org/docs/latest/api/base-window) and [Tauri, configuration](https://v2.tauri.app/reference/config/): `focusable`
- [Things you can do in iCUE with the Xeneon Edge](https://www.corsair.com/us/en/explorer/gamer/monitors/things-you-can-do-in-icue-with-the-xeneon-edge/) (Corsair): the iFrame widget
- [SmartScreen reputation](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation), [Smart App Control, questions](https://support.microsoft.com/en-us/topic/smart-app-control-frequently-asked-questions-285ea03d-fa88-4d56-882e-6698afdb7003), [code signing options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options) (Microsoft), and [the terms of SignPath Foundation](https://signpath.org/terms)
