# ADR-0020: A window that covers one screen and takes no keyboard, and a hub that starts at logon

**Status:** Accepted  
**Date:** 2026-12-31, accepted 2027-01-01  
**Deciders:** Michał + Claude  
**Tags:** windows, dashboard, installation, security

## Context

The dashboard is a page that the hub serves ([ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)). On the
Xeneon Edge, an ordinary touch monitor for Windows, a tap in a browser takes the keyboard from the window that the owner types
in (O-6, 2026-12-31). So a browser is not enough there, and B-108 needs a window that never becomes the active one.

Such a window would be **the first compiled Windows program of this repository.** That is hard to reverse in three ways:

- **Who builds it.** An install is a copy of one commit that the installer builds on the machine
  ([ADR-0016](0016-versioned-install-separate-from-the-checkout.md)). A program that CI builds and the installer downloads
  breaks that rule.
- **Who trusts it.** Nobody signs it. One of the two computers is a company laptop without administrator rights, where an
  antivirus may look at unsigned programs and scripts.
- **What runs at logon.** ADR-0015 says that the hub starts at logon. Since B-104 nothing starts it, and nothing starts it again
  after a crash. Whatever does becomes a thing that runs on every logon, on every machine that has m-control.

The findings, their sources and how sure each one is are in the design of the change
`b-108-xeneon-window-and-autostart` in `openspec/changes/`. This ADR repeats only what the choice needs.

### What the trials showed

The owner ran them on 2027-01-01 on the company laptop, with the Xeneon and without administrator rights:

- A program that was compiled there and that nobody has signed ran. AppLocker was in audit mode, Smart App Control was off, and no
  antivirus said a word. No console window appeared when the program started the hub.
- Letters went on arriving in Notepad after a tap. A tap pressed what it hit, and a finger scrolled.
- The window covered the taskbar, was there after Win+L, and was back within 3 seconds after the cable was pulled and plugged in.

The log of the trial said once in each run that the window had the keyboard. **That was a false alarm.** A test that taps in CI on
Windows, with the real WebView2, while letters are typed into another window, found the cause: at the first tap Windows tells the window
that it is active (`WM_ACTIVATE`, and the event for a new foreground window), because it is now the active one *of its own thread*. The
window with the keyboard stays the other one. The same test shows what does the work:

| What the window tells Windows | Letters that arrived after a tap |
|---|---|
| The style `WS_EX_NOACTIVATE`, and "do not activate" as the answer to each question | 418 of 418, and 338 of 338 with the mouse |
| The style alone | 408 of 408 |
| The answers alone | 78 of 443 |
| Nothing | 76 of 416 |

## Decision

On 2027-01-01 the owner chose **a window of our own that the installer compiles (1A)**, and that it has to work **on the company laptop
first (2B)**, because the Xeneon is mostly there (D-01). The rest of the advice stands as it was proposed.

He added the same day: **the Xeneon is an example, never a condition.** It can be another screen in a year, or none.

1. **The window is a small program of our own that shows the page in WebView2 and tells Windows never to activate it.** It is
   written in C# for .NET Framework 4.8 and compiled on the machine, by the installer, with the compiler that is a part of
   Windows. Nothing compiled is downloaded or committed, so ADR-0016 holds, and nothing has to be signed because nothing travels.
2. **It covers the screen that the user names**, by the id of its model or its name, never by a position. When he names none it looks for a
   Xeneon Edge. When that screen is not there, there is no window, on any screen.
3. **One entry in the Run key of the user starts that program, and the program starts the hub.** It can start Node
   without a console window, which no entry of the autostart can do by itself. **The hub at logon does not depend on the window:** without a
   screen for it, or without WebView2, the hub runs all the same, and the page is used in a browser or as an app.
   The user turns the autostart on with a command; the installer does not.
4. **The program starts the hub again after a crash**, also when it shows no window, three times at most, and never after the user has stopped it.
5. **Nothing that starts by itself ever starts or shows a demo hub.**
6. **Where a company policy refuses the program, the browser stays the way there**, with the tap that takes the keyboard. No
   way around a policy is built.
7. **Whether the window has the keyboard is asked of Windows (`GetForegroundWindow`), never concluded from a message.** If it ever has it,
   the window that had it before gets it back at once, and the log says so.
8. **CI taps.** A step of `pnpm verify` on Windows compiles the window, taps it while letters are typed elsewhere, and fails for one letter
   that is missing.

