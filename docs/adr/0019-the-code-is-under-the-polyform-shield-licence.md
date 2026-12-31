# ADR-0019: The code is under the PolyForm Shield licence

**Status:** Accepted  
**Date:** 2026-12-31  
**Deciders:** Michał + Claude  
**Tags:** licence, repository

## Context

The repository is public ([ADR-0009](0009-repository-topology-and-personal-work-split.md)), and until now its code was under
MIT. MIT lets anyone sell a copy, also under another name and without giving anything back. The owner wants others to read,
use and change the code, at work too, and does not want a competing product made of it.

This is decided now for two reasons:

- **What is published under a licence stays under it.** Each commit under MIT adds to what anybody may sell for good.
- **Most of the code is not written yet.** Phase 2, the observers of the agents and the alerts, has just begun.

Every commit so far is from the owner, from AI agents that worked for the owner, or from Dependabot. So nobody else has to
agree to the change.

## Decision

**From the commit that adds this ADR, the code is under the
[PolyForm Shield License 1.0.0](https://polyformproject.org/licenses/shield/1.0.0).**

1. `LICENSE` has the text of the licence without a change. Above it is one `Required Notice:` line with the copyright, which the
   licence asks everyone to pass on.
2. Everything published before that commit, the tags `v0.3.0` and `v0.4.0` included, stays under MIT.
3. Code of others keeps its licence and its notice, in the file or next to it: the parser from Seshboard (MIT) in
   `tools/agents/agent-status/lib/claude-sessions.js` and `packages/agents/src/claude-file.ts`, the `openspec*` skills that OpenSpec generates (MIT), and the fonts (SIL
   Open Font License 1.1). Taking code under MIT, BSD or Apache 2.0 stays possible in the same way. The icons of other products
   in `tools/artifacts/stream-deck/specs/icons/` belong to their owners.
4. The name and the logo stay outside of the licence, as before (`apps/dashboard/public/brand/NOTICE.txt`).
5. The `license` field of each workspace package says `LicenseRef-PolyForm-Shield-1.0.0`, because SPDX has no identifier for this
   licence.

## Consequences

### Positive
- ✅ Anyone may read, use, change and pass on the code. A developer in a company may use it at work without asking
- ✅ Nobody may offer a competing product made of it, not even a free one
- ✅ It can be loosened later, for one person by an agreement or for all by another licence. The other way round is not possible
  for what is already published

### Negative
- ❌ It is not open source as the Open Source Initiative defines it. Some companies allow only licences from a list, and this
  one is rarely on it
- ❌ GitHub and other tools do not recognise it and show no name for it
- ❌ "Competes" is a matter of judgment. Where someone is not sure, they have to ask
- ❌ A change from somebody else comes under this licence too, which would tie the owner's hands. Before the first one is merged,
  its author has to allow the owner to license it in other ways
  (`CONTRIBUTING.md`)
- ❌ A licence is as strong as the copyright behind it, and how far that reaches for code that an AI wrote is not settled

### Neutral
- ⚪ A copy of the MIT versions can go its own way, also as a product

## Alternatives Considered

### Option A: Stay with MIT

**Pros:** everybody knows it, and every company allows it.

**Cons:** anyone may sell a copy.

**Why rejected:** that is what the owner does not want.

### Option B: PolyForm Noncommercial

**Pros:** a clear line: no commercial use.

**Cons:** work at a company is commercial, so a developer could not use it at work.

**Why rejected:** m-control is made for the working day of a developer.

### Option C: Functional Source License (FSL)

**Pros:** it allows use inside a company in so many words, forbids a competing product, and is used by known companies.

**Cons:** each version becomes MIT or Apache 2.0 after two years.

**Why rejected:** it gives away later what can still be given away at any time. It is the first choice if Shield turns out to be
too strict.

### Option D: A private repository

**Pros:** nothing can be copied.

**Cons:** nobody can read it, and CI minutes are limited there, and cost money beyond that.

**Why rejected:** the owner wants the code to be readable.

## Related Decisions

- **Related to:** [ADR-0009](0009-repository-topology-and-personal-work-split.md) (why this repository is public, and what must
  not be in it)

## References

- [PolyForm Shield License 1.0.0](https://polyformproject.org/licenses/shield/1.0.0), and
  [its source](https://github.com/polyformproject/polyform-licenses)
- [Functional Source License](https://fsl.software)
