# m-control

Michał's personal CLI orchestrator — discovers and runs standalone tool processes from a single `mctl` command. Growing into a personal control center for one developer's working day ([vision](docs/VISION.md)).

## Features

- Tool discovery — drop a `manifest.json` in `tools/`, it just works
- NDJSON event streaming — live progress from long-running tools
- Polyglot runtime — tools can be Node.js, Python, PowerShell, or .NET
- Cross-platform — Windows primary, Linux secondary

## Requirements

- Node.js 24.15 or newer
- pnpm 10+, which switches to the pinned version by itself (none yet? run
  `npx get-pnpm` in the checkout)

## Project structure

```
m-control/
├── apps/hub/           # The hub (@m-control/hub) — runs all day, serves the API and the page
├── apps/dashboard/     # The page of the dashboard (@m-control/dashboard) — Angular
├── apps/kiosk/         # The window that covers one screen, on Windows — C#, see its README
├── apps/mctl/          # CLI binary (@m-control/mctl)
│   └── dist/bundle/    # Build output — index.js (ncc bundle)
├── packages/core/      # Runtime engine (@m-control/core) — library only
├── packages/contracts/ # Contracts of the hub (@m-control/contracts) — schemas and types
├── packages/agents/    # Sessions of AI agents (@m-control/agents) — facts in, status out
├── packages/tokens/    # Design tokens (@m-control/tokens) — data, fonts and CSS
├── tools/              # Standalone tool processes (NOT npm packages)
│   ├── misc/           # hello-world (node), hello-python (python) — reference tools
│   ├── agents/         # agent-status — AI coding-agent session dashboard
│   ├── media/          # yt-download — YouTube video and mp3 downloads
│   └── artifacts/      # stream-deck, logi-options — device profiles from specs; chrome-bridge
├── templates/          # Boilerplate for new tools (node-tool, python-tool)
├── docs/               # Architecture docs, ADRs, AI context
├── scripts/            # install.ps1 (Windows), install.sh (Linux/macOS)
├── AGENTS.md           # Canonical guide for AI agents (and contributors)
├── .claude/            # Claude Code settings, hooks, verifier agent + project skills
├── .cursor/            # Cursor rules (pointer to AGENTS.md)
└── .github/            # CI + Copilot instructions (pointer to AGENTS.md)
```

## Installation

The installers build the commit that is checked out and copy it, with its tools
and its hub, to a folder of its own in `~/.m-control/app/`. They put `mctl` (and the `mm`
alias) on PATH and create `~/.m-control/config.json`. After that the installed
`mctl` does not need the checkout: switching a branch changes nothing in it.

- **Update:** `git pull`, then the same installer again. It refuses to run with
  uncommitted changes, because a version is named after its commit.
- **Go back:** `mctl rollback` returns to the version installed before.
- **The hub:** when one runs, an update and a rollback replace it by the one of that version. When none
  runs, none is started. v0.4.0 and older have no hub, and their installers do not know one: run
  `mctl hub stop` before you install such a version again.
- **The dashboard:** `mctl hub start`, then `mctl hub open`. The second command opens the page in your default
  browser and signs that browser in; after that, the address alone is enough. So far the page has
  a tile for each session of Claude Code on this computer, its frame and its settings (theme, brightness, font and motion of this screen). It stays connected by itself: when the hub stops or
  hangs, the page says so and since when, and it goes on when the hub is back. Chrome and Edge can install it as an app,
  with the button in the address bar. When no browser opens, open the file that the command names, within a
  minute: a `.html` file can be bound to another program on your computer. Each browser is signed in by itself, and
  the installed hub and the one of a checkout are two addresses. `mctl hub devices` lists the browsers, and
  `mctl hub devices remove <id>` signs one out.
