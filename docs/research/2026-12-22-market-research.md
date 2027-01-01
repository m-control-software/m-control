# Market and code research for the control center

Date: 2026-12-22 · Backlog item: B-029 · Decides: D-16

This merges four research reports and two probes of the real work machine. It
keeps what changes our plan. Projects, versions and vendor rules move fast, so
re-check a source before building on it.

**Marks.** ✔ means the merging session read the cited lines or vendor page
itself. Everything else comes from the reports and is not re-checked.

## Answer

1. **Build the hub. Do not fork.** All four reports agree. Seshboard is the
   closest project (TypeScript, Windows, terminal and app sessions in one list),
   but it is a large engine by one author, has no Cursor or Grok support and is
   not made for a touch strip.
2. **Reuse small, licensed parts** (table below), each with its notice.
3. **Claude sessions come from the session registry**, `~/.claude/sessions/<pid>.json`.
   No hooks are needed. `claude agents --json` is the cross-check, not the poll.
4. **Native drivers first** for Codex and Copilot, ACP for Grok Build. Claude
   waits for D-08. This reverses the old recommendation for D-07.
5. **"Waiting" is not reliable for every agent.** Where it is not, the board says
   `unknown`. It never guesses.

## How much each report weighs

| Report | Method | Weight |
|--------|--------|--------|
| Claude Opus 5.6, all tracks | Cloned 48 projects, read our plan, pinned links | High |
| ChatGPT 6.3 Astra, track A | Cloned 57 projects, read our plan, pinned links | High; the best on data model and edge cases |
| ChatGPT 6.3 Astra, all tracks | Cloned 55 projects, read our plan, pinned links | High; the best on approval races and Windows signals |
| Perplexity, all tracks | No clones, could not open our repository, many unverified fields | Low; used only where another source agrees |

## What the probes of the work machine changed

- A managed policy (`allowManagedHooksOnly`) blocks user hooks in Claude Code.
  That is why the old hook registry was never written.
- `claude agents --json` works, but one call took 5–9 s (median) and up to 15 s.
  It cannot be a two-second poll.
- `~/.claude/sessions/` holds one `<pid>.json` per live terminal session, read in
  milliseconds, with `status`, `waitingFor`, `statusUpdatedAt`, `entrypoint` and
  `procStart`. It also holds `peerToken`, which looks like a credential.
- Looking up one process through PowerShell takes about 2.5 s.
- A logon task or Startup shortcut looks possible without admin rights.
- Second probe: Claude Code in VS Code and in the desktop app is in the registry
  too. `procStart` matches the Windows process start time exactly. A Copilot chat in
  VS Code writes the same session folder as Copilot CLI.

