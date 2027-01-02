# m-control — Quick Start

## What is this?

**m-control** is a personal CLI orchestrator. You run `mctl run <tool-id>` and it discovers, spawns, and streams the output of standalone tool processes.

The project is a TypeScript monorepo:

```
m-control/
├── apps/hub/           # The hub, which runs in the background (@m-control/hub)
├── apps/dashboard/     # The page that the hub serves (@m-control/dashboard)
├── apps/mctl/          # CLI binary (@m-control/mctl)
├── packages/core/      # Runtime engine, library only (@m-control/core)
├── tools/              # Standalone tool processes (NOT npm packages)
│   ├── misc/           # hello-world (node), hello-python (python)
│   ├── agents/         # agent-status
│   ├── media/          # yt-download
│   └── artifacts/      # stream-deck, logi-options, chrome-bridge
├── templates/          # Boilerplate for new tools
├── docs/               # Architecture docs, ADRs, AI context
└── scripts/            # install.ps1 (Windows), install.sh (Linux/macOS)
```

## Prerequisites

- Node.js 24.15 or newer
- pnpm 10+, which switches to the pinned version by itself (none yet? run
  `npx get-pnpm` in the checkout)
- Git
- Python 3.11+ (for Python tools such as `hello-python`)

## 1. Install dependencies

Always run from the monorepo root:

```bash
pnpm install
```

## 2. Build

Build order matters, and this keeps it:

```bash
pnpm build
```

This runs:
1. `packages/core` and `packages/contracts` — TypeScript → their `dist/`
2. `packages/agents` and `packages/tokens`, then `apps/dashboard` — the page, with Angular → `dist/browser/`
3. `apps/mctl` and `apps/hub` — TypeScript, then one file each via ncc → `dist/bundle/index.js`. The hub takes a
   copy of the page into `dist/bundle/page/`

The executable is `apps/mctl/dist/bundle/index.js` — a single self-contained Node.js file.

## 3. Verify the build

```bash
node apps/mctl/dist/bundle/index.js --help
```

Expected output: help text listing available commands and flags.

## 4. First commands

```bash
# Create ~/.m-control/config.json
node apps/mctl/dist/bundle/index.js init

# List all discovered tools
node apps/mctl/dist/bundle/index.js list

# Run the hello-world tool (key=value pairs become the tool's input)
node apps/mctl/dist/bundle/index.js run hello-world name=You

# Check config, tools roots, runtimes, and required tool config
node apps/mctl/dist/bundle/index.js doctor

# Start the hub of this checkout, look at it, open its dashboard in your browser, stop it
node apps/mctl/dist/bundle/index.js hub start
node apps/mctl/dist/bundle/index.js hub status
node apps/mctl/dist/bundle/index.js hub open
node apps/mctl/dist/bundle/index.js hub stop
```

`mctl run` needs the config: without `init` it stops with
"No config found. Run 'mctl init'…". `doctor` reporting missing config for
`stream-deck` or `logi-options` is expected until you fill in their sections
under `tools` — those tools are Windows-only.

`hub open` signs your default browser in. When nothing opens, or a text editor does, open the file that it
names in a browser, within a minute: it holds a code that works once.

## 5. Install system-wide

```powershell
.\scripts\install.ps1      # Windows
```

```bash
./scripts/install.sh       # Linux/macOS — wrappers go to ~/.local/bin (override: M_CONTROL_BIN_DIR)
```

This:
- Builds the commit that is checked out (it refuses uncommitted changes in what it installs)
- Copies the CLI, the hub and the tools to `~/.m-control/app/<version>-<commit>/`, and makes that version the current one
- Adds `mctl` (and alias `mm`) to your PATH
- On Windows, makes the small program for the autostart and for a window on a second screen. It asks before it downloads the 9 MB that the
  window needs. In a script, say `-Window yes` or `-Window no`
- Creates `~/.m-control/config.json`, or takes checkouts of m-control out of `paths.toolsRoots` in an existing one

The installed `mctl` does not use the checkout any more. To update it, `git pull` and
run the installer again; `mctl rollback` goes back to the version before. Both replace a hub
that runs (`mctl hub status`) by the one of the new version, and start none when none runs.

**Windows: restart your terminal after installation.**

After installing:

```bash
mctl --version             # which version runs, and from where
mctl list
mctl run hello-world
mctl hub start             # the hub of the installed version, next to the one of a checkout
mctl hub open              # its dashboard, in your browser
```

