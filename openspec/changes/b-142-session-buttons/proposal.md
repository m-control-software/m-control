# Proposal

## Why

An open session says "Answer in the terminal", and the owner still has to find that terminal among his windows. The
approved picture has two buttons for that, and B-211 left their place free. This change adds them: "Show the
terminal" and "Open the folder".

They are the first thing that a page can make the hub **start** on this computer. And the first one asks Windows for
something that Windows gives only to a program that the user has just used, which the hub never is. So most of this
change is about saying the truth: what came to the front, what did not, and why.

## What Changes

- **Two buttons in an open session:** in the right column, and in the head of the whole window. "Show the terminal"
  is named after where the session runs: "Show VS Code", "Show the Claude app".
- **Two new actions,** `POST /api/session-window` and `POST /api/session-folder`, with the scope `control`, for a
  signed-in browser on this machine. The body has the id of the session and the key. No path, no command and no name
  of a program comes from the page, and none goes back.
- **"Show the terminal" finds the window by the process of the session:** the hub knows its PID and its start time,
  and walks up its parents to the first one that has a window. Then it asks Windows to bring that window to the front,
  and **asks Windows afterwards whether it is there.** The answer is one word: `shown`, `behind`, `not-found` and so on.
- **The page says what happened in a sentence under the button.** When Windows keeps the window behind, it says so,
  and that the button in the taskbar may flash. It never says "shown" on a guess.
- **A tab of Windows Terminal and one of two windows of a program cannot be chosen.** The page says which program is in
  front, and to look for the project there.
- **"Open the folder" opens the folder of the session in the file manager of the system:** Explorer on Windows,
  `xdg-open` on Linux. The hub reads the folder from the session file at the tap, keeps it nowhere and sends it nowhere.
  It starts the program with a list of arguments, never through a shell.
- **On Windows one more hidden Windows PowerShell runs for a tap on "Show the terminal",** and ends by itself. It gets
  two numbers and answers with words from a list. It compiles nothing.
- **A probe in CI on Windows comes first.** It shows, on a real desktop after a real click, which way brings another
  window to the front. What is built follows its table ([design](design.md), decision 2).
- **A demo hub starts nothing,** and says so. On Linux "Show the terminal" says that m-control cannot do it there.
- **Not in it:** the tab of a terminal, the two ways that Windows documents for this (a program that the browser
  starts, and a permission from the window of B-108), a program for the folder that the user names in his config, and
  any trick that gets around the rule of Windows. Each is in the design, with the reason.

## What a user notices

| Situation | Today | After |
|---|---|---|
| A session in Windows Terminal, "Show the terminal" | No button | Windows Terminal comes to the front, and the page says that it cannot choose the tab. Or the page says that Windows kept it behind |
| A session in VS Code or in the desktop app | No button | The same, with the name of that program |
| A session whose window cannot be found (WSL, SSH, a terminal that another program opened) | — | "m-control found no window for this session", and why that can be |
| "Open the folder" | No button | Explorer opens the folder. On Linux the file manager does |
| A folder on a network, or one that is gone | — | A sentence that says so. Nothing is started |
| A session that has ended | — | Both buttons say that it has ended |
| The same request again (a page that repeats it) | — | Nothing is started again. The first answer comes back |
| A demo | — | "A demo starts nothing." |
| `mctl`, or a browser on another machine | — | Neither action |

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub-api`: two actions for a session, who may send them, and the words of their answers.
- `hub`: what the hub starts for a tap, that a folder never leaves it, the limits, a demo, the trial of a version,
  and the words of the log.
- `claude-sessions`: the folder of a session is read for a request and not kept; a second, short-lived helper on
  Windows that looks for a window.
- `dashboard`: the two buttons, their places, and the sentences. The rule "no button that would show the terminal"
  goes.

## Impact

- `packages/contracts`: `session-action.ts`, two routes, `CONTRACT_VERSION` 11.
- `packages/agents`: what is said to the helper and how its answer is read (pure); its script in `node/`; the folder of
  a session from its file; two methods on the sources.
- `apps/hub`: one use case for both actions, the rules for a folder (pure), the start of a program in `adapters/`,
  the demo, `check.ts`, new words for the log.
- `apps/dashboard`: the buttons and their sentences in `session/`; `Hub` gets two methods; the kitchen sink.
- `scripts/smoke-front.mjs`, new, a step of `pnpm verify` on Windows in CI: the probe, and then the hub end to end.
  `apps/kiosk/test/Hands.cs` gets a few commands for it.
- `AGENTS.md` of the hub and of `packages/agents`, `CHANGELOG.md`, `REVIEW.md`.
- No change of the store, of `mctl`, of the config, of the window of B-108, or of the statuses.
- `BACKLOG.md`, by the orchestrator: two follow-ups if the owner wants them (design, "Open questions").
