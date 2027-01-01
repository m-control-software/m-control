# Proposal

## Why

On the Xeneon, a tap in a browser takes the keyboard from the window that the owner types in (O-6), and nothing starts the hub
at logon or after a crash (B-104). B-108 has to end both, and one way to do it is the first compiled Windows program of this
repository.

## What Changes

- **A window of our own that covers one screen** (`apps/kiosk`), such as the Xeneon Edge, which a tap does not make the active one. It is on its screen or nowhere, comes back
  after sleep and unplugging, shows the real hub signed in, and says when there is none. It is a program in C#, compiled on the machine by
  the compiler of Windows. Built, and started from a checkout with `scripts/kiosk-try.ps1`.
- **The installer makes it** and replaces it with an update and a rollback. Not built yet.
- **An autostart**, which the user turns on and off with a command of `mctl`: a hub after logon without a console window and without
  administrator rights, and the window with it. The hub at logon needs no window and no second screen. It is started again after a crash. Not built yet.
- **CI taps:** a step of `pnpm verify` on Windows types into one window and taps the other.
- Nothing that starts by itself ever starts or shows a demo.

The owner chose after trials on his computer. The decision is
[ADR-0020](../../../docs/adr/0020-a-window-that-covers-one-screen-and-takes-no-keyboard.md), and the ways that were compared are in
[design.md](design.md).

**Not part of this change:** the keyboard for a chat box (B-3xx), Linux and macOS, dimming the screen (I-27).

## Capabilities

### New Capabilities

- `kiosk-window`: the dashboard in a window of its own on one named screen: what a tap does, where the window may be, and what it
  shows.
- `autostart`: what runs after logon without a step of the user, how it is turned on and off, and what it never starts.

### Modified Capabilities

None yet. Two follow with their groups of tasks: `cli`, for the commands that turn the autostart on and off, and `installation`, for the
program that lies outside of the versions.

## Impact

- **Code:** `apps/kiosk`, `scripts/kiosk-build.ps1`, `scripts/kiosk-try.ps1` and `scripts/smoke-kiosk.mjs`. Later a step of the installer and two
  commands of `mctl`. The hub and the page are not changed.
- **Dependencies:** the WebView2 SDK of Microsoft from NuGet, pinned by its hash. It is the first dependency outside of pnpm.
- **Installation:** ADR-0016 holds: the source is in the commit, and the machine compiles it.
- **CI:** the job `Windows, checks` takes about 50 s longer.
- **By hand:** two screens, sleep, the cable and a logon go to O-15.
