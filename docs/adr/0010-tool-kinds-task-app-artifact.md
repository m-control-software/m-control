# ADR-0010: Tool Kinds — task, app, artifact

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Michał + Claude
**Tags:** architecture, plugin, execution-model, manifest

> **Accepted 2026-12-25, for one part of the proposal.** The title names three kinds; only `task`
> exists, and it needs no field. None of the proposed manifest fields and commands is built.
>
> | Part | Outcome |
> |------|---------|
> | Generated artifacts: spec + generator, an ordinary `task` | **Accepted**, built twice |
> | `kind: "app"` and `AppLauncher` | **Rejected** |
> | `visibility` and `mctl list --profile` | **Rejected** |
> | `kind: "artifact"` and `mctl apply` | **Rejected** in this form |
> | `kind` as a field | **Rejected** |
> | `requires.bin` in `mctl doctor` | **Deferred** until a tool needs it |
>
> The reasons, and what would reopen each part, are in "Decision". Context, "As first proposed",
> Consequences, Alternatives, "Corrections" and Implementation Notes are the earlier reasoning, left
> as written apart from dated notes. The fields and commands that they propose do not exist.
>
> **Superseded in part by [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md):**
> the agent dashboard and the notification center become the hub and the dashboard, which are not
> tools.
>
> **Revised 2026-08-08** — the "generated artifact" pattern below replaced
> the original plan to version Stream Deck profiles as `artifact`. This
> narrowed the `artifact` kind and defused two open questions.
>
> **Revised 2026-09-24** — the MX Master 4 case is confirmed and built
> (ADR-0011, `tools/artifacts/logi-options`), with two refinements to
> "Generated artifacts" below: the generator must also *apply*, and the
> spec-vs-live diff came for free.
>
> **Revised 2026-09-24 (2)** — the Stream Deck generator is now built and
> installed (`tools/artifacts/stream-deck`, 93 keys across 11 pages). It
> contradicted this ADR in several places; see "Corrections from the Stream
> Deck build" before the open questions. Statements above that section are
> left as originally written.

## Context

Tool Protocol v1 (ADR-0003) models exactly one execution shape: write a
JSON `ToolRequest` to stdin, read NDJSON `ToolEvent` lines from stdout,
process exits. `ProcessRunner` enforces that shape with guardrails —
`timeoutMs` defaults to 30s and SIGTERMs, output is capped at 10MB and
10,000 events (`packages/core/src/runner/process-runner.ts`).

The tooling inventory in ADR-0009 does not fit one shape. It fits three:

| Kind | Examples | Fits protocol v1? |
|------|----------|-------------------|
| **task** — one-shot, stdin → NDJSON → exit | `agent-status`, yt-dlp downloader, calendar poller, AZDO review | Yes — this is what exists |
| **app** — long-running, owns a window | teleprompter, agent dashboard, notification center UI | No |
| **artifact** — inert files applied to a target | IDE configs, Claude skills/hooks | No |

A fourth shape surfaced while designing the Stream Deck case and is
covered by `task` rather than a new kind — see "Generated artifacts" below.

The two mismatches are concrete, not hypothetical:

- **`app`:** an Electron teleprompter emits no `result` event and must not
  die after 30 seconds. Registering it as `runtime: node` means either
  lying in the manifest or weakening the guardrails that make the protocol
  trustworthy for every genuine task.
- **`artifact`:** a set of IDE configs or Claude skill files has no `entry`
  at all. Faking one produces "tools" whose only job is to copy a file.
  Once a meaningful share of manifests are copy-file shims, the protocol
  stops meaning anything.

There is also a second, orthogonal need from ADR-0009: filtering the tool
list by personal vs work on a given machine.

## Decision

**A tool is a `task`: one process per run, over Tool Protocol v1. A config that has to be reproduced
on another machine is a spec in git plus a generator, and the generator is an ordinary `task`.**

