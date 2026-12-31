# ADR-0020: A window for the Xeneon that takes no focus, and a hub that starts at logon

**Status:** Proposed  
**Date:** 2026-12-31  
**Deciders:** Michał + Claude  
**Tags:** windows, dashboard, installation, security

> **Nothing here is decided.** This ADR holds the options and an advice. The owner decides after the trials on a real
> Windows computer (`openspec/changes/b-108-xeneon-window-and-autostart/trials.md`). Until then no code is written for it.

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
`openspec/changes/b-108-xeneon-window-and-autostart`. This ADR repeats only what the choice needs.

## Decision

**Open. The advice, to be confirmed or overruled by the trials:**

1. **The window is a small program of our own that shows the page in WebView2 and tells Windows never to activate it.** It is
   written in C# for .NET Framework 4.8 and compiled on the machine, by the installer, with the compiler that is a part of
   Windows. Nothing compiled is downloaded or committed, so ADR-0016 holds, and nothing has to be signed because nothing travels.
2. **It finds the Xeneon by the id of its model, never by a number or a position.** When that monitor is not there, there is no
   window, on any screen.
3. **One entry in the Run key of the user starts the window, and the window starts the hub.** A program of ours can start Node
   without a console window, which no entry of the autostart can do by itself. The user turns it on with a command; the installer
   does not.
4. **The window starts the hub again after a crash**, three times at most, and never after the user has stopped it.
5. **Nothing that starts by itself ever starts or shows a demo hub.**
6. **Where a company policy refuses the program, the browser stays the way there**, with the tap that takes the keyboard. No
   way around a policy is built.

What a user can rely on, whichever way is chosen, is in the delta specs of the change: `kiosk-window` and `autostart`.

## Consequences

Of the advice. They change with the choice.

### Positive
- ✅ A tap on the Xeneon does not interrupt typing, which is half of "Done when" of B-108
- ✅ An install still needs only Node, pnpm and the checkout, and a version is still a copy of one commit
- ✅ No signing, no release pipeline, no second toolchain
- ✅ The chat box of B-3xx stays possible: the window can take the keyboard for one text box and give it back

### Negative
- ❌ A second language in the repository, in its version of 2012: the compiler of Windows knows no newer C#
- ❌ CI can compile the window on its Windows runner, but only a hand can tap it. That goes to O-15
- ❌ The installer has to replace a program while it runs, and to fetch the WebView2 SDK of Microsoft from NuGet, a source
  outside of pnpm and its rules
- ❌ Smart App Control, where it is on, blocks an unsigned program also when it was made on the machine, and has no exception
  for one program. A company policy may do the same
- ❌ A compiler that an installer starts can look like an attack to a company's security tools
- ❌ The hub then depends on the window to be started again, so a machine without the autostart has no restart

### Neutral
- ⚪ The browser engine is the one of Windows, updated by Microsoft, not by us
- ⚪ Linux and macOS get no window and no autostart from this

## Alternatives Considered

The full comparison, with sources, is in the design of the change.

### Option A: The same window in .NET 10, built in CI

**Pros:** modern C#, tests, the tools that SideCrab uses for the same job.

**Cons:** the installer downloads a program instead of building it, against ADR-0016. It needs a pipeline for releases, and
either the .NET 10 runtime installed or 141 MB instead of 28. A downloaded unsigned program gets the warning of SmartScreen. Free
signing is closed to this licence, and Microsoft's own is open to single developers in the USA and Canada only.

**Open:** the better choice once the old compiler becomes a burden.

### Option B: The same window, compiled in memory by PowerShell at each start

**Pros:** no program of ours on the disk.

**Cons:** a hidden PowerShell that compiles code and calls Windows is what antivirus programs look for, and a policy that puts
PowerShell into Constrained Language Mode refuses it entirely.

**Open:** trial 2 runs it.

### Option C: Edge in `--app` or `--kiosk` mode, with a helper that changes its window from outside

**Pros:** no engine and no window of ours.

**Cons:** the source of Chromium says that a browser window answers "activate" before it looks at the style that a helper could
set, and one report agrees. Giving the keyboard back afterwards is allowed to a helper only by luck. How Chromium treats a click
is no promise to anybody.

**Open:** trial 1 runs both. If the style works for a finger, this is the cheapest way.

### Option D: Tauri or Electron

**Pros:** a window option for exactly this.

**Cons:** Tauri is option A with Rust. Electron brings its own Chromium, 100 MB and more, to show a page that Windows can show.

**Why not tried:** each needs a toolchain installed first, and a tap would show nothing that trial 3 does not.

### Option E: The iFrame widget of iCUE

**Cons:** needs iCUE, which B-108 wants to do without, and the hub forbids every frame, on purpose.

**Why not tried:** it would need a hole in the protection of the hub first.

### Option F: Nothing. The browser stays

**Pros:** no code.

**Cons:** a tap takes the keyboard, and "Done when" of B-108 is not met.

**Open:** what is left if every trial fails.

## Open Questions

The owner answers them, with the results of the trials. The options and what each leads to are in the design of the change,
under "Questions for the owner".

1. Which way for the window?
2. Which computer does it have to work on first, and what happens where a policy refuses it?
3. What starts it at logon: the Run key, a task, or the Startup folder?
4. Who turns the autostart on: the user with a command, or the installer?
5. What starts the hub again after a crash: nobody, the window, or the Task Scheduler?
6. What becomes of the exception about Windows PowerShell 5.1 in the spec `cli`?
7. May a monitor of the same size stand in for the Xeneon?

## Related Decisions

- **Depends on:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md) (the hub starts at logon; a client
  knows only the API), [ADR-0016](0016-versioned-install-separate-from-the-checkout.md) (what an install is, and the launcher
  whose path never changes)
- **Related to:** [ADR-0009](0009-repository-topology-and-personal-work-split.md) (nothing of a client or an employer in this
  repository), [ADR-0019](0019-the-code-is-under-the-polyform-shield-licence.md) (the licence, which decides who would sign
  for us, and how code of SideCrab may be taken)
