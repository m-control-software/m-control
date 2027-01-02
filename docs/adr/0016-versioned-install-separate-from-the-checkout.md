# ADR-0016: Install versions next to each other, separate from the checkout

**Status:** Accepted  
**Date:** 2026-12-25  
**Deciders:** Michał + Claude  
**Tags:** distribution, installation, discovery

## Context

The installers copied one file, `~/.m-control/mctl.js`, and registered the checkout's `tools/` in the
config ([ADR-0004](0004-cli-distribution-strategy.md),
[ADR-0007](0007-config-driven-tool-discovery.md)). So the installed CLI ran the tools of whatever branch
was checked out. The Claude hooks, the native messaging host and the folder of the Chrome extension
pointed into the checkout too. Switching a branch, or an agent editing a file, changed the tools in use.

A hub that runs all day ([ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)) makes
this worse. It also needs the CLI, the tools, the hub and the dashboard installed side by side. This
decides D-12.

## Decision

**An install is a complete copy of one commit, in a folder of its own. A small file names the current
one. Everything outside points at launchers whose path never changes.**

```
~/.m-control/
  mctl.js, mctl.cmd, mm.cmd      launchers (mctl and mm in ~/.local/bin on Linux and macOS)
  config.json, state/, …         belong to no version
  chrome-bridge/extension/       the folder that Chrome loads
  app/
    current.json                 { formatVersion, current, previous }
    launch.js                    runs a file of the current version
    0.3.0-1a2b3c4/               install.json, after-switch.js, apps/mctl/dist/bundle/, tools/
```

> **Note, 2026-12-29 (B-116):** a version has a hub too, in `apps/hub/dist/bundle/`. Before the switch
> the installer tries it with `--check`, which opens no port and touches no file. After the switch,
> `after-switch.js` replaces a hub of another version, also one that hangs, and starts none when none
> runs. Only a rollback to a version without a hub (v0.4.0) is handled in `launch.js`: no other code
> that runs then knows the hub. Nothing watches `current.json`, and nothing remembers that a hub ran.
> A new hub that passes `--check` and still does not start leaves the new version current. That is
> decided for now, and B-115 looks at it again. The reasons are in the archived change
> `b-116-installed-hub`.

> **Note, 2026-12-29 (B-119):** the question of B-116 is settled. The hub has a store now, `hub.db`, that belongs to no
> version ([ADR-0018](0018-the-hub-keeps-its-data-in-one-sqlite-file-with-node-sqlite.md)). A new hub that cannot change its
> layout leaves it as it was and does not start. The new version stays current, the message says why and how to go back,
> and the installer undoes nothing. After a rollback the older hub goes on with the store as long as the newer one only
> added to it, and what the newer one wrote stays. `--check` tries the store in memory, never the real one.

> **Note, 2027-01-01 (B-108):** one program belongs to no version: `window/m-control-window.exe`, which Windows can start at logon and which needs a path
> that never changes ([ADR-0020](0020-a-window-that-covers-one-screen-and-takes-no-keyboard.md)). A version has its sources, and its `after-switch.js`
> compiles them, so a rollback needs no download. The same sources are not compiled again. It is made next to the old one and tried before the swap, and a fault
> there is a warning: it undoes no switch. The WebView2 SDK, which the window needs, is kept beside it and belongs to no version either.

1. **The pointer is a file**, replaced by a rename, in one step. It is written last: a version is copied
   in full, gets `install.json` as its last file, and has to start before it becomes current. Files of an
   installed version are never changed, so a running tool finishes with the files it started with.
2. **A version is named after the release and the commit.** The installer refuses to run while something
   that it installs has uncommitted changes, and lists them. It builds by itself, and refuses when the
   checkout is at another commit, or has changes, after the build or after the copy. The name then always
   says what runs.
3. **Two versions stay:** the current one and the one before it. A damaged version is never recorded as
   the previous one: when no whole one is left, there is none, and `mctl rollback` says so. The version that
   was current until an install keeps its folder until the next install, also when it is damaged, because
   its tools can still be running.
4. **An installed version has the layout of a checkout.** `mctl` looks for what belongs to it relative to
   the folder above `apps/mctl`: `tools/` today, `apps/hub` later. One rule serves both.
5. **Discovery: the tools next to the running `mctl` come first, then `paths.toolsRoots`.** Before, the
   first source that was not empty won. `M_CONTROL_TOOLS_ROOT` still replaces both. A checkout uses its own
   tools, whatever the config lists. The owner's other roots work in both.
6. **The installer takes checkouts of m-control out of `paths.toolsRoots`**, and names each one. Nothing
   else in the config changes. It warns about settings of tools, such as `packDirs`, that hold a path in a
   checkout: only the owner can tell where those files should live.
7. **What other programs start goes through `app/launch.js`:** the Claude hooks and the native messaging
   host, also when they are set up from a checkout. `launch.js` loads the file in the same process, so a
   hook starts nothing extra. A hook is started with `--hook`: when it cannot be started, nothing is
   printed, the exit code is 0 and nothing waits. An agent keeps the command line in its settings, so this
   option is part of what later versions have to support.