1. **Generated artifacts: accepted.** `stream-deck` and `logi-options` (ADR-0011) are built this way.
   The rules for such tools are in
   [`constraints.md` §4](../architecture/constraints.md#4-tools-that-change-live-state). The cost
   stays: sync is one-way, so a change made in the app is lost unless it reaches the spec.
2. **`kind: "app"` and `AppLauncher`: rejected.** ADR-0015 took two of the three examples. The third,
   the teleprompter, is in no backlog item. mctl does not start such an app: a shortcut or a Stream
   Deck key does. This answers what ADR-0009, rule 2, left open. *Reopen when* an app outside the
   control center has to be started through mctl and an ordinary `task` that starts it detached is
   not enough. `logi-options` already restarts the Options+ agent that way.
3. **`visibility` and `mctl list --profile`: rejected.** ADR-0009 separates material by repo and
   directory, and a machine lists only the tools roots it has. The cost: `mctl list` shows all of them
   together. *Reopen when* that list is too long to use, and start from `tags`, which every manifest
   can already have. How the dashboard recognizes personal tools is for B-407 to settle.
4. **`kind: "artifact"` and `mctl apply`: rejected in this form.** No such artifact exists. Its
   examples were agent hooks, which `mctl hub hooks install` will install (ADR-0015), and skills and
   IDE configs, which no backlog item puts in place. The first set of files that needs it gets an
   ordinary `task`. Writing outside `~/.m-control/` is no reason for a kind of its own: both generators
   do it. The cost: that first tool brings its own dry run and backup. *Reopen when* a second such tool
   repeats the same code.
   *(2026-12-25: `agent-status setup=claude-hooks` counts as that first tool. It changes the settings
   file of Claude Code and brings its own backup, as expected here, but no dry run. B-202 replaces it
   with `mctl hub hooks install`, which is not a tool, so it will not be the first of two and nothing
   is reopened.)*
5. **`kind` as a field: rejected.** With one kind it says nothing. A tool that can do more says what
   it can do, as with `provides` for providers (B-401). A new kind needs a new ADR.
6. **`requires.bin`: deferred.** None of today's seven tools would list anything there. `yt-download`
   installs and checks its own binaries, and the apps that `stream-deck` and `logi-options` need are
   not found through `PATH`. The cost: a missing program shows up when the tool runs, as the tool's own
   error. *Reopen when* a tool needs a program on `PATH` that neither the system nor the tool itself
   brings. Start from correction 6, which shows a dependency that this field would miss.
   *(2026-12-25: "not found through `PATH`" is too strong. Both tools look in `PATH` as well, among
   other places. The conclusion stands: the packs name these apps, not the manifest, so
   `requires.bin` could not list them.)*

### As first proposed

*(2026-08-05. Not built, see above.)*

Add three **optional** manifest fields. All are additive and ignored by
older readers, so this is **not a breaking change and does not bump
`manifestVersion`** — `validateManifest()` checks required fields and
ignores unknown ones (`packages/core/src/discovery.ts:139`).

```jsonc
{
  "manifestVersion": 1,
  "id": "teleprompter",
  "kind": "app",                    // "task" (default) | "app" | "artifact"
  "visibility": "shared",           // "work" | "personal" | "shared" (default)
  "requires": { "bin": ["yt-dlp"] } // external binaries checked by `mctl doctor`
}
```

Behaviour per kind:

- **`task`** — today's `ProcessRunner`, entirely unchanged. Default when
  `kind` is absent, so every existing manifest keeps working untouched.
- **`app`** — spawned detached via a new `AppLauncher` alongside (never
  inside) `ProcessRunner`: no NDJSON contract, no timeout, no output caps.
  `mctl run` returns once the process is up. Keeping this out of
  `ProcessRunner` is the point — stretching one runner to cover both
  shapes is how the guardrails get diluted.
- **`artifact`** — never executed. The manifest declares targets, and a new
  `mctl apply` walks them:

  ```jsonc
  {
    "kind": "artifact",
    "targets": [
      { "src": "skills/", "dest": "~/.claude/skills", "strategy": "symlink" }
    ]
  }
  ```

### Generated artifacts — spec + generator, not a fourth kind

*(Accepted. Where it differs from what was built, "Corrections from the Stream Deck build" is right.)*

Some device configs should not be versioned at all. A captured Stream Deck
profile encodes *this machine* — absolute paths, device model, plugin
versions, UUID-named directories — so it is a backup, not a build. The
goal was never to preserve the file; it was to reproduce the setup on a
new machine without hours of clicking.

For these, **a declarative spec is the source of truth and a generator
produces the target config**:

```
tools/artifacts/stream-deck/
├── manifest.json     kind: task   ← a generator, not an artifact
├── specs/*.yaml      buttons, positions, icons, actions
├── icons/            committed PNGs
└── generate.js       spec + icons -> .sdProfile
```

This needs **no new kind**: a generator is an ordinary `task` that reads a
spec and writes files, emitting normal ToolEvents. `mctl run stream-deck`.

Generate the target profile UUID deterministically from the profile name
(UUIDv5, fixed namespace) so regeneration is idempotent and per-application
profile bindings stay stable instead of duplicating on every run.

**AI belongs at design time, not restore time.** Authoring spec entries,
generating a consistent icon set, and adapting the generator to a changed
Stream Deck schema are all good agent work — and all produce *committed*
output (spec entries, PNGs, generator code). Restore stays a deterministic
offline script. The asymmetry that drives this:

| | Frequency | Urgency | Wants |
|---|---|---|---|
| Generating a profile | Every new machine | High | Deterministic, offline, seconds |
| Adapting to a format change | Every few years | None | Reasoning, at leisure |

Putting an agent on the frequent, urgent path to solve the rare,
non-urgent one is backwards, and it creates a bootstrap circularity: the
AI workflow tooling lives in m-control, so m-control's setup must not
require a working agent, network, and API keys before it can run.

Accepted cost: sync becomes one-way. An in-app tweak is silently reverted
on the next regeneration — the spec is the only truth. Decided acceptable
(2026-08-08); an importer producing a spec-vs-live diff is a possible
later addition, not v1.

Likely also the right shape for the MX Master 4 config, and possibly the
IDE configs.

**Confirmed for the MX Master 4 (2026-09-24, ADR-0011), with two refinements:**

- **Some targets are live state, not files.** Logi Options+ keeps its
  configuration in a document owned by a running agent, which rewrites it on
  every save. The generator therefore has to be an *applier*: back up, stop
  the agent, patch the targeted records, restart it, and verify what it kept.
  It is still an ordinary `task`, but one with a device-visible side effect and
  a hard dependency on the runner's 30 s timeout.
- **The spec-vs-live diff is not a later addition when the generator can also
  decompile.** Verifying an apply means decompiling what the target kept and
  comparing it with the spec, and that same comparison is a drift report
  (`mctl run logi-options check=true`). Whether stream-deck gets the same depends
  on whether its profiles decompile as cleanly.

### Visibility

*(2026-12-25: `visibility` is rejected and `requires.bin` deferred, see "Decision".)*

`visibility` supports `mctl list --profile work|personal` and a default
profile in config. It is a **UX filter only** — the actual personal/work
separation is the repo boundary in ADR-0009.

`requires.bin` feeds the existing `mctl doctor` command
(`apps/mctl/src/commands/doctor.ts`), converting a class of confusing
mid-run failures ("yt-dlp not found") into one clear preflight message.

## Consequences

*(Of the proposal as a whole. For what was accepted, only the last positive point applies; the costs are
in "Decision".)*

### Positive
- ✅ Three narrow, separately testable capabilities instead of one
  overloaded runner
- ✅ Fully backward compatible — zero migration, no `manifestVersion` bump
- ✅ `mctl apply` is the feature that actually delivers one-command machine
  migration; a monorepo without it is just a folder you cloned
- ✅ `ProcessRunner` guardrails stay strict because nothing needs them relaxed
- ✅ Config files (IDE settings, Claude skills and hooks) become
  first-class instead of being modelled as fake tools
- ✅ Device configs with real generation logic (Stream Deck, MX Master)
  stay ordinary `task` tools — no new machinery for the hardest case

### Negative
- ❌ Three code paths in `mctl run`/`apply` instead of one
- ❌ `mctl list` output now needs to convey kind, or it misleads
- ❌ `app` processes outlive `mctl`, raising lifecycle questions the CLI
  has never had to answer (is it already running? how is it stopped?)
- ❌ `artifact` writes outside `~/.m-control/` — the first feature to do
  so, and it can overwrite user files

### Neutral
- ⚪ `ToolManifest` in `packages/core/src/types.ts` grows three optional
  fields; `src/index.ts` exports unchanged in shape
- ⚪ Templates in `templates/` stay valid — they are `kind: "task"` by default

## Alternatives Considered

### Option A: Force everything through protocol v1
**Description:** Model apps and artifacts as `task` tools — the app tool
spawns and detaches internally, the artifact tool copies files.

**Pros:**
- No new concepts, no core changes at all
- Everything remains uniformly `mctl run <id>`

**Cons:**
- Requires per-tool timeout exemptions, eroding the guardrails globally
- Manifests stop describing what a tool actually is
- No way to answer "what would `apply` change on this machine?" without
  running arbitrary code

**Why rejected:** It preserves surface uniformity by making the manifest
dishonest, and the cost lands on every genuine task tool.

*(2026-12-25: the decision is now close to this option: a task may start an app detached, and a task
puts files in place. The argument above no longer decides, for three reasons. The manifest is not
dishonest when the task is the short job of starting or placing something, which ends and reports a
result; it does not claim to be the app or the files. The cost does not land on every tool, because a
longer budget is declared per tool (correction 1). And `check=true` answers what a run would change
([`constraints.md` §4](../architecture/constraints.md#4-tools-that-change-live-state)).)*

### Option B: Separate manifest schema per kind
**Description:** `manifest.json` for tasks, `app.json`, `artifact.json`,
each with its own discovery pass.

**Pros:**
- Strictest possible typing per kind
- No optional fields that are meaningless for two of three kinds

**Cons:**
- Triples discovery logic for a mostly-shared field set
- `id`, `version`, `name`, `description`, `visibility` are common to all three
- Three schemas to version instead of one

**Why rejected:** Disproportionate. A discriminated union on one optional
field gets the same safety at a fraction of the cost.

### Option C: Bump to `manifestVersion: 2`
**Description:** Treat kinds as a protocol revision with `kind` required.

**Pros:**
- Forces every manifest to state its kind explicitly
- Clean break, no implicit defaults

**Cons:**
- Breaks every existing manifest and both templates for zero functional gain
- Contradicts `constraints.md` on migration paths
- The additive change is genuinely non-breaking, so the bump is unearned

**Why rejected:** Version bumps should cost something to earn; this one
buys only explicitness.

## Corrections from the Stream Deck build

*Added 2026-09-24, after building and installing
`tools/artifacts/stream-deck` against a real 93-button profile. Each item
is something this ADR asserted or assumed that the build showed to be
wrong. They are recorded here rather than edited into the text above so the
original reasoning stays legible.*

### 1. The guardrails did need relaxing

**Asserted:** "`ProcessRunner` guardrails stay strict because nothing needs
them relaxed", and Option A was rejected partly because it "requires
per-tool timeout exemptions, eroding the guardrails globally".

**Observed:** a full generate-plus-install measured **20.6s** and exceeded
the hardcoded 30s in a real `mctl run`, aborting mid-install. Check mode
alone is 10.8s. The difference is the backup copy of ~120 files and a
`Get-AppxPackage` lookup (~1.4s). The margin was 1.45x, which is why one
run succeeded and the next did not.

**Landed:** an optional `timeoutMs` on the manifest plus a `timeouts`
section in config, resolved per tool rather than globally (commit
`9ab4fef`). This is the per-tool exemption Option A was rejected for — the
rejection stands only because the exemption is declared and scoped, not
because no tool ever needs one.

### 2. Stream Deck is a live target, not a file target

**Assumed:** stream-deck is plain file generation (`spec + icons ->
.sdProfile`), in contrast to the Logi agent's "live state, not files".

**Observed:** the Stream Deck app holds every profile in memory and
**rewrites all bundles on quit**, so anything written while it runs is
silently discarded. The app must be closed for an install, exactly like the
Logi agent must be stopped. The ADR-0011 refinement applies to both cases,
not just the mouse.

### 3. The specs are JSON and the generator is PowerShell

**Asserted:** `specs/*.yaml` and `generate.js`.

**Built:** `specs/*.deck.json` and `main.ps1` with eight `lib/*.ps1`
modules.

**Why:** the profile format is itself JSON, and Windows PowerShell 5.1
ships with `ConvertFrom-Json`, `System.Drawing` (icon rendering) and
`Get-AppxPackage` (Store apps) already present. YAML would add a parser
dependency to the one tool that has to run on a machine where nothing is
installed yet — which is the bootstrap property this ADR argues for
elsewhere.

### 4. A deterministic UUID does not make adoption seamless

**Asserted:** deriving the profile UUID from its name (UUIDv5) keeps
"per-application profile bindings stable instead of duplicating on every
run".

**Observed:** true for repeated runs, but the first run produces a UUID
that differs from the pre-existing hand-made profile's. Three other bundles
referenced the old one by GUID — Teams, FileExplorer View, and the new
profile's own switcher key — and all three kept pointing at a profile that
no longer existed. They had to be repointed by hand.

Determinism solves duplication on re-run. It does not solve *taking over
from* an existing profile, and this ADR should not imply that it does.

### 5. Sibling profiles are named in the spec but stored by GUID, and names collide

**Asserted:** nothing — this case is absent from the ADR.

**Observed:** `openchild` / `profile.rotate` actions store a lowercase
`ProfileUUID`, while profile directories are uppercase `<GUID>.sdProfile`.
The generator therefore has to build a name-to-GUID map by scanning the
profiles root, and profile names are **not unique**: while the old and new
`Work` profiles coexisted, which bundle a name resolved to depended on
directory enumeration order — and that same map also selects the device
block. Now reported as a warning rather than silently resolved (`ad8e376`).

Any generator that references targets it does not itself generate has this
problem. It is not Stream Deck specific.

### 6. `requires.bin` would not have caught the dependency that mattered

**Asserted:** `requires.bin` converts "a class of confusing mid-run
failures" into one clear preflight message.

**Observed:** the hard dependency here was the Snipping Tool, a Store app.
Only an elevated process can list `C:\Program Files\WindowsApps`. In a normal
one, which is how mctl runs, a wildcard `Resolve-Path` returns zero matches
while `Test-Path` on the exact same file returns `True`. There, Store apps are
locatable only via `Get-AppxPackage`, and launching one needs both
`is_bundle: true` and the AppUserModelId — neither of which is a binary on
`PATH`.

`requires.bin` is still worth having, but preflight needs a second notion
of dependency for platform-installed apps, or it will give a clean bill of
health to a profile with dead buttons.

### 7. Profile paths, and dead data that looks like corruption

**Asserted:** nothing about profile locations.

**Observed:** profiles live in `%APPDATA%\Elgato\StreamDeck\ProfilesV3` on
the current version — earlier research had suggested `ProfilesV2`, which is
the older layout. Also, the app routinely leaves one **unreferenced page
with `Actions: null`** behind, so a live bundle legitimately has one more
page than the spec produced. Both the old and new bundles had one. A
verifier that treats a page count mismatch as corruption will report a
false positive.

### Open question 6 answered in passing

Cross-root spec discovery was resolved as **explicit config**, not
scanning: `stream-deck.packDirs` is a required config key listing the pack
directories, and the tool reads nothing it has not declared. Scanning all
roots for `*.deck.json` was not needed, and explicit dirs make it obvious
which client-owned packs live outside this repo (ADR-0009).

## Open Questions

All answered. The numbers are those of the proposal.

1. **Windows symlinks.** `strategy: "symlink"` requires Developer Mode or
   an elevated shell on Windows, the primary platform here
   (`scripts/install.ps1`). **Downgraded 2026-08-08:** Stream Deck was the
   case that made this urgent, and it is now a generator, so nothing yet
   needs live bidirectional sync. Revisit when the first artifact genuinely
   wants edit-in-place — IDE configs are the likely candidate. Default to
   `copy` until then.
   **No longer matters, 2026-12-25:** there is no `strategy` field without `mctl apply`. A tool that
   puts files in place copies them, unless it has a reason to do otherwise.
2. **`mctl apply` safety.** It writes outside `~/.m-control/` for the first
   time. Needs at minimum a `--dry-run`, and probably a backup of anything
   it overwrites. Is that v1 scope or a follow-up? Less pressing now that
   the riskiest case (a live directory the Stream Deck app rewrites on
   quit) is out of `apply` entirely.
   **Answered 2026-12-25:** both, from the first version, for any tool that writes to a live target.
   [`constraints.md` §4](../architecture/constraints.md#4-tools-that-change-live-state) requires them.
3. **The Chrome extension is a genuine misfit** — not a task, app, or
   artifact, but a thing installed into a browser profile. Model it as an
   `artifact` pointing at an unpacked-extension dir, or accept it as a
   pointer plus manual install steps? Do *not* invent a fourth kind for a
   single case.
   **Answered 2026-09-28** by [ADR-0014](0014-chrome-bridge-native-messaging.md):
   an ordinary `task` that installs a native messaging host, plus one manual
   "Load unpacked".
4. **`app` lifecycle.** Does `kind: "app"` need `mctl stop` / `mctl status`,
   or is launch-and-forget sufficient? Launch-and-forget is the smaller
   v1 and can be revisited once two apps exist.
   **No longer matters, 2026-12-25:** there is no `kind: "app"`. The hub has its own lifecycle
   (ADR-0015).
5. **Sequencing.** `kind` + `visibility` + `requires.bin` are cheap and
   unlock ADR-0009 immediately. `AppLauncher` is only needed when the
   teleprompter lands; `mctl apply` when 2–3 real artifacts exist. Ship
   the manifest fields first and defer the runtimes?
   **No longer matters, 2026-12-25:** nothing here is left to ship. The premise was also wrong: the
   accepted ADR-0009 needs none of the three fields. It separates by repo and tools root, which
   ADR-0007 already supports.
6. **Cross-root generators.** The Stream Deck generator is shared (work
   root) but its personal spec lives in the personal root — the first
   dependency that crosses a tools root. Resolve via a config section
   listing spec dirs (`tools['stream-deck'].specDirs`), via `ToolInput`
   paths, or by having the generator scan all roots for `*.deck.yaml`?
   Config is per-machine, which is where "which roots exist here" belongs.
   Preference: scan all roots, with a config override available.
   **Answered 2026-09-24:** explicit config won — `stream-deck.packDirs`.
   See "Corrections from the Stream Deck build".

## Implementation Notes

> **2026-12-25:** not a plan any more. Steps 1, 2, 4 and 5 are rejected and step 3 is deferred. The
> last sentence is wrong: ADR-0009 depends on none of them (question 5).

Suggested order, smallest useful increment first:

1. Add optional `kind`, `visibility`, `requires` to `ToolManifest`
   (`packages/core/src/types.ts`) and validate them in `validateManifest()`
   — unknown values must fail with an actionable `ManifestError` (`AGENTS.md` →
   "Code rules"), not be silently ignored.
2. `mctl list --profile work|personal` + a default profile in config.
   Filtering happens in the CLI; `discoverTools()` stays kind-agnostic.
3. Extend `mctl doctor` to check `requires.bin` via `PATH` lookup.
4. `AppLauncher` — when the first `app` tool exists.
5. `mctl apply` + `--dry-run` — when the first artifacts exist.

Steps 1–3 are additive, need no new runtime, and are the ones ADR-0009
depends on.

## Related Decisions

- **Related to:** [ADR-0009](0009-repository-topology-and-personal-work-split.md) (repository
  topology; it separates by repo and directory and does not use `visibility`)
- **Refined by:** [ADR-0011](0011-logi-options-spec-and-live-applier.md) (a generator that also applies)
- **Question 3 answered by:** [ADR-0014](0014-chrome-bridge-native-messaging.md)
- **Extends:** ADR-0003 (NDJSON protocol — `task` kind is unchanged protocol v1)
- **Related to:** ADR-0006 (multi-runtime process runner, still the only one)
- **Depends on:** ADR-0007 (config-driven discovery)
- **Superseded in part by:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)

## References

- `docs/architecture/execution-model.md` — Tool Protocol v1 spec
- `packages/core/src/discovery.ts:139` — `validateManifest()` ignores unknown fields
- `packages/core/src/runner/process-runner.ts:20` — guardrail defaults
- `packages/core/src/config.ts` — `resolveTimeoutMs()`, the per-tool budget
  added in response to correction 1
- `tools/artifacts/stream-deck/` — the build these corrections came from
- `docs/architecture/execution-model.md` — stdout/stdin rules for `task` tools
