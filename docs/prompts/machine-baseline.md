# Prompt: m-control regression baseline (run locally, read-only)

Backlog items: B-003, and the check after every toolchain change.

Paste everything below the line into Claude Code (or Copilot CLI) on the
machine you want to check. Run it in a scratch folder, not inside a repo.
Use it on every machine that already has m-control.

- First run: leave `MODE: BASELINE`.
- After every change that touches the toolchain or the installed tools
  (dependency merges, Node, pnpm, a reinstall): change it to `MODE: COMPARE` and
  run it again.

---

MODE: BASELINE

## Task

Capture a regression baseline of my m-control setup on this machine, or
compare against the last one, without changing anything.

m-control is my CLI (`mctl`, alias `mm`). It discovers tool processes and
generates Stream Deck and MX Master 4 (Logi Options+) profiles from spec
packs. Some packs on this machine are client-local and live outside any
repo. I am about to upgrade the toolchain (Node, package manager,
dependencies) and later add a resident hub. None of that may change what
these tools produce, what the installed launchers do, or what calls into
them.

## Hard rules

1. **Read-only.** Do not install, update, uninstall, apply, generate or
   repair anything. Allowed: `mctl doctor`, `mctl list`, and `mctl run <tool>`
   only with `check=true` or a read-only action named below. Do not close or
   restart the Stream Deck app or the Logi Options+ agent.
2. **No secrets in the output.** When you read `~/.m-control/config.json` or
   any settings file, print key names and non-secret paths only. Replace the
   value of any key whose name contains `token`, `key`, `secret`, `password`,
   `pat`, `auth` or `cookie` with `<redacted>`, and redact anything that
   looks like a credential wherever it appears. Never echo environment
   variables wholesale.
