# Recordings of Claude Code

Made with `scripts/record-claude-sessions.mjs` on 2026-12-31, on a private computer with Windows 11 and Claude Code 2.1.358, in an
empty folder and with made-up prompts. No situation missed a step. **Never correct a recording by hand:** record again. What was made
from one by hand says so in `madeUp` of its first line.

| File                                          | What is in it                                                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `claude-code-sessions-windows-terminal.jsonl` | The 19 situations of `--part=terminal`                                                                                           |
| `claude-code-sessions-windows-apps.jsonl`     | The two of `--part=apps`: the desktop app and VS Code. Of `desktop-app` the second try counts; the first one has the mark `redo` |

| `claude-code-sessions-windows-reused-pid.made-up.jsonl` | `forced-end` of the first file, changed by hand: the session waits for a permission, and when it is killed another program has its PID at once. Nobody can record that |

What to know when you read them:

- In the terminal file, an agent typed and pressed the keys in the place of the owner. The terminal was the classic console, not
  Windows Terminal, and in `window-closed` the window got the message that its X sends (`SC_CLOSE`), not a click.
- In `esc-in-answer` the answer was not shown while it was written, only as a whole. Esc came at about 1,500 tokens.
- After a process is gone the recorder looks at its file no more. So `forced-end` shows that the file was there when the process
  ended, and not how long it stayed.
- The session of the desktop app called one tool of an MCP server before it asked for a permission. The settings allowed that.
- The number in the name of a word that the script did not know, such as `other-1`, belongs to its own file: the last line of each
  file says what it stands for, and the two files number them differently.

## The recording of hooks

`claude-code-sessions-linux-hooks.jsonl`: the 14 situations of `--part=hooks`, made on 2027-01-02 on Linux with Claude Code 2.1.358, in
a config folder of its own and with a made-up service in the place of the API. An agent pressed the keys. What to know:

- **The times of a turn say nothing:** the made-up service answers at once. What counts is the order of the events and the changes of the
  session file, and how long after a prompt a notification comes.
- A hook is a process, so its line is 30 to 60 ms later than what it is about. An event and the change of the file for it come in either
  order.
- `auto-mode-dialog` can be made only with a service that does not pass the safety check of auto mode on. So no recording has a call
  that this check approved or blocked, and none has `PermissionDenied` or a question of an MCP server.
- **Not on Windows:** the one Windows computer that runs m-control blocks these hooks.
- There are no start times of processes, because the recorder asks for them on Windows only. The one in a session file is `T1` and so on.
