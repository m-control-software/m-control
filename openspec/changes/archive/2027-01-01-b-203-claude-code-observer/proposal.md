# Proposal

## Why

Since B-109 the board shows the real sessions of Claude Code, from the session files alone. Those files say that no
turn runs, and never how the last one ended. So an answer that is ready looks like a session that nobody uses: "Idle".
The owner decided with B-201 that "Done, not read" appears only when a source says that the agent finished, and the
end of the log of a session says it. This item reads that end, and uses it for three more things that the session
files get wrong today.

## What Changes

- **The reader of Claude Code also looks at the end of the log of a session,** `<session id>.jsonl` under `projects`
  in the config folder. Only while the session file says `idle`, `shell` or `dialog open`, only when the log has
  changed, and only its last 256 kB.
- **From a line of a log it takes six fields, and no text:** the kind of the line, its time, three yes-or-no marks,
  and why the message stopped. No text of a message, no input or result of a tool, no name of a tool.
- **A turn that ended by itself makes "Done, not read".** The rule is one sentence: the latest message of the chat is
  one of the agent, it stopped with `end_turn`, and it is from the turn that ended last.
- **A turn that ended with an error is "Failed".**
- **`dialog open` with a call of a tool as the latest message is a wait,** whatever was read before. After a turn that
  has ended it is the owner's own menu, and changes nothing on the tile. Where the log cannot say, the rule of B-201
  stays: a dialog right after `busy` is a wait.
- **`shell` is read as `idle` when the log can be read,** and not as "Probably working" for as long as a command runs in
  the background.
- **No watcher, no `claude agents --json`, no preview, no new field in the contract, nothing stored.** The design
  says why for each.

**The owner answered on 2027-01-01:** "Done, not read" at once, also while a command still runs in the background, and no
text on a tile.

## What a user notices

| Situation | Today (B-109) | After |
|---|---|---|
| The agent has finished its answer | Idle | **Done, not read,** within one to two seconds. In about one of ten ends the tile says "Idle" for a second first |
| You stopped the turn with Esc, or denied a permission | Idle | Idle |
| The turn ended with an error: a limit, a full context, an overloaded service, a cut answer | Idle | **Failed** |
| The answer is there, and a command runs on in the background, such as a dev server | Probably working, for as long as the command runs | **Done, not read.** When the command ends and Claude starts a turn by itself: Working, then Done again |
| You stopped the turn, or it failed, and such a command runs on | Probably working, for as long as the command runs | Idle, or **Failed** |
| You open a menu (`/config`) in a session whose last turn finished or failed | Probably idle, for as long as the menu is open | **The tile stays as it was** |
| You typed `/config` while a turn ran, and the turn ends | **Probably needs an answer, lit,** until you close the menu | **Done, not read** |
| A dialog that stops a turn, as when auto mode cannot run its check | Probably needs an answer, or **"Probably idle"** when the turn was younger than a second or the hub started later | **Probably needs an answer,** but for a start of the hub while the log has no call, which a terminal on Windows can hold back |
| A menu in a session that has no finished turn: a new one, after Esc, after `/clear` | Probably idle | The same |
| `/clear` | The same tile, Idle | The same. A result that was not read goes with it |
| A permission, a question, a helper, an end | As the session file says | The same |
| You go on with an old chat (`claude --resume`, `/resume`) | Idle | Idle |
| The hub starts while an answer waits | Idle | Idle: a start is silent, as decided for B-210. A turn that had failed says "Failed" |

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `claude-sessions`: the end of the log of a session is read, with what is taken from it and what never is; `idle`,
  `shell` and `dialog open` get a second meaning when the log says how the last turn ended; the times of the last
  prompt, of the chat and of the process join the fields of a session file.
- `hub`: the trial of a version also tries a made-up log.

## Impact

- `packages/agents`: two new pure files, one more in `node/`, and the reader of the registry asks them. The model, the
  facts and the table of statuses do not change.
- `apps/hub`: two new words for the log, and a made-up log in `--check`.
- `scripts/measure-sessions.mjs`: it also says what the logs cost. With `--logs` it reads the ends of the real logs
  of the machine and prints how far their last messages are from the end, as numbers and nothing else.
- No change of `packages/contracts`, of the store, of `mctl`, of the page or of `agent-status`.
- `BACKLOG.md`, by the orchestrator: what this item no longer has (the watcher, the cross-check, the preview), and
  where the preview goes.