Every session of Claude Code on this computer has a tile there within about two seconds, without any setting. "Done"
needs nothing either: it means that Claude has finished an answer while the hub runs, and that no prompt of yours came after it.
When you use more than one config folder, [name them](#several-config-folders-of-claude-code). On Windows the hub starts one hidden Windows PowerShell with
the first session. Where that is not welcome, such as on a company computer, turn it off first, and every tile says "Probably …".
Do it for your whole account, because an update starts the hub again from another terminal:

```powershell
[Environment]::SetEnvironmentVariable('M_CONTROL_START_TIMES', 'off', 'User')   # then open a new terminal
mctl hub start
```

**To see sooner and for sure that Claude Code waits for an answer:** `mctl hub hooks install` writes two hooks into its `settings.json`, after a copy of that file next to it. It is an addition: every
tile works without them. `mctl hub hooks status` shows them, and says when a policy of your company blocks them; `mctl hub hooks remove` takes them out, and the old ones of `agent-status` too.

**To have the hub after each logon (Windows):** `mctl autostart on`. It is off until you say so, needs no administrator rights, and
`mctl autostart off` ends it. The installer has asked you whether you want the dashboard on a second screen too. If you do, name that screen in the
config; without a name it takes a Xeneon Edge, and `"none"` means no window:

```json
"window": { "screen": "DEL5678" }
```

`mctl autostart status` says which screen it takes. `apps/kiosk/README.md` says how to find the name and how to close the window.

**To see the dashboard without an agent:** `mctl hub start --demo`, then `mctl hub open --demo`. That is a second hub with
made-up sessions, next to the real one and with an address of its own. Its page says DEMO and has a frame. `--demo=twenty`
or `--demo=every-status` shows something else, and `mctl hub stop --demo` ends it. Each session has a tile there.

**To sign a browser out:** `mctl hub devices` lists who is signed in and when each was last here, and the page of a browser says
which line is its own under Settings → About. `mctl hub devices remove <id>` signs it out at once, also several at a time; the first four characters
of an id are enough. `mctl hub open` signs it in again, as a new one.

### Several config folders of Claude Code

If you keep two, such as a private and a work one, name them in `~/.m-control/config.json`, next to what is there:

```json
{
  "configVersion": 1,
  "tools": {},
  "agents": {
    "claude": {
      "profiles": [
        { "label": "private" },
        { "label": "work", "dir": "D:/agents/claude-work" }
      ]
    }
  }
}
```

- `dir` is what you set `CLAUDE_CONFIG_DIR` to for Claude Code: on Windows with the letter of a drive, on Linux such as
  `/home/you/claude-work`. An entry without it is `.claude` in your home folder, which is always read.
- `label` is your word for the folder, and each of its tiles says it. **Everybody who sees a screen of this computer with the
  dashboard can read it,** so choose one that may stand there. You can leave it out.
- Then run `mctl doctor`, which says what is wrong, and start the hub again: `mctl hub stop`, `mctl hub start`. The hub reads the
  config only at its start.
- Without such a list the hub reads one folder: the one of `CLAUDE_CONFIG_DIR` in the terminal that starts it, or `.claude` in your home
  folder. With a list the variable does not count.

## Development workflow

```bash
pnpm verify                              # everything CI checks (resume: --from=<step>)
node apps/mctl/dist/bundle/index.js list # run without installing: uses the tools of this checkout
```

The full command list is in `AGENTS.md` → "Commands".

## Adding a new tool

```bash
pnpm new:tool --id=my-tool --category=misc --runtime=node --description="What it does"
node apps/mctl/dist/bundle/index.js run my-tool
```

No registration needed: discovery finds it. Then follow `tools/AGENTS.md` →
"Adding a tool" (config keys, tests, README); `pnpm verify` checks the result.

## Project docs

| File | Purpose |
|------|---------|
| `AGENTS.md` | Working rules for humans and AI agents — read this first |
| `docs/ai/PROJECT-CONTEXT.md` | Where the project stands, and where to look |
| `docs/architecture/constraints.md` | Hard rules (the constitution) |
| `openspec/specs/` | What the contracts say: protocol, manifest, config, CLI |
| `docs/architecture/execution-model.md` | How a run works inside, and why |
| `docs/ai/CODING-GUIDELINES.md` | Patterns and naming conventions |
| `docs/adr/` | Architecture Decision Records |
| `CONTRIBUTING.md` | Branching strategy, CI, commit conventions, releases |
| `REVIEW.md` | What reviewers check beyond `pnpm verify` |
