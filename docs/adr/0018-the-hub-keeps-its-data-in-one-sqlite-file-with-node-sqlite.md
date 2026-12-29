# ADR-0018: The hub keeps its data in one SQLite file with node:sqlite

**Status:** Accepted  
**Date:** 2026-12-29  
**Deciders:** Michał + Claude  
**Tags:** hub, storage, installation

## Context

The hub forgets everything when it stops. A record of the devices that were added has to survive a restart, and so
do the keys of actions, so that one that is sent twice runs once. Later items bring shared settings (B-111), what was
acknowledged (B-209) and todos that must never be lost (B-405). This is D-09 of the
[decision register](../ROADMAP.md#5-decision-register).

What the choice has to fit:

- The hub is one file, and an installed version is a copy of one commit
  ([ADR-0016](0016-versioned-install-separate-from-the-checkout.md)). Dependencies run no install scripts.
- An older and a newer hub open the same data, after an update and after a rollback.
- One user, one machine, a few writes a minute. A disk can be full, and Windows lets a scanner hold a file.

## Decision

**One SQLite file, `hub.db`, in the state folder, opened with `node:sqlite`.** Only
`apps/hub/src/adapters/store/` knows SQLite, which `pnpm boundaries` checks. The rest of the hub uses interfaces in
`apps/hub/src/app/`.

- **`node:sqlite` is part of Node**, and a release candidate since 24.15.0. So m-control needs Node 24.15.
- **Durable before fast:** the journal is `WAL` with `synchronous = FULL`, so a change is on the disk when the call returns.
- **A change of the layout happens in one transaction, after a copy was made.** Each change says whether it only adds.
  While it does, an older hub goes on with the store after a rollback. Otherwise that hub does not start, and names the
  ways on that exist.
- **Only a wrong content is damage.** The hub sets that file aside, starts with an empty one, and tells the user in four
  places without being asked. It has to be wrong for a second without a change, so a file that is still being copied does
  not count. A file that cannot be opened or written is left alone, and the hub does not start.
- **Little goes in:** no title, no branch, no body, no credential. Devices stay in `devices.json`, so that a failed
  change of the store signs nobody out.

What the hub does in each case is in the [spec](../../openspec/specs/hub/spec.md). The measurements and every case are in
the design of the change `b-119-store-and-actions`.

## Consequences

### Positive
- ✅ No package, no native build, and the hub stays one file
- ✅ Several changes happen together or not at all, with one mechanism for every later item
- ✅ A failed update leaves the old hub the store that it knew
- ✅ The file can be read with any SQLite tool while the hub runs

### Negative
- ❌ `node:sqlite` is synchronous: while a statement runs, the hub answers nobody. So only small statements, an index for
  every table that grows, and old rows go in batches
- ❌ It is a release candidate, so its interface can still change with a version of Node
- ❌ A copy of `hub.db` alone, made while the hub runs, misses the latest changes. The README says how to copy it
- ❌ Damage in `hub.db-wal` can go unnoticed. After a kill the latest changes are only there, and SQLite takes a wrong
  checksum for the end of the file. So the hub goes on without the changes from there on, and does not know it. The check
  at a start covers `hub.db`
- ❌ The state folder has to be on a local disk
- ❌ A full disk or another program that locks the file keeps the hub from starting

### Neutral
- ⚪ The name `hub.db`, the table `store` and "only adds" as the normal case are a contract between versions from now on

## Alternatives Considered

### Option A: `better-sqlite3`

**Pros:** used widely for years.

**Cons:** a native program, built or downloaded by an install script, which this repository forbids. The hub would not be
one file any more.

**Why rejected:** it gives nothing here that `node:sqlite` does not.

### Option B: SQLite as WebAssembly

**Pros:** a package without scripts, and the same file format.

**Cons:** a second file next to the hub, or a larger one. Durable writes to a real file are its weak spot.

**Why rejected:** durable writes are the reason for a store. It is the first way out if `node:sqlite` disappoints: the
file stays the same, and only one folder of code changes.

### Option C: Plain files, as `devices.json`

**Pros:** readable, and no new idea.

**Cons:** two files cannot change together. Every later item would bring a format with its own rules for a crash, a rename
on Windows and two versions.

**Why rejected:** enough for this item alone, and not from B-209 on.

## Related Decisions

- **Depends on:** [ADR-0016](0016-versioned-install-separate-from-the-checkout.md) (one file, two versions, `--check`)
- **Related to:** [ADR-0015](0015-control-center-a-hub-with-clients-in-this-monorepo.md) (the hub, and what a device may
  do), [ADR-0009](0009-repository-topology-and-personal-work-split.md) (credentials are never copied)
