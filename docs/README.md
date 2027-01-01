# m-control Documentation

Where to find what, and how the documentation is kept honest.

## Start here

**Working on the code (human or AI agent)?**
1. [AGENTS.md](../AGENTS.md): layout, commands, contracts, procedures (skills), code rules. `packages/core`, `packages/contracts`, `packages/agents`, `packages/tokens`, `apps/hub`, `apps/mctl` and `tools` have a guide of their own
2. [ai/PROJECT-CONTEXT.md](ai/PROJECT-CONTEXT.md): where the project stands, and where to look
3. [architecture/constraints.md](architecture/constraints.md): the hard rules, and which of them are enforced where

**Planning or picking up work?**
1. [ROADMAP.md](ROADMAP.md): the control-center plan: phases, target architecture, open decisions
2. [../BACKLOG.md](../BACKLOG.md): every work item and its status (`pnpm backlog`)
3. [prompts/](prompts/): prompts the owner runs on their own machines or in separate agents
4. [research/](research/): what other projects do, and what we take from them
5. [design/](design/): the approved dashboard design, with a clickable mockup

**New to the project?**
1. [VISION.md](VISION.md): why m-control exists, and what it will never be
2. [architecture/OVERVIEW.md](architecture/OVERVIEW.md): how it's put together
3. [../QUICKSTART.md](../QUICKSTART.md), then [../ONBOARDING.md](../ONBOARDING.md)

**Making an architectural change?**
1. [architecture/constraints.md](architecture/constraints.md): non-negotiable rules
2. [adr/](adr/): past decisions; ADR-0015 is the control center architecture
3. The `change-contract` and `write-adr` skills (`AGENTS.md` → "Procedures (skills)")

## Layout

```
docs/
├── README.md               👈 You are here
├── VISION.md               Why it exists, for whom, what it will never be
├── adr/                    Architecture Decision Records (pnpm new:adr creates one)
├── prompts/                Prompts to run elsewhere: machine checks, market research
├── research/               Merged market and code research, dated
├── design/                 Approved dashboard design: brief, mockup, images
├── architecture/
│   ├── OVERVIEW.md         Component map, run flow, shapes of tools
│   ├── constraints.md      ⚠️ The hard rules + what enforces them
│   └── execution-model.md  How a run works inside, and why
├── ai/
│   ├── PROJECT-CONTEXT.md  State of the project for a new session
│   └── CODING-GUIDELINES.md  Style and patterns beyond the hard rules
└── archive/                Superseded pre-monorepo designs; history only
```

Outside `docs/`: `AGENTS.md` (canonical agent guide), `REVIEW.md` (what a
reviewer checks), `LESSONS-LEARNED.md` (why things changed), `CHANGELOG.md`,
`.claude/skills/` (procedures). Tool-specific docs live with the tool:
`tools/<category>/<id>/README.md`, plus `docs/` inside larger tools (e.g.
`tools/artifacts/stream-deck/docs/spec-format.md`).

## Finding what you need

| I want to… | Go to |
|------------|-------|
| Add a tool | `add-tool` skill; [tools/AGENTS.md](../tools/AGENTS.md) → "Adding a tool" |
| Change the manifest, protocol, config or CLI | `change-contract` skill |
| Know what a tool and `mctl` can rely on | [../openspec/specs/](../openspec/specs/) |
| Understand how a run works | [architecture/execution-model.md](architecture/execution-model.md) |
| Know why we chose X over Y | [adr/](adr/) |
| See how the dashboard should look and behave | [design/](design/) |
| Record a decision | `write-adr` skill (`pnpm new:adr`) |
| Review a change | [../REVIEW.md](../REVIEW.md) |
| Record a mistake so it isn't repeated | [../LESSONS-LEARNED.md](../LESSONS-LEARNED.md) — and, if it can be checked, a test |
| See what changed | [../CHANGELOG.md](../CHANGELOG.md) |
| Branching, CI, releases | [../CONTRIBUTING.md](../CONTRIBUTING.md), `release` skill |

## Keeping docs honest

1. **One source of truth per topic.** Link to it; don't restate it. Restated
   rules are what went stale here before (`LESSONS-LEARNED.md`, 2026-09-25).
2. **If it can be checked, check it** instead of writing it down: a test in
   `test/`, a lint rule, or a script. `test/docs.int.test.ts` already fails on
   broken links, quoted paths and sections that don't exist, and unindexed skills.
3. **Docs match the code.** A doc that describes something the code doesn't do
   goes to `archive/`, or gets fixed in the same change.
4. **Why over what.** The code shows what; docs explain why.
5. **Update in the same change**, not afterwards. Which doc to update for
   which change: `AGENTS.md` → "Decisions and docs".