Under that policy, hooks registered in process by the Agent SDK still run
([docs](https://code.claude.com/docs/en/settings-reference#allowmanagedhooksonly)) ✔.
So sessions the dashboard starts are not affected. Only sessions started in a
terminal lose hooks, and with them approval from the dashboard.

## Where the reports disagree

| Question | Resolution |
|----------|------------|
| Are hooks the main source for Claude? (Perplexity: yes) | No. The registry works without them, and policy can block them. Hooks add detail and an approval channel. |
| Can Cursor's "waiting" be seen? (Claude: no; Astra: maybe) | **Open.** No documented hook marks it ([c9watch](https://github.com/minchenlee/c9watch/blob/26da69366326caa6b3965ec483993b7e0197689c/docs/accuracy-matrix.md?plain=1#L90-L91)) ✔. But the IDE database has `hasBlockingPendingActions`, which [AgentHUD reads as waiting](https://github.com/garunnir/AgentHUD/blob/7619c8f9356c57bb8bf14c2ef295919eeb070317/src/AgentHud.Core/Discovery/CursorProvider.cs#L118-L125) ✔ and says it checked against Cursor 3.27.22 on Windows. Needs our own fixture. |
| Can Grok Build's "waiting" be seen? | **1.x: likely**, through its hooks or a [`permission_prompt` phase in its event log](https://github.com/ersinkoc/phonebox/blob/2bffda436d986c6403a3bf4617dbb8de2bb92ecc/agent/PhoneBox.Agent/SessionMonitor.Grok.cs#L210-L258) ✔. **2.x: not on disk**, according to c9watch, which tested only synthetic records. |
| What does `waitingFor` say at a permission prompt? | The [docs](https://code.claude.com/docs/en/agent-view) ✔ and [ovis's measurement on 2.1.330](https://github.com/ovis-sh/ovis/blob/a4c21c4050228af7fd796a16bfc3ae61201e7be2/apps/host/agents/claude/claude-sessions.ts#L410-L414) ✔ say `permission prompt`. **Settled:** the second probe saw `permission prompt` on a session matched by PID, and `idle` after a deny. |
| Is Copilot in VS Code a gap? | Probably not any more. VS Code publishes a [local endpoint for its agent host](https://github.com/microsoft/vscode/blob/1c91914aed890a383db08033967cda600038c34a/src/vs/platform/agentHost/LOCAL_ENDPOINT.md?plain=1#L27-L37) ✔ with an [input-needed status](https://github.com/microsoft/vscode/blob/1c91914aed890a383db08033967cda600038c34a/src/vs/platform/agentHost/common/state/protocol/channels-session/state.ts#L41-L54) ✔. New chats use that host [by default, and a policy can change it](https://github.com/microsoft/vscode/blob/1c91914aed890a383db08033967cda600038c34a/src/vs/platform/agentHost/common/agentHostEnablementService.ts#L73-L91) ✔. The second probe found the endpoint in VS Code 1.148, and a simpler source: the chat also appears in Copilot's own session folder, with `permission.requested` while it waits. |

## Best source per agent

| Agent and surface | Source | Can tell | Watch out for |
|-------------------|--------|----------|---------------|
| Claude Code, terminal | Registry file, watched, plus a 2 s rescan | busy, waiting (and why), idle, gone | Undocumented format. A reused PID looks alive unless the start time is compared. `dialog open` can be a menu the user opened, so it must not alarm. |
| Claude Code, VS Code extension | Same registry, `entrypoint` is `claude-vscode` | Same | The file appeared about 14 s after the process started. A VS Code session at a prompt was not seen yet. |
| Claude Code, desktop app | Same registry | Same; one was seen waiting for permission | The first probe did not see it, probably because no session was open |
| Copilot CLI | [`inuse.<pid>.lock` and the tail of `events.jsonl`](https://github.com/estruyf/seshboard/blob/65fe01d898951ecbbb06f845d109db1fc57ea179/packages/engine/src/providers/copilot/copilotInUse.ts#L32-L98), plus hooks | working, permission, question, idle | Stale locks (6 of 7 in the probe). A long log can push the open request out of the tail. |
| Copilot, VS Code | The same session folder as Copilot CLI. To answer a prompt: the agent host endpoint over a named pipe | working, permission, idle | The endpoint's entry file holds a token that gives full control, and old entries stay behind (3 of 4). |
| Codex, terminal | [Hooks](https://github.com/openai/codex/blob/5724afb4a6b58ac06794e1cbae1ab4c633555245/codex-rs/app-server-protocol/src/protocol/v2/hook.rs#L18-L22) ✔ (14 events) and its app-server | start, prompt, permission, stop, end | A second app-server sees history, not another server's live waits. Do not parse rollout files. |
| Grok Build 1.x | `active_sessions.json`, event log, hooks | working, permission, idle | It also runs other tools' hook files |
| Grok Build 2.x, Cursor CLI | Session files, activity hooks | working, idle | Waiting is `unknown` |
| Cursor IDE | Indexed read of its database, as B-023 does | working, done, maybe waiting | More than 10 GB on the work machine; undocumented |

## Rules this gives us

1. **Keep facts apart.** Process alive, turn running, open requests and unread
   result are different facts. A finished reply is not "waiting for permission".
2. **Several requests can be open at once** in one session, so store a set, each
   with its own id. [Codex does the same](https://github.com/openai/codex/blob/5724afb4a6b58ac06794e1cbae1ab4c633555245/codex-rs/app-server/src/thread_status.rs#L441-L463) ✔.
3. **A failed read is not an empty list.** Keep the last good state, show its age,
   and never raise or clear an alert because of it.
4. **Unknown stays unknown.** Seshboard maps any status it does not know to
   ["running"](https://github.com/estruyf/seshboard/blob/65fe01d898951ecbbb06f845d109db1fc57ea179/packages/engine/src/claude/liveRegistry.ts#L7-L16) ✔. We do not.
5. **Identity is PID plus start time.** The comparison is needed only for files
   that were there before the hub started or woke up (our judgement): a file that
   appears while we watch was just written by a live process.
6. **No PowerShell in a loop or in a hook.**
7. **An approval names one exact request**, is checked again when it is sent, and
   falls back to the terminal when anything fails. Failure never means "deny".
8. **Start silently.** Old finished turns raise nothing; a wait that is still open
   does.
9. **Read only the fields we need** from other tools' files. Never copy tokens.
10. **An API route without a declared permission must fail**, as in
    [T3 Code](https://github.com/pingdotgg/t3code/blob/8e08b98af9bcba7118725e8874b7a624221f5dc8/apps/server/src/auth/RpcAuthorization.ts#L276-L285) ✔.
    Controlling an agent already means running code as the user, so `control` is
    not a weak permission.

## Parts we may reuse

MIT or Apache-2.0. Keep the notice, and record the source and commit in the file
that uses it.

| Part | Source | Licence | Item |
|------|--------|---------|------|
| Claude registry reader | [Seshboard `liveRegistry.ts`](https://github.com/estruyf/seshboard/blob/65fe01d898951ecbbb06f845d109db1fc57ea179/packages/engine/src/claude/liveRegistry.ts) ✔ (add the start-time check and `waitingFor`) | MIT | B-031, B-203 |
| Start-time check | [ovis `claude-sessions.ts`](https://github.com/ovis-sh/ovis/blob/a4c21c4050228af7fd796a16bfc3ae61201e7be2/apps/host/agents/claude/claude-sessions.ts#L443-L450) ✔ (rule only: it starts PowerShell for it) | MIT | B-031, B-203 |
| Acceptance table: working, waiting, idle, killed, reused PID, subagent | [c9watch accuracy matrix](https://github.com/minchenlee/c9watch/blob/26da69366326caa6b3965ec483993b7e0197689c/docs/accuracy-matrix.md?plain=1#L21-L28) ✔ | MIT | B-201 |
| Copilot CLI status | [Seshboard `copilotInUse.ts`](https://github.com/estruyf/seshboard/blob/65fe01d898951ecbbb06f845d109db1fc57ea179/packages/engine/src/providers/copilot/copilotInUse.ts) | MIT | B-204 |
| VS Code client, for answering prompts | [Agent Host Protocol, TypeScript client](https://github.com/microsoft/agent-host-protocol/blob/47e5e83367002182b13cbd5acb6587790edda77a/clients/typescript/README.md) | MIT | B-216 |
| Window that takes no focus on touch, and finding the Xeneon | [SideCrab `PanelForm.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/PanelForm.cs#L220-L243) ✔, [`PanelLogic.cs`](https://github.com/Dixie-sketch/Clawdeck/blob/d658d4179a3b2ef21a3a4c339d03ca41cab815f9/panel-host/SideCrab.Panel/PanelLogic.cs#L19) ✔ | MIT | B-108 |
| Toast that stays and loops, jump to the terminal tab | [claude-code-toast](https://github.com/petrosalex/claude-code-toast/tree/7ce40163bfb1fac1c5154028b946dc7ff8a265af/hooks/windows) | MIT | B-210, B-211 |
| Check an approval again before sending it | [VS Code `chatWindowNotifier.ts`](https://github.com/microsoft/vscode/blob/1c91914aed890a383db08033967cda600038c34a/src/vs/workbench/contrib/chat/browser/chatWindowNotifier.ts#L286-L340) | MIT | B-214, B-309 |
| Pairing and encrypted channel | [Seshboard `remoteNoise.ts`](https://github.com/estruyf/seshboard/blob/65fe01d898951ecbbb06f845d109db1fc57ea179/packages/protocol/src/remoteNoise.ts), `pairing.ts` (not its key storage: page code can read the key) | MIT | B-703, B-705 |

**Ideas only, copy no code:** Clawd on Desk, Kandev, KettuAI/Kettu and
claudecodeui (AGPL-3.0), Fly Island (GPL-3.0), SessionDeck (source available),
Xenon (non-commercial). Xenon has the best widget contract for agents that build
widgets: no network inside a widget, and tools to check it, read its errors and
see a picture of it.

## Best new ideas

1. "Next oldest wait" on one hardware key (Seshboard).
2. Do not disturb that ends with one summary (Seshboard).
3. A glow around the whole strip that grows with the age of the oldest question
   (SideCrab).
4. Why this badge: source, age and confidence on long press.
5. "N sessions are hidden" instead of silence (c9watch).
6. One reminder per long wait, not a stream.
7. A warning when a log format changes, before the board goes quiet
   (SessionDeck).

## Not verified

- Cursor's and Grok's waiting signals, and a Claude session in VS Code at a prompt,
  on our machines.
- Whether a third-party client is accepted by the VS Code endpoint: nobody
  connected to it.
- Anything about running these projects: nobody ran them. All timings are the
  authors' or the probe's.
- Whether the Claude Agent SDK may use a personal subscription here (D-08).
