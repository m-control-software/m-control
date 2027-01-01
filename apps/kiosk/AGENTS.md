# apps/kiosk — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. Why there is a window of our own: ADR-0020. What a user can rely on: the
spec `kiosk-window`.

## Rules

- **C# 5 and .NET Framework 4.8, nothing newer.** The compiler is the `csc.exe` of Windows: no `?.`, no `$""`, no `nameof`. No
  package but the WebView2 SDK, which `scripts/kiosk-build.ps1` fetches by its hash. This folder is no npm package.
- **The window never takes the keyboard.** The style `WS_EX_NOACTIVATE` does that, and the answers to `WM_MOUSEACTIVATE` and
  `WM_POINTERACTIVATE` are beside it. Nothing may call `Activate`, `Focus` or `SetForegroundWindow` on it.
- **Never conclude from a message who has the keyboard.** At the first tap `WM_ACTIVATE` and the event for a new foreground window both
  name this one, and the keyboard is still elsewhere. Ask `GetForegroundWindow`.
- **No screen, no window.** The user names the screen, by the id of its model or its name. The Xeneon Edge is only what is taken when he names
  none, so nothing here may need it, its size or a touch screen. In doubt there is no window, and the log says why and how to name one.
- **The hub is reached through `mctl hub open --no-browser`**, which talks only to a hub that has proven itself. Never add `--demo`, and never
  show an address that `mctl` did not give.
- **The log is pasted by people:** no path, no name of a user, no title of a window or of a session, no code. `Clean` in `src/Rules.cs`
  takes out what slips through; do not count on it.
- What needs no Windows goes into `src/Screens.cs` or `src/Rules.cs`, with a test in `apps/kiosk/test/RulesTests.cs`.
- The page has the name `m-control.credential` and the field `device` in its storage, and `src/Window.cs` reads the id there for its log.
  `scripts/smoke-kiosk.mjs` fails when they change.

## Checks

- `test/kiosk.int.test.ts` compiles and runs `apps/kiosk/test/RulesTests.cs`, on Windows.
- `scripts/smoke-kiosk.mjs`, a step of `pnpm verify`, runs the window with the real WebView2 and taps it. Only CI runs it by itself: it types
  and taps on the real screen, through `apps/kiosk/test/Hands.cs`.
- Two screens, sleep, the cable and a real finger need a person: `scripts/kiosk-try.ps1`.
