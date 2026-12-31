# Proposal

## Why

On the Xeneon, a tap in a browser takes the keyboard from the window that the owner types in (O-6), and nothing starts the hub
at logon or after a crash (B-104). B-108 has to end both, and one way to do it is the first compiled Windows program of this
repository: too much to choose without seeing it on the real screen.

## What Changes

**Nothing in the product yet.** This change is a proposal with trials, and the owner chooses.

- **The ways side by side** in [design.md](design.md): a window of our own with WebView2, in three ways to build and run it; the
  Edge of Windows with a helper; Tauri and Electron; the widget of iCUE. For each: what a tap does, who builds and signs it, how
  an install gets it, what the guards of Windows say, what it costs.
- **Five trials** for a Windows computer, in [trials.md](trials.md), with their scripts in `trials/`. Two of them are enough to
  choose, in about 20 minutes. All are deleted after the decision, with `test/trials-b108.int.test.ts`, which runs in CI what
  needs no Xeneon.
- **[ADR-0020](../../../docs/adr/0020-a-window-for-the-xeneon-that-takes-no-focus-and-a-hub-that-s.md)**, `Proposed`, with the
  options and an advice.
- **Two questions for the owner** in design.md, and a list of what we take without asking, because it can be changed later.
- **What a user can rely on, whichever way is chosen**, as two new specs.

**After the choice**, the tasks build: a window on the Xeneon that a tap does not make the active one, placed again after sleep
and unplugging and never on another screen; a hub that runs after logon without a console window and without administrator
rights; and what starts it again after a crash, if anything. Nothing that starts by itself ever starts or shows a demo.

**Not part of this change:** the keyboard for a chat box (B-3xx), Linux and macOS, dimming the screen (I-27).

## Capabilities

### New Capabilities

- `kiosk-window`: the dashboard in a window of its own on one named screen: what a tap does, where the window may be, and what it
  shows.
- `autostart`: what runs after logon without a step of the user, how it is turned on and off, and what it never starts.

### Modified Capabilities

None yet. The commands that turn the autostart on and off change `cli`, and a way that changes how the hub is started can
take the exception about Windows PowerShell 5.1 out of it. Both wait for the choice, and get their deltas
then.

## Impact

- **Code:** none now. After the choice, with the advised way: a new folder under `apps/` with one C# program, a step of the
  installer that compiles and replaces it, two commands of `mctl`, and a rule in `pnpm boundaries`.
- **Dependencies:** with the advised way, the WebView2 SDK of Microsoft from NuGet, pinned by its hash. It is the first
  dependency outside of pnpm.
- **Installation:** ADR-0016 holds with the advised way, and changes with a way that downloads a built program.
- **CI:** the Windows job would compile the window. Its time is measured when it exists.
- **By hand:** what a tap does cannot be tested by CI. It goes to O-15.
