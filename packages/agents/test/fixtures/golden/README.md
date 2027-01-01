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
