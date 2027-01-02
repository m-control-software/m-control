# Proposal

## Why

An open session says "Answer in the terminal", and the owner still has to find that terminal among his windows. The
approved picture has two buttons for that, and B-211 left their place free. This change adds them: "Show the
terminal" and "Open the folder".

They are the first thing that a page can make the hub **start** on this computer. And both ask Windows for something
that it gives only to a program that the user has just used, which the hub never is. A probe in CI on Windows showed
what works and what only flashes ([design](design.md), "What the probe said").

## What Changes

- **Two buttons in an open session:** in the right column, and in the head of the whole window. "Show the terminal"
  is named after where the session runs: "Show VS Code", "Show the Claude app".
- **Two new actions,** `POST /api/session-window` and `POST /api/session-folder`, with the scope `control`, for a
  signed-in browser on this machine. The body has the id of the session and the key. No path, no command and no name
  of a program comes from the page, and none goes back.
- **"Show the terminal" finds the window by the process of the session:** the hub knows its PID and its start time,
  and walks up its parents to the first one that has a window.
- **The window is brought to the front with one documented call of Windows, the window pattern of UI Automation.**
  The library of Microsoft behind that call sends one reserved key (0xB9), inside our own PowerShell. No line of
  m-control sends a key, and a security product sees our process do it. Every plain request only flashed the taskbar in the probe. The owner can say no: open question.
- **Then the hub asks Windows which window has the focus,** and answers `shown` or `behind`. The page says that in a
  sentence, and never "in front" on a guess.
- **A tab of Windows Terminal cannot be chosen, and of two windows of a program the one that was used last comes.**
  The page says so, and names the project to look for.
- **"Open the folder" opens the folder of the session in Explorer, in front.** The hub reads the folder from the
  session file at the tap, keeps it nowhere and sends it nowhere. Only a folder on a fixed disk of this computer is
  opened, and never a file: Explorer would run it.
- **On Windows one more hidden Windows PowerShell runs for each tap,** and ends by itself. It gets two numbers or a
  folder on its input, and answers with words from a list. It compiles nothing.
- **A demo hub starts nothing,** and says so. **On Linux both buttons say that this is for Windows.**
- **Not in it:** the tab of a terminal, the exact window of two, a program for the folder that the user names in his
  config, opening a folder on Linux, and the ways without a key: the window program of B-108 after a tap in it, and
  an address scheme for browsers. Each is in the design.

## What a user notices

| Situation | Today | After |
|---|---|---|
| A session in Windows Terminal, "Show the terminal" | No button | Windows Terminal comes to the front, and the page says that it cannot choose the tab |
| A session in VS Code or in the desktop app | No button | The same, with the name of that program |
| A session whose window cannot be found (WSL, SSH, a terminal that Windows opened for a program) | — | "m-control found no window for this session", and what helps |
| Windows keeps the window behind all the same | — | The page says so, and that the taskbar flashes |
| "Open the folder" | No button | Explorer opens the folder, in front |
| A folder on a network, or one that is gone | — | A sentence that says so. Nothing is started |
| A session that has ended | — | Both buttons are disabled |
| The same request again (a page that repeats it) | — | Nothing is started again. The first answer comes back |
| A demo | — | "A demo starts nothing." |
| `mctl`, or a browser on another machine | — | Neither action |

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub-api`: two actions for a session, who may send them, and the words of their answers.
- `hub`: how the hub finds and shows a window, what it asks of the system and what it does not do itself, that a
  folder never leaves it, the limits, a demo, the trial of a version, and the words of the log.
- `claude-sessions`: the folder of a session is read for a request and not kept; a second, short-lived helper on
  Windows.
- `dashboard`: the two buttons, their places, and the sentences. The rule "no button that would show the terminal"
  goes.

## Impact

- `packages/contracts`: `session-action.ts`, two routes, `CONTRACT_VERSION` one up.
- `packages/agents`: what is said to the helper and how its answer is read (pure); its two scripts in `node/`; the
  folder of a session from its file; two methods on the sources.
- `apps/hub`: one use case for both actions, the demo, `check.ts`, new words for the log.
- `apps/dashboard`: the buttons and their sentences in `session/`; `Hub` gets two methods; the kitchen sink.
- `scripts/smoke-front.mjs`, new, a step of `pnpm verify` on Windows in CI, about 20 s.
  `apps/kiosk/test/Hands.cs` gets one command for it.
- `probe/` and `.github/workflows/b142-probe.yml`, which are on the branch for the probe, are removed.
- `AGENTS.md` of the hub and of `packages/agents`, `CHANGELOG.md`, `REVIEW.md`.
- No change of the store, of `mctl`, of the config, of the window of B-108, or of the statuses.
- `BACKLOG.md`, by the orchestrator: one follow-up ([design](design.md), "The follow-up, for the backlog").
