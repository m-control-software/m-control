# ADR-0009: Repository Topology — GitHub Org and Multiple Tool Roots

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Michał + Claude
**Tags:** architecture, distribution, repo-structure, security

> **Superseded in part by [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md):**
> the agent dashboard and the notification center do not get their own repos. They become the hub
> and the dashboard in this monorepo.
>
> **Accepted 2026-12-24**, with three buckets instead of two and answers to all open questions. The
> Decision and the Open Questions as first proposed are in this file at commit `704bc8f`. Context,
> Consequences and Alternatives are the reasoning of 2026-08-05, left as written apart from dated
> notes. Three things in them no longer hold: the two-way split into personal and work; the SaaS
> path, which [ROADMAP §1](../ROADMAP.md#1-goal) drops; and "transferable to a new machine in one
> step", which rule 5 gives up for now. Plans, prices and limits are as of August.

## Context

m-control was scoped as a developer-productivity orchestrator. The actual
intent is broader: a single personal "control center" holding both
personal and work tooling, transferable to a new machine in one step.
The recurring pain is migration — every client or employer change means
manually reassembling a toolset scattered across a dozen places.

Concrete inventory driving this (existing + planned):

| Tool | Shape |
|------|-------|
| `agent-status` (already in `tools/agents/`) | one-shot process |
| yt-dlp / YT-Music downloader + Chrome extension | one-shot + browser artifact |
| Notification center (Google Calendar API) | one-shot poller + desktop UI |
| Teleprompter (Electron) | long-running GUI app |
| AI agent status & cost dashboard (Electron) | long-running GUI app |
| Claude/Cursor skills, hooks, MCP wiring | inert files applied to a target |
| IDE configs | inert files applied to a target |
| Stream Deck profiles, MX Master 4 config | spec in git, config generated from it (ADR-0010) |

Forces at play:

1. **The "one bucket violates SRP" objection is misapplied.** SRP governs
   modules, not repos. A repo is a *distribution and lifecycle* boundary.
   The useful test is: shared release cadence (yes), shared runtime host
   (yes, `mctl`), shared audience (no — personal vs work), shared
   secret/permission boundary (no). Two yes, two no maps to one engine
   with N tool roots — not one bucket, and not twelve unrelated repos.
2. **The split must survive sharing.** The stated requirement is to hand
   someone the work toolset with the personal half removed. Runtime
   filtering cannot deliver that: the files and the git history still
   ship. Sharing is a distribution-time problem, and the only boundary
   git respects is the repository.
3. **`docs/VISION.md` targets a SaaS product.** Personal tools committed
   to this repo's history make the engine un-shippable without rewriting
   history first.
4. **The cost curve is asymmetric.** Splitting now is a directory
   decision. Splitting in a year is `git filter-repo` surgery across two
   years of commits.
5. **ADR-0007 already built the mechanism.** `paths.toolsRoots` is an
   array, `discoverTools()` scans multiple roots with first-root-wins on
   id collisions, and precedence is `M_CONTROL_TOOLS_ROOT` >
   `paths.toolsRoots` > repo fallback. Personal tooling does not need to
   live *in* this repo to be *in* the control center.

## Decision

**Every piece of material belongs to one of three buckets, and the bucket decides where it lives.**

| Bucket | What belongs in it | Where it lives |
|--------|--------------------|----------------|
| Generic | Useful to anyone, and names nobody | `m-control`: this repo, public |
| Personal | The owner's own, unrelated to a client | `m-control-personal`: a private repo |
| Client | Shows a client's or an employer's names, repos, environments, endpoints or process | The client's own directories, never in a repo of ours |

A tool can be generic while its settings are not. Then the code lives here, and the names and
tokens stay in the config of the machine.

The proposal had two buckets, personal and work, with work tools in this repo. That left client
material without a home. Whether it may live in a repo of ours is a question of contract, not of
architecture, so it stays where it is and mctl is pointed at it. Leaving a client then means
deleting config lines.

1. **The split is a boundary between repos and directories**, joined at run time through the config:
   `paths.toolsRoots` for tools, and a tool's own key, such as `packDirs`, for its specs.
   Manifest-level `visibility` (ADR-0010) could only filter a list. It is not the sharing mechanism.
2. **A heavyweight app outside the control center lives in its own repo and ships Releases**, such
   as the teleprompter. Its build output is never committed to a tools repo, because that would add
   hundreds of MB to every clone. The proposal said the same of the agent dashboard and the
   notification center; ADR-0015 replaced that. How mctl starts such an app is open in ADR-0010.
   *(2026-12-25: answered there. mctl does not start it; a shortcut or a Stream Deck key does.)*
3. **`m-control` stays free of personal and client material, in every commit.** It is public, in the [`m-control-software`](https://github.com/m-control-software) organization, so its
   whole history is published.
4. **Credentials stay in plaintext in `~/.m-control/config.json` for now, and the hub never copies
   or syncs them.** This also holds for a project's `.m-control/config.json`.
   - For the hub, the rule covers the credentials in the config and those that it reads from an
     agent's files. It does not cover the ones that the hub itself issues to its clients (ADR-0015,
     "Trust").
   - The hub **may** read the config into memory, hand a tool the keys that its manifest declares, on
     stdin as `mctl run` does, and use a credential to sign in to the service it is for.
   - The hub **must not** write a credential anywhere else (its database, logs, audit records,
     backups), send it to the dashboard, the CLI, a hook, another device or another hub, or sync the
     config file. Its API may say that a key is set, never its value.
   - No repo holds credentials, `m-control-personal` included.
   - Encrypting them with SOPS and age stays an option, for when they have to travel between
     machines. That would change this rule and `constraints.md` §3.
5. **The repos are independent clones, joined by hand.** On a new machine: clone, run the installer,
   and add the other directories to the config. No submodules, and no `mctl sync` for now.
   Reconsider with a second machine or a third repo.

## Consequences

### Positive
- ✅ Sharing the work toolset becomes "here's the repo" — no filtering,
  no history laundering, no risk of leaking a personal tool
- ✅ Engine stays shippable for the SaaS path in `docs/VISION.md`
- ✅ Requires no change to `@m-control/core` — ADR-0007 already supports it
- ✅ Personal and work repos get independent access grants
- ✅ Clean handoff if the org ever becomes a business entity

### Negative
- ❌ Multiple repos to clone and keep in sync on a new machine — makes a
  `mctl sync`/bootstrap step necessary rather than optional *(2026-12-24: not yet, see rule 5)*
- ❌ Cross-repo CI needs a PAT or GitHub App token; Actions' default
  `GITHUB_TOKEN` is scoped to a single repo
- ❌ Changes spanning engine + personal tool need two commits in two repos
- ❌ Free org does not enforce rulesets/branch protection on private repos
- ❌ *(2026-12-24)* Any program that runs as the user can read the plaintext credentials
- ❌ *(2026-12-24)* The credentials and the list of directories have to be set again by hand on every
  new machine

### Neutral
- ⚪ Repo transfer preserves history, issues, PRs and leaves URL redirects
- ⚪ Solo today, so per-user pricing is effectively a flat $4/month if
  Team is ever needed
- ⚪ `tools/` in this repo remains the work/shared root — no move required
  *(2026-12-24: the generic one)*

## Alternatives Considered

### Option A: One repo, runtime filtering only
**Description:** Everything in `m-control`, separated by `visibility` in
the manifest and a profile setting.

**Pros:**
- Simplest possible clone story — one repo, one command
- No cross-repo CI tokens, no sync step

**Cons:**
- Does not satisfy the sharing requirement at all — files and history ship regardless
- Blocks open-sourcing or shipping the engine
- Secrets and personal data accumulate in a history that cannot be un-shipped

**Why rejected:** It solves the convenience half of the problem and none
of the sharing half, which is the half with the asymmetric cost curve.

### Option B: Separate repos, no organization
**Description:** Keep repos under the personal account with a naming
convention (`m-control`, `m-control-personal`, …).

**Pros:**
- Zero setup; works today
- Same isolation properties as the org layout

**Cons:**
- No shared namespace or single landing page
- Access grants are per-repo on a personal account — clumsier to give a
  colleague the work repo only
- Awkward to hand off if this becomes a product

**Why rejected:** The org is free and removes these frictions. Keeping
this as the fallback if org setup proves annoying — the *repo split* is
the load-bearing decision, the org is packaging.

### Option C: Monorepo now, `git filter-repo` when sharing is needed
**Description:** Defer the split; extract the work subset if the day comes.

**Pros:**
- Fastest path today
- Avoids the split if sharing never actually happens

**Cons:**
- History rewrite across years of commits, with high odds of leaking
  something on the first attempt
- Secrets committed before the split stay in the extracted history unless
  every one is found
- Blocks the SaaS path until performed

**Why rejected:** This is precisely the asymmetric cost the split exists
to avoid.

## Open Questions

The numbers are those of the proposal.

1. ~~**Secrets handling.**~~ **Answered 2026-12-24: (c), rule 4.** A private repo is an
   access-control boundary, not a secrets boundary: every collaborator gets full history, and
   rotation does not erase the old value from `git log`. It would also break `constraints.md` §3,
   which allows no tokens in files under version control. The options were (a) **SOPS + age**, which
   encrypts JSON *values*, keeps the structure diffable and needs one age key per machine;
   (b) plaintext in a private repo, accepting the above; (c) no secrets repo, so
   `~/.m-control/config.json` stays manual per machine. The proposal preferred (a). With one machine
   in use (D-01 in the [ROADMAP](../ROADMAP.md#5-decision-register)), nothing has to travel yet.
2. ~~**Org name.**~~ **Answered 2026-08-08:** `m-control-software`.
3. ~~**Is `m-control` public or private at the start?**~~ **Answered: public, under MIT.** Rule 3.
   *(2026-12-31: still public, now under PolyForm Shield: [ADR-0019](0019-the-code-is-under-the-polyform-shield-licence.md).)*
4. ~~**Transfer timing.**~~ **Done:** the repo is in the organization.
5. ~~**How are sibling roots assembled?**~~ **Answered 2026-12-24: by hand, rule 5.** The options
   were git submodules inside `m-control`, independent clones with a `mctl sync` command that reads
   `paths.toolsRoots`, and independent clones joined by hand. Submodules couple the repos back
   together, and a public repo would then carry one that nobody else can fetch. A sync command saves
   a few `git pull`s, but has to handle local changes, directories that are not repos, and client
   repos that it must not touch. The proposal preferred clones with the sync command. With two repos
   and one machine, that command is not worth it yet.

## Implementation Notes

Facts as of 2026-08-05, before this repo became public. They are not kept up to date. The limits for
private repos no longer concern `m-control`, and the CI budget is now in
[ROADMAP §7.5](../ROADMAP.md#75-moderation-the-ci-budget).

- **GitHub Free for organizations:** unlimited public and private repos,
  unlimited collaborators, 2,000 Actions minutes/month for private repos,
  500MB Packages storage.
- **Rulesets and branch protection are not enforced on private repos on a
  Free org** — public repos only until GitHub Team ($4/user/month). Team
  also adds multiple PR reviewers, CODEOWNERS, draft PRs, Pages and wikis
  on private repos, 3,000 Actions minutes, 2GB Packages.
- **This costs nothing today.** Per ADR-0012 (which superseded ADR-0005) the
  workflow is short-lived branches merged into `main` while solo, no
  self-PRs — CI runs on `main` but nothing depends on *required* status
  checks or required reviewers. That
  changes the day someone else is onboarded onto the work toolset.
- **Free orgs cap external collaborators on private repos at 3.** Directly
  relevant to the sharing requirement: handing the work toolset to more
  than three people means either making `m-control` public or paying for
  Team. Another argument for keeping the shareable repo free of anything
  personal, so public stays an option.
- **Actions minutes are the thing to watch**, not repo count: Electron
  build matrices burn the 2,000-minute allowance fast (Windows runners
  bill at 2x, macOS at 10x). Another reason app builds belong in their own
  repos with their own budgets.
- **CI must be path-filtered** before the third heterogeneous tool lands.
  One workflow running `typecheck`/`lint`/`build` across TypeScript, Python
  tools, an Electron app, and a browser extension gets slow and noisy.

Migration path is additive — no code change is required for the split
itself. Adding a personal or client root is a one-line edit to `paths.toolsRoots`.

## Related Decisions

- **Depends on:** ADR-0007 (config-driven tools roots — supplies the multi-root mechanism)
- **Related to:** ADR-0010 (tool kinds and `visibility` filtering)
- **Related to:** [ADR-0012](0012-trunk-based-on-main.md) (branching, replaced ADR-0005 — why Free-plan rulesets don't bite yet)
- **Related to:** ADR-0004 (CLI distribution strategy)
- **Superseded in part by:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md)

## References

- [GitHub Pricing](https://github.com/pricing)
- [About rulesets — GitHub Docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
- [Rulesets not enforced on Free private repos (community discussion)](https://github.com/orgs/community/discussions/184363)
- [Private repositories with unlimited collaborators (changelog)](https://github.blog/changelog/2020-04-14-private-repositories-with-unlimited-collaborators-available-to-all-github-accounts-and-changes-to-github-paid-plans/)
- [GitHub's plans — GitHub Docs](https://docs.github.com/get-started/learning-about-github/githubs-products)
- [`constraints.md` §3](../architecture/constraints.md#3-security-and-data): the rules on secrets and on personal and client data
