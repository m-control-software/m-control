# apps/kiosk — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. Why there is a program of our own: ADR-0020. What a user can rely on: the
specs `kiosk-window` and `autostart`.

## Rules

- **C# 5 and .NET Framework 4.8, nothing newer.** The compiler is the `csc.exe` of Windows: no `?.`, no `$""`, no `nameof`. No
  package but the WebView2 SDK, which `scripts/kiosk-sdk.ps1` fetches by its hash, and `scripts/launcher/window.js` compiles. This folder is no npm package.
- **The window never takes the keyboard.** The style `WS_EX_NOACTIVATE` does that, and the answers to `WM_MOUSEACTIVATE` and
  `WM_POINTERACTIVATE` are beside it. Nothing may call `Activate`, `Focus` or `SetForegroundWindow` on it.
- **Never conclude from a message who has the keyboard.** At the first tap `WM_ACTIVATE` and the event for a new foreground window both
  name this one, and the keyboard is still elsewhere. Ask `GetForegroundWindow`.
- **The hub comes first, and never needs the window.** `Host.cs` starts `Keeper.cs` before it looks for a screen or for WebView2. Without the SDK, the
  program is compiled with `NO_WINDOW` and without `Window.cs`, so nothing else may name a type of WebView2. CI compiles both.
- **When the hub is started is decided in `Care`** (`src/Rules.cs`), and nowhere else. It asks `mctl hub status` and reads the words for people, because a
  rollback can give it an older `mctl`. `test/kiosk.test.ts` fails when they change. `mctl hub stop` always wins, also in the pause before a start: `Keeper.cs` asks again right before it. It never ends a hub.
  A stop is over when a hub is seen running after it. Only for a hub that crashed before anybody saw it, `Care` compares when the two were: a clock can be set back.
- **At rest it does nothing:** it waits for the end of a process, and looks at the time of `hub.json` every ten seconds. Nothing may run `mctl` on a timer while all is well.
- **The program lies outside of the versions**, and `scripts/launcher/window.js` of a version makes and replaces it. It has to work with an older `mctl`.
- **No screen, no window.** The user names the screen in the config, by the id of its model. The primary screen is only for `--screen`, by hand. The Xeneon Edge is only what is taken when he names
  none, so nothing here may need it, its size or a touch screen. In doubt there is no window, and the log says why and how to name one.
- **The hub is reached through `mctl hub open --no-browser`**, which talks only to a hub that has proven itself. Never add `--demo`, and never
  show an address that `mctl` did not give.
- **The log is pasted by people:** no path, no name of a user, no title of a window or of a session, no code. `Clean` in `src/Rules.cs`
  takes out what slips through; do not count on it.
- What needs no Windows goes into `src/Screens.cs` or `src/Rules.cs`, with a test in `apps/kiosk/test/RulesTests.cs`.
- The page has the name `m-control.credential` and the field `device` in its storage, and `src/Window.cs` reads the id there for its log.
  `scripts/smoke-kiosk.mjs` fails when they change.

## Checks

- `test/kiosk.int.test.ts` compiles and runs `apps/kiosk/test/RulesTests.cs` and `KeeperTests.cs`, on Windows. An order of events for `Care` is a `Story` in the
  first one.
- `scripts/smoke-kiosk.mjs`, a step of `pnpm verify`, runs the window with the real WebView2 and taps it. Only CI runs it by itself: it types
  and taps on the real screen, through `apps/kiosk/test/Hands.cs`.
- `scripts/smoke-install.mjs` runs the installed program on the Windows of CI: the hub is started, killed, stopped, updated and rolled back under it.
- `test/install-window.int.test.ts` has the ways in which it cannot be made.
- `apps/kiosk/test/Hands.cs` is used by `scripts/smoke-front.mjs` too, for the two buttons of an open session.
- Two screens, sleep, the cable, a real finger and a logon need a person: `scripts/kiosk-try.ps1`, or an install.