3. **No client material anywhere it doesn't belong.** Do not copy pack
   contents, client repo names or client paths into any git repository. Do
   not commit anything. Write output only under
   `%USERPROFILE%\.m-control\baseline\` (or `~/.m-control/baseline/`).
4. **Counts, not contents,** for agent sessions: no session titles, prompts
   or working directories. Only per-provider counts, status and error
   reasons.
5. If a step fails, record the failure (redacted) and continue. Never "fix"
   anything.

## Steps

1. **Environment.** Hostname; OS version; `node -v` and the Node path;
   Windows PowerShell version (`$PSVersionTable`); `pwsh -v`; Python version;
   git version; Stream Deck app version; Logi Options+ version. Presence and
   version of these commands, without running anything interactive: `claude`,
   `copilot`, `codex`, `grok`, `agent`, `cursor-agent`, `cursor`. Note that
   Cursor was renamed Grok Build on 2026-11-30, so binaries and paths may have
   moved.

2. **Install.** Find `~/.m-control/` and record: `mctl.js` (size, SHA-256,
   modified time), the `mctl`/`mm` launchers and what they point to. If there is
   an `app` folder, also record `mctl --version`, `app/current.json`, the names
   of the version folders, and the SHA-256 of `app/launch.js` and of
   `apps/mctl/dist/bundle/index.js` in the current version. `mctl.js` is a small
   launcher then; without an `app` folder it is the whole program. Find the
   checkouts of `m-control` and `m-control-personal` (ask me only if you
   can't find them) and record for each: path, `git rev-parse HEAD`, branch,
   and the number of uncommitted changes.

3. **Config shape (redacted).** `configVersion`, `paths.toolsRoots`,
   `runtimes`, `timeouts`, and per tool section its key names. For every
   `packDirs` entry, say whether it is inside a checkout of `m-control`,
   inside `m-control-personal`, or **local** (client or other).

4. **Pack inventory.** For each pack directory: the list of `*.deck.json`,
   `*.logi.json`, `scripts/` and `icons/` files with SHA-256. Then search the
   spec files and scripts for `mctl`, `mm `, `.m-control`, `node ` and
   absolute paths, and list each **dependent** as `file:line` plus the
   matched command only (for example a Stream Deck key that runs
   `mm run …`). These are the things a path or CLI change could break.

5. **Tools.** `mctl list` output. For every tools root outside the
   `m-control` checkout, list its tool ids and runtimes.

6. **Health.** Full `mctl doctor` output.

7. **Dry runs.**
   `mctl run stream-deck check=true --json` and
   `mctl run logi-options check=true --json`.
   Save the raw NDJSON (redacted) and summarise: profiles, pages and keys
   found, what would change, warnings, errors. If a dry run already reports
   changes, that is pre-existing drift; record it as such.
   From the stream-deck result, copy `buildHash` and every entry of
   `pageHashes` into the report in full. They are content hashes, not
   credentials: do not redact them. If the result has no such fields, the
   installed m-control is older than they are; say so.

8. **chrome-bridge.** `mctl run chrome-bridge action=install check=true --json`.
   Record whether the native messaging host is registered and which `mctl.js`,
   host script or launcher, and Node it points to, `extensionDir`, the registry value under
   `HKCU\Software\Google\Chrome\NativeMessagingHosts\`, and whether that
   target exists.

9. **Agent hooks.** In `~/.claude/settings.json`, and in every other Claude
   config directory you can find (for example a second profile set through
   `CLAUDE_CONFIG_DIR`), list the hook entries whose command mentions
   `claude-session-hook.js`, `agent-status` or `m-control`: the event names,
   the command path, and whether that path exists. For a command that runs
   `app/launch.js`, also check that the file it names exists in the current
   version. Do the same for
   `~/.cursor/hooks.json`, `~/.grok/hooks/*.json` and
   `~/.copilot/hooks/*.json`. Record whether
   `~/.m-control/state/claude-sessions.json` exists and its entry count.

10. **agent-status.** `mctl run agent-status --json debug=true`. Per provider
    record only: ran, skipped or failed; the reason; counts by status.
    Record explicitly which directory the `cursor-ide` provider tried and
    whether it still finds anything after the Grok Build rename.

11. **Report.** Write
    `baseline/<yyyy-MM-dd>-<hostname>-<mode>.md`, with the raw outputs in
    `baseline/<yyyy-MM-dd>-<hostname>-<mode>/`. The header holds the mode,
    timestamp, the m-control commit (from `mctl --version` when there is an
    `app` folder, else from the checkout) and the `mctl.js` hash.

## COMPARE mode only

Load the newest `BASELINE` report for this hostname. If its folder has a
`_scripts` folder, collect the data with those same scripts, so that the two runs
are comparable. Compare section by section. Report each section as **identical**, **changed** (with the
difference) or **new failure**. Treat these as regressions:

- a change in the dry runs' "would change" results or their warnings and
  errors;
- a pack file hash that changed when I did not edit that pack;
- a stream-deck `buildHash` or `pageHashes` entry that changed, appeared or
  disappeared when I did not edit a pack (step 4 shows whether I did). Name the
  pages. If only `buildHash` changed, say that it is the bundle manifest or a
  script launcher. An app that moved, for example into a new version folder,
  also changes the hash of each page that uses it, with no pack edited: name
  that as a possible cause. If the baseline has no hashes, record today's and
  report only these hashes as **not comparable**, not as a regression. Still
  compare everything else in the dry runs;
- a dependent command that no longer resolves;
- a hook path that no longer exists;
- a chrome-bridge target that moved or disappeared;
- a `doctor` line that went from ok to FAIL;
- an agent-status provider that went from ran to failed;
- `mctl run` exiting 0 although the run ended with an error event. (Baselines
  from before 2026-12-22 recorded 0 there; non-zero is now correct.)

Expected differences, such as a new Node version, a new `mctl.js` hash, a new
version folder or a new commit, are listed but not counted as regressions.

When the baseline has no `app` folder and today there is one, m-control moved to
installed versions (ADR-0016). Then these are expected too: `mctl.js` is a small
launcher; `doctor` starts with an "Installation" section; its tools root is in
`app/<version>/tools`; the entry of the m-control checkout is gone from
`paths.toolsRoots`, and only that one; a chrome-bridge target or a hook that
pointed into the checkout now names `app/launch.js`. A target that still points
into a checkout of `m-control` is worth a line in the report: it needs one more
setup step.

## Finish

Print at most 15 lines: the report path, then the regressions (or "none"),
then anything that already looked broken in this baseline (for example the
`cursor-ide` provider after the rename). Ask me nothing else.