- **The sessions of Claude Code** show by themselves: in a terminal, in VS Code and in the desktop app. The hub reads the files
  that Claude Code keeps for them in `~/.claude`, or in the folder of `CLAUDE_CONFIG_DIR` when that is set where you start the
  hub, and changes nothing there. Several folders, each with a word of yours on its tiles, can be named in the config
  ([QUICKSTART.md](QUICKSTART.md#several-config-folders-of-claude-code)). How a turn ended, "Done" or "Failed", is at the end of the log of the chat: of that the
  hub takes the kind and the time of the last message, and no text. No other computer gets a session. An ended one stays for five minutes. On Windows the hub keeps
  one hidden PowerShell open while there are sessions, which tells when a process started. Without it a tile says "Probably …".
  `M_CONTROL_START_TIMES=off` turns it off: set it for your whole account, because an update starts the hub again.
- **A demo:** `mctl hub start --demo` starts a second hub with made-up sessions, and `stop`, `status` and `open` take
  `--demo` too. Its page says DEMO and has a frame around it. It keeps everything in the folder `demo` of the state folder,
  which you can delete when it does not run, and an update leaves it alone. Its port is 29642 (29643 for a checkout), or
  `M_CONTROL_DEMO_PORT`. Its tab is titled "m-control demo", and so is its app if you install one, with the same icon.
- **What the hub remembers** is in `~/.m-control/state/`: its devices in `devices.json`, and the rest in the store,
  `hub.db`. To copy or replace the store, run `mctl hub stop` first: while the hub runs, the latest changes are in
  `hub.db-wal` next to it, and a copy of `hub.db` alone misses them. When you put another file in its place, no
  `hub.db-wal` may be left there. The hub makes a copy in `backups/` before a new version changes the store, and keeps
  the two newest. A store that is damaged becomes `hub.damaged-<time>.db`, and `mctl hub start` says so.
- **A computer that others use too:** the hub is for one user. Another user cannot command it or read its
  files, but can take its names or its port while it does not run. `mctl` believes a program with the names
  only when it proves to be your hub, and says what to do when it does not; your hub starts when that program
  has ended. One case is open on Windows: after a hub was killed, a program that takes the names and says
  nothing can look like a hub that hangs. `mctl hub stop`, an install or a rollback can then end one other
  process of yours, the one that has got the process id of the killed hub. Nothing on one machine can
  protect the port: a page at the address of the hub can be a foreign one while the hub does not run. Do not
  use the hub next to users that you do not trust.
- **`M_CONTROL_STATE_DIR` outside of your home:** such a folder is only as private as its place. On Windows, a
  new folder outside of your home often lets every user write into it, and then nothing protects the hub.
  Choose one that only you can read and write.
- **The hub after each logon, on Windows:** `mctl autostart on`, and it is off until you say so. From the next logon on the hub runs without a
  step and without a console window, and is started again after a crash, three times at most. `mctl hub stop` stops it until the next logon. `mctl
  autostart status` and `mctl doctor` say how it is, `mctl autostart off` takes it out of the list of startup apps again, and the Task Manager shows it there too.
- **The dashboard on a second screen, on Windows:** a window that covers one screen and never takes the keyboard from where you type. The installer
  asks once whether you want it, because it needs a download of 9 MB. Which screen, and how to do without: [apps/kiosk](apps/kiosk/README.md).
- **Uninstalling on Windows:** `mctl autostart off`, `mctl hub stop`, end the window as its README says, then delete `~/.m-control` and take it out of your
  PATH. That folder has the versions in `app/`, your config, what the hub remembers in `state/`, and in `window/` the program of the two points above with
  its log, its browser profile and the download. Nothing else was written but the entry of the autostart.
- **Which one runs:** `mctl --version`, or `mctl doctor` for more.

### Windows

```powershell
.\scripts\install.ps1
```

**Restart your terminal after installation.**

### Linux / macOS

```bash
./scripts/install.sh
```

Wrappers go to `~/.local/bin` (override with `M_CONTROL_BIN_DIR`).

## Usage

```bash
mctl init                        # create ~/.m-control/config.json
mctl list                        # list all discovered tools
mctl run hello-world             # run a tool
mctl run hello-world name=You    # key=value pairs become tool input
mctl run hello-world --json      # raw NDJSON event passthrough
mctl doctor                      # diagnose config, discovery, runtimes
mctl hub start                   # start the hub, which runs in the background
mctl hub open                    # open its dashboard in your browser
mctl hub devices                 # who is signed in; `remove <id>` signs a browser out
mctl autostart on                # start the hub after each logon (Windows); also off and status
mctl rollback                    # back to the version installed before
mctl --version                   # which version runs, and from where
mctl --help                      # show help
```

Tools are discovered in the `tools/` next to the running `mctl`, then in
`paths.toolsRoots` of the config, for tools of your own. The
`M_CONTROL_TOOLS_ROOT` env var replaces both.

## Build

Always run from the monorepo root:

```bash
pnpm install
pnpm build
```

`pnpm build` keeps the order: the packages first, then the page of the dashboard, then `mctl` and the hub, which
takes the page along. The final output is `apps/mctl/dist/bundle/index.js` and the folder `apps/hub/dist/bundle/`.

To verify:

```bash
node apps/mctl/dist/bundle/index.js --help
```

## Development

```bash
pnpm verify        # everything CI checks, in CI order
pnpm build         # full build
```

All commands: `AGENTS.md` → "Commands".

See `QUICKSTART.md` for a complete getting-started walkthrough.

## Branching strategy

Trunk-based on `main` (ADR-0012): short-lived branches merged into `main`,
CI on every push and PR, release tags `vX.Y.Z` mark known-good versions. See
`CONTRIBUTING.md`.

## Adding a tool

```bash
pnpm new:tool --id=<id> --category=<category> --runtime=<node|python> --description="…"
```

Then implement the entry file following Tool Protocol v1 (JSON stdin, NDJSON
stdout). No registration needed — discovery is automatic.

Full checklist: `tools/AGENTS.md` → "Adding a tool".

Any language works: `node`, `python`, `powershell`, and `dotnet` runtimes are
supported out of the box; interpreters can be overridden per machine via
`runtimes` in the config (e.g. `{ "python": "py" }`).

See `openspec/specs/tool-protocol/spec.md` for the protocol, and
`docs/architecture/execution-model.md` for how a run works inside.

## Documentation

- `QUICKSTART.md` — step-by-step first-run guide
- `AGENTS.md` — working rules and contracts (AI agents start here)
- `ONBOARDING.md` — deeper tour of the codebase
- `CONTRIBUTING.md` — branching, CI, commit conventions, releases
- `REVIEW.md` — what reviewers check beyond `pnpm verify`
- `docs/ai/PROJECT-CONTEXT.md` — project state and open decisions
- `docs/architecture/` — architecture docs and constraints
- `docs/adr/` — architecture decision records

## License

The code is under the [PolyForm Shield License 1.0.0](LICENSE). In short: read it, use it, also at
work, change it and pass it on, but do not offer a product that competes with m-control, not even a
free one. `LICENSE` is what counts, not this summary. This is source-available, not open source, and
[ADR-0019](docs/adr/0019-the-code-is-under-the-polyform-shield-licence.md) says why.

- Everything published before that decision, the tags `v0.3.0` and `v0.4.0` included, is under the
  MIT licence and stays under it.
- Parts from others keep their own licence, which is written in the file or next to it: the parser in
  `tools/agents/agent-status/lib/claude-sessions.js` (MIT), the `openspec*` skills in
  `.claude/skills/`, which OpenSpec generates (MIT), and the fonts (SIL Open Font License 1.1).
- The icons of other products, in `tools/artifacts/stream-deck/specs/icons/`, belong to their owners
  and are not under this licence.
- The name m-control and the logo, also where `docs/design/mockup.html` shows it, belong to Michał
  Migdałek and are not part of that licence: a fork uses its own. The same is written next to the
  images, in `apps/dashboard/public/brand/NOTICE.txt`.