8. **Chrome loads the extension from one folder that no version owns.** `chrome-bridge` fills it, and
   `after-switch.js` of a version refreshes it after an install and after a rollback. The owner loads it by
   hand once.
9. **`mctl rollback` is in the launcher**, not in the CLI, so it works when the current version does not.
   It swaps `current` and `previous`; a second call goes forward again.
10. **A development instance has its own state and port.** An instance is something that keeps running,
    such as the hub. One that runs from a checkout keeps its state in `~/.m-control/state-dev`, an installed
    one in `~/.m-control/state`, and `M_CONTROL_STATE_DIR` overrides both. It uses the same `config.json`,
    and a port of its own. All checkouts share this one state, so one development hub runs at a time. B-104
    builds it and chooses the ports. Tools that only run and end are not instances: `agent-status` reads the
    real sessions, also from a checkout.

The installers always install to `~/.m-control`. `-InstallPath` and `M_CONTROL_INSTALL_PATH` are gone: the
CLI never looked for its config anywhere else.

## Consequences

### Positive
- ✅ Branches, worktrees and agents cannot change the tools in use
- ✅ An update works while tools run, and one that is interrupted leaves the old version current
- ✅ Going back takes one command, without the checkout, pnpm or a build
- ✅ An update leaves hooks, the host and Stream Deck keys valid
- ✅ The hub and the dashboard only need more files in the version folder

### Negative
- ❌ A changed tool is not in use until it is committed and installed. `git pull` alone updates nothing.
- ❌ `launch.js` and the format of `current.json` have to work with older versions too, or a rollback breaks
- ❌ The first install of this kind has no previous version. Going back from it means running the installer
  of the older commit.
- ❌ A hook can only be tried for real after an install
- ❌ A tool that is still running after two more updates loses its files, unless Windows keeps them. The hub
  has to restart after an update (B-104); `after-switch.js` is the place for it.

### Neutral
- ⚪ About 1 MB per version, plus the hub and the agent SDKs later
- ⚪ A tool may not depend on packages, on the rest of the repo or on its own tests.
  `test/tool-dependencies.test.ts` checks it.

## Alternatives Considered

### Option A: `current` as a symlink or a junction

**Pros:** no launcher is needed; every path goes through `app/current/`.

**Cons:** a symlink needs special rights on Windows. A junction needs none, but cannot be replaced in one
step. Tried on Windows with four processes reading all the time: replacing a junction by a rename fails with
`EPERM`, and with delete and create about 80 % of the reads failed. With the pointer file not one read
failed. The writer sometimes had to try again, so it does.

**Why rejected:** an update must not break what starts at the same moment.

### Option B: Keep the tools in the checkout, and use a second checkout for daily work

**Pros:** no new code; `git pull` stays the update.

**Cons:** that checkout is a working tree like any other, so a branch or an edit still changes live tools.
An update changes files under running tools, and there is no way back but git and a build.

**Why rejected:** it moves the problem to another folder.

### Option C: Write the tools root of each version into the config

**Pros:** the discovery rule stays as it is.

**Cons:** each update and rollback rewrites a file that holds tokens. The switch then has two steps that can
disagree.

**Why rejected:** the pointer has to be the only thing that changes.

### Option D: Publish to npm

**Pros:** versions, updates and removal are solved.

**Cons:** the tools are not npm packages, an install needs a registry, and a rollback needs the network.

**Why rejected:** as in ADR-0004, too much for one user.

## Implementation Notes

- `scripts/install.mjs` does the work, the build included. `install.ps1` and `install.sh` check Node and
  pnpm, and call it. A checkout that moves away and back during the build is not noticed.
- The installer replaces a damaged `current.json`. A version that is gone is not recorded as the previous one.
- `scripts/launcher/` holds the launchers and `after-switch.js`.
- `install.json` holds the hash of every file, so the installer can tell whether a version is whole, also one
  of another commit. A damaged version is not repaired in place, because it can be in use. It is installed
  again as `<name>-2`.
- One install or rollback runs at a time; a second one stops with a message. The lock is a named pipe on
  Windows and an abstract socket on Linux. The system frees both when the process ends, also when it is
  killed, so there is no old lock to recognize. macOS needs a socket file, which counts as free when nobody
  answers on it.
- A copy that fails, on a full disk for example, removes its folder.
- An old version is renamed before it is deleted. That fails as a whole while Windows keeps the folder in
  use, and the next install tries again.
- `test/install.test.ts` kills the installer at different moments, and updates while a tool runs.
  `scripts/smoke-install.mjs` installs the real build. CI runs both on Windows and Linux.

## Related Decisions

- **Supersedes in part:** [ADR-0004](0004-cli-distribution-strategy.md): the installer copying one file to
  `mctl.js`. Bundling with ncc stays.
- **Supersedes in part:** [ADR-0007](0007-config-driven-tool-discovery.md): the priority order, the
  installers registering the checkout, and the rejection of copying `tools/`. The open config schema stays.
- **Changes:** [ADR-0014](0014-chrome-bridge-native-messaging.md): where the host and the extension are
  loaded from
- **Related to:** [ADR-0012](0012-trunk-based-on-main.md) (what to install: a tag),
  [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md) (the hub is found the same way)