> **Note, 2027-01-01 (B-108, part 2):** built as decided, with these choices. The config takes the id of a model and no name of a screen, and a screen of the config
> is not covered while it is the primary one. Somebody who wants no window gets the same program compiled without it, so nobody has to download the SDK to
> have the hub at logon. The entry has no Node in it: the program looks for the one that installed m-control first, and then in the PATH. The count of three starts
> begins anew when somebody else has started the hub. The window is closed with a finger that stays in its corner.

**What this window is not for.** In a zone of a normal monitor (FancyZones), or to look at now and then, the way is the page as an app of Edge
or Chrome, which has a manifest since B-124. This window has no title bar, is in no taskbar and lies on top of everything. B-141 has that
side.

What a user can rely on is in the delta specs of the change: `kiosk-window` and `autostart`.

## Consequences

### Positive
- ✅ A tap on a screen beside the work, such as the Xeneon, does not interrupt typing, which is half of "Done when" of B-108
- ✅ An install still needs only Node, pnpm and the checkout, and a version is still a copy of one commit
- ✅ No signing, no release pipeline, no second toolchain
- ✅ The chat box of B-3xx stays possible: the window can take the keyboard for one text box and give it back

### Negative
- ❌ A second language in the repository, in its version of 2012: the compiler of Windows knows no newer C#
- ❌ Two screens, sleep, a cable and a logon need a hand on a real computer. That goes to O-15
- ❌ The Windows job of CI takes about a minute longer
- ❌ The installer has to replace a program while it runs, and to fetch the WebView2 SDK of Microsoft from NuGet, a source
  outside of pnpm and its rules
- ❌ Smart App Control, where it is on, blocks an unsigned program also when it was made on the machine, and has no exception
  for one program. A company policy may do the same
- ❌ A compiler that an installer starts can look like an attack to a company's security tools
- ❌ The hub then depends on that program to be started again, so a machine without the autostart has no restart

### Neutral
- ⚪ The browser engine is the one of Windows, updated by Microsoft, not by us
- ⚪ Linux and macOS get no window and no autostart from this

## Alternatives Considered

The full comparison, with sources and with more ways that were ruled out, is in the design of the change. The number behind a
way is its answer to question 1 there.

### The same window in .NET 10, built in CI (1B)

**Pros:** modern C#, tests, the tools that SideCrab uses for the same job.

**Cons:** the installer downloads a program instead of building it, against ADR-0016. It needs a pipeline for releases, and
either the .NET 10 runtime installed or 141 MB instead of 28. A downloaded unsigned program gets the warning of SmartScreen. Free
signing is closed to this licence, and Microsoft's own is open to single developers in the USA and Canada only.

**Why not chosen:** nothing in the trials asked for it. It is the better choice once the old compiler becomes a burden.

### The same window, compiled in memory by PowerShell at each start (1C)

**Pros:** no program of ours on the disk.

**Cons:** a hidden PowerShell that compiles code and calls Windows is what antivirus programs look for, and a policy that puts
PowerShell into Constrained Language Mode refuses it entirely.

**Why not chosen:** it was the way out if Windows had blocked a program of ours. It did not.

### Edge in `--app` or `--kiosk` mode, with a helper that changes its window from outside (1D)

**Pros:** no engine and no window of ours.

**Cons:** the source of Chromium says that a browser window answers "activate" before it looks at the style that a helper could
set, and one report agrees. Giving the keyboard back afterwards is allowed to a helper only by luck. How Chromium treats a click
is no promise to anybody.

**Why not chosen:** a window of our own works, so there is no reason to rely on what Chromium promises to nobody. Not tried.

### Tauri or Electron

**Pros:** a window option for exactly this.

**Cons:** Tauri is the window built in CI, with Rust. Electron brings its own Chromium, 100 MB and more, to show a page that Windows can show.

**Why not tried:** each needs a toolchain installed first, and a tap would show nothing that trial 1 does not.

### The iFrame widget of iCUE

**Cons:** needs iCUE, which B-108 wants to do without, and the hub forbids every frame, on purpose.

**Why not tried:** it would need a hole in the protection of the hub first.

### Nothing. The browser stays (1E)

**Pros:** no code.

**Cons:** a tap takes the keyboard, and "Done when" of B-108 is not met.

**Why not chosen:** it stays the way for a computer whose policy refuses the program.

## Related Decisions

- **Depends on:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md) (the hub starts at logon; a client
  knows only the API), [ADR-0016](0016-versioned-install-separate-from-the-checkout.md) (what an install is, and the launcher
  whose path never changes)
- **Related to:** [ADR-0009](0009-repository-topology-and-personal-work-split.md) (nothing of a client or an employer in this
  repository), [ADR-0019](0019-the-code-is-under-the-polyform-shield-licence.md) (the licence, which decides who would sign
  for us, and how code of SideCrab may be taken)
