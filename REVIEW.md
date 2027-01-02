# Review guide

What to look for when reviewing a change to m-control — for human reviewers
and review bots alike. Everything mechanical (types, lint, formatting,
PowerShell 5.1 syntax, protocol conformance, manifest validity, docs links,
tool layout) is already enforced by `pnpm verify`, which CI runs; don't spend
review on it. Flag these instead:

## Contracts

- A change to `ToolManifest`, `MControlConfig`, Tool Protocol v1 or the CLI
  surface that is breaking but has no `manifestVersion`/`configVersion` bump
  and migration note (`AGENTS.md` → "Contracts").
- A behaviour change without an archived OpenSpec change, a matching spec in
  `openspec/specs/` and a `CHANGELOG.md` entry. A fix back to what a spec already says
  needs only the entry.
- `packages/contracts/schemas/contracts.schema.json` changes in more than a text, and the
  number in its `$id` is the one that `main` has: somebody used `--same-version` wrongly.
- A shape there that means something else than before, with the same version. No check
  can see that.
- A new public route of the hub, a cookie, a credential in an address, or an `Access-Control-…` header:
  each of them opens the hub to somebody. The reasons are in ADR-0015, note of B-114.
- A connection to the hub that does not go through `decide()`, such as a WebSocket, or facts for it
  that do not have every `Host` line.
- Something about a session or a device that reaches a client without `viewOf()`, also only a count of
  what was left out.
- A change of `devices.json` that an older hub cannot read, or that loses what a newer one wrote.
- A change of the layout of the store (`apps/hub/src/adapters/store/migrations.ts`) without `onlyAdds`: its proposal has to say
  what a user does after a rollback. Or one that is on `main` already and was edited.
- An action whose answer, or the message of its `Refused`, has a title, a branch, a text or a credential: it is kept for a day.
- Something new in the store that is a title, a branch, a text of the user, a credential or made from one.
- A new event on a list such as `packages/agents/src/claude-events.ts`: has somebody seen in a recording what it means? One that may add a wait has to come only when a
  person is waited for. None may end a wait: it can be about another request of the same session.
- A field of a payload that `apps/hook/report.js` sends besides the three words, or anything that it prints, writes or starts.
- Something new that `mctl` writes into a file of an agent, or another way to write it than `foreign-file.ts`: is there a copy, what is left after a kill, and is everything that is not ours the same.
- A new word of `mctl hub hooks` that says more about a policy than was seen, or anything of a settings file in its output.
- A source in `packages/agents` that has more than one file read open at a time, or that reads a foreign database, the whole of a file
  of unknown size or a path that is not on a local disk outside of a child process: one that hangs stops all the others.
- A reader of an agent's files that opens a file by another name than the listed pattern, takes a whole object over instead of
  single fields, or passes on an error of a file or of a parse: those files hold credentials.
- Code that takes more from a log of Claude Code than the six things in `packages/agents/AGENTS.md`, or hands on a text of one: it
  is all that the user and the agent said to each other.
- A new field that leaves a log for an open session, or a new entry of a conversation: what it can hold of a client, and whether anybody
  needs to see it. What a tool gave and what the agent thought never leaves.
- A text of a conversation anywhere but in the answer to a browser that asked for it, and in `session/message.ts` of the page: a field
  that keeps it, a log, an error, a message of the stream, an address, the title of the tab.
- An open session that says more than is known: which call waits, that a command passed, how long it took.
- A change that lets the log of a session take a wait away, without a test that has a dialog in it that stops a turn.
- A line in the log of the hub about a session with anything but words from a list, numbers and a PID.
- Something new that the hub starts on the computer because a page asked for it: who can ask, what of the request gets into it, whether a file or a
  path of a network can be started, and what ends it when it hangs. A path, a command or a program never comes from the page.
- The folder of a session anywhere but on its way from the session file to the helper that opens it: in an answer, a log, an error, a field of a class, or on a
  command line of m-control.
- A word of the hub that says more than the system did, such as `shown` for a window that was not compared with the one that has the focus.
- A key, an input or an attached thread that m-control itself uses to get a window to the front, or C# that PowerShell compiles for it.
- The label or the path of a profile in a log, an error, a notice, the audit or the output of `mctl doctor`: a label can be the name
  of a client, and a path has the name of the user.
- A test or a script that starts a hub and does not take `CLAUDE_CONFIG_DIR` away: it reads the sessions of whoever runs it.
- A cast such as `(globalThis as any)` in `packages/contracts` or `packages/tokens`: it
  gets past everything that keeps Node out of the browser.
- A tool-specific type or key added to core (config is an open schema).
- A tool reading a config key its manifest doesn't declare — it is always
  `undefined` at run time.

## Tools

- Anything that changes live state (files outside the tool's output, device
  configuration, remote systems) without a dry run (`check=true`), a backup,
  verification after writing, and a declared budget it fits
  (`docs/architecture/constraints.md` §4).
- An `error` with the wrong `recoverable`: `true` means the user can fix it
  (config, input, credentials, network), `false` means a bug.
- A new error `code` for something an existing code already names; codes are
  stable and scripts match on them.
- Options read from argv (`--flag`) instead of `input` (`key=value`), or a
  string flag read as truthy (`"false"`).
- Secrets in `input`, `log` events, results or error messages.

## Core and CLI

- `console.*`, `process.exit` or `process.argv` in `packages/core`.
- A raw `Error`, an empty `catch`, or an error message that doesn't say what
  to do next.
- A hard-coded path, or anything that works on Linux only (Windows is the
  primary platform).
- Synchronous I/O on large or unbounded data (small startup reads of config
  and manifests are fine).
- `any` without a comment saying why.

## Data and docs

- Personal or client material (names, packs, paths, profile exports, palette
  or page names) committed to the repo; it belongs in config-pointed
  directories (ADR-0009).
- A rule restated in a second doc instead of linked: restated rules go stale.
- A decision that is hard to reverse, made without an ADR.

- A name in the data of a commit (`git log --format='%an %cn %B'`). `pnpm commits` finds only addresses there.
- A new line in `EXCEPTIONS` of `scripts/leaks-rules.mjs` whose reason does not say why the text belongs to nobody.
- A new address in `scripts/commits-rules.mjs` that a person or a company reads, or an exception there for a commit that is
  not in `main` yet: that one can still be corrected.

## A recording of an agent

Somebody who did not write the script reads it before it is committed, because a push cannot be taken back.

- `pnpm leaks` passes with the file in its place. Do that first.
- The last line, first: `words` and `names` have every text that the owner let through. Each has to be a word or a name of
  a field that a program would have, and none of a person, a client, a project, a folder or a machine.
- Every other line has only stand-ins, numbers and words of the lists. Read some of each kind.
- A change of `WORDS`, of `DROPPED` or of a rule in `scripts/record-claude-sessions.mjs`: what is on the list gets into a
  public file without a question. The names that are never kept, and why, are written next to the list.

## Tests

- A behaviour change without a test that would have failed before it.
- A test that touches real user state, the network, or the machine's real
  config instead of a temp directory.
- A Windows-only test with no platform-independent counterpart for the logic
  that doesn't need Windows.
