# Proposal

## Why

The hub has a gate, a sign-in and an event stream, and nothing that a person can look at: no page exists, so nobody has
ever signed a browser in. B-105 was sized as an M for "the shell with its layout modes". Since then it took on the page
of the sign-in with `mctl hub open` (B-114, B-118), the client of the stream (B-115), the notices of the hub (B-119) and
the whole Angular workspace with its changes to the checks of the repo (B-103). Together that is nine to eleven agent
sessions, so it is cut here, and this change is the first part.

## The cut

Four parts, each of which leaves `main` releasable. [design.md](design.md#the-cut) has the reasons, the place of every
sentence of the item, the best alternative and what one item would cost.

| Part | What | Size | Waits for | What the owner sees |
|------|------|------|-----------|---------------------|
| **B-105** (this change) | The workspace `apps/dashboard`, the hub serves its page (also from an installed version), `mctl hub open`, the sign-in | M | — | `mctl hub open` opens the browser on a page with the logo and the version, which says "signed in" |
| **B-123** | The page follows the stream: reconnect, never calm with old data, loads itself again for another version, the notices of the hub | M | B-105 | The page says at once when the hub is gone, and tells what was wrong at its start |
| **B-124** | The shell: layout modes, navigation, theme switch, the logo of each layout, PWA manifest | M | B-105 | The three screens and the low window, light and dark |
| **B-125** | The tile, large and compact, tooltips for cut names, the kitchen sink, and `pnpm look` on real components | M | B-124 | Every status at every size, checked in every font |

B-123 and B-124 can run next to each other. Not a part of B-105, but found on the way and suggested as **B-126** (S):
`mctl hub devices`, to list and remove a device. [design.md](design.md#12-devices-only-grow-b-126) says why it is not
here.

## What Changes

- **`apps/dashboard` exists:** an Angular 22 application without zones, with one page. `pnpm verify` builds, lints,
  type-checks and tests it, and `pnpm build` builds the tokens and the page before the hub.
- **The hub serves that page at `/`,** and the files that it names, and nothing else outside of `/api`. It holds them
  in memory from its start, so it still runs when its version folder is gone. An installed version brings its page.
- **The page is public, but only as a page:** anybody on this machine can load it, because a browser has no credential
  yet when it does. It cannot be shown in a frame, loads nothing from elsewhere, runs no script that is not a file of
  the hub, and is never taken from a cache without asking the hub.
- **`mctl hub open`** asks the hub for a one-time code, writes a small file that only the user can read, and opens
  that file in the default browser. The page trades the code for a credential and keeps it in the storage of that
  browser. `--at=<address>` leads to a dev server on this machine, and `--no-browser` only writes the file.
- **The page says what is true:** signed in, not signed in and what to do, the code was refused, or the hub does not
  answer. A page that is signed in does not spend a new code, so opening the dashboard every day adds no device.
- **The logo and the version** of the hub are on that page; a hub of a checkout says `-dev`.

**Not part of this change:** everything in the table above from B-123 on. After this change the page checks its
credential once when it loads, and does not follow the stream.

## Capabilities

### New Capabilities

- `dashboard`: what the page does that a user can see. Here: how it signs in, what it keeps, and what it says.

### Modified Capabilities

- `hub-api`: the page and its files, who gets them, the headers that protect it, and that an unknown path stays what it
  was.
- `hub`: the page is held in memory, a hub without a page says so, and the trial of a version tries the page.
- `cli`: `mctl hub open` and its two options.
- `installation`: a version brings its page.

## Impact

- **Code:** about 350 lines in `apps/dashboard`, 150 in `apps/hub`, 150 in `apps/mctl`, 120 in scripts and configs; tests
  about 600. A prototype of the hub part, in a copy outside of the repository, served a built Angular page that signed
  in and read the stream (`design.md`, "What was tried").
- **Dependencies:** Angular 22.3 with its build and lint packages, about 300 packages to build and test and five at run
  time (`@angular/core`, `common`, `platform-browser`, `rxjs`, `tslib`). `jsdom` for the component tests. No new one in
  the hub or in `mctl`. Four `allowBuilds` entries set to `false`. The implementer quotes `pnpm audit`.
- **CI:** measured on the runners with a small Angular application (`design.md`, "Least sure", point 3): about 40 to 60 s
  more on the Windows job "checks" and 30 to 40 s more on Ubuntu. No browser is downloaded: the page is opened in the
  Chrome of the runner, as `pnpm look` does.
- **The contract** between the hub and its clients does not change: no route, no shape, no version.
- **Between versions:** a hub from before this change has no page, and `mctl hub open` says so. An older `mctl` does not
  know `open`.
- **Documents:** `README.md` and `QUICKSTART.md` (how to open the dashboard), `CONTRIBUTING.md` (the new steps),
  `AGENTS.md` (the table of folders and the commands), a new `apps/dashboard/AGENTS.md`, the guides of `apps/hub`,
  `apps/mctl` and `packages/tokens`, `docs/ROADMAP.md` §3, a dated note in ADR-0017, `CHANGELOG.md`.

## Questions for the owner

1. **The cut: four parts, as in the table?**
   - **a) Yes (advice).** Each part is two or three sessions, can be verified alone, and nothing is built to be thrown
     away except about forty lines of this part, which B-123 replaces. You see something after each part.
   - b) Three parts: B-124 and B-125 as one. One gate less, but that part is four or five sessions, which the backlog
     calls an L, and the kitchen sink waits for the review of the layout.
   - c) One item. Nine to eleven sessions on one branch, and one review for the gate of the hub and for the look of a
     tile. The questions about the look of B-123 and B-124 would have to be answered now, without a page to look at.

2. **Your logo in a public repository under the MIT licence: under which terms?** The four logo files are already
   named in `docs/design/mockup.html`, and their shapes are in the mockup since 2026-12-24. Nothing in the repository
   says today that the logo is anything else than MIT. The list of files, with a yes or a no for each, is in
   [design.md](design.md#the-brand-kit).
   - a) As everything else: MIT. Anybody may use the logo, also for something that is not m-control.
   - **b) In the repository, with one sentence in `README.md` and a short text next to the images (advice):** the
     code is MIT, the name and the logo are yours and not part of that licence. A fork then has to use its own. This is
     what most projects with a logo do. **`LICENSE` itself stays as it is:** GitHub and other tools recognise a licence
     by comparing that file, and with a sentence more the repository may no longer be shown as MIT.
   - c) Not in the repository. The build takes the files from a folder that the config names, and a page built without
     them shows the name as text. Nobody else gets the logo, but an install from a fresh clone has none either, and
     the build has one more way to differ between machines.

   **What no option can do.** The shapes of the logo are in `docs/design/mockup.html` since 2026-12-24, in a
   repository that says MIT and nothing else. A sentence now makes clear what holds from now on. It may not take back
   what was given with those commits. This is no legal advice; if the logo matters as a mark, ask somebody who gives
   it.

   **And with b: should the same text cover the logo in the mockup?** The advice is yes, in one more sentence of the
   same text: it costs nothing and leaves no doubt about which copy is meant.

3. **The page of this part has no design. Build it as described, without a mockup?** It is one centred column on the
   ground of the theme: the full logo, below it the version, then one line that says how things are, and below that
   what to do. For example: "Signed in since 30 December." or "Not signed in. Run
   `mctl hub open` in a terminal." or "The hub does not answer. Start it: `mctl hub start`". It follows light or dark
   of the system. No button, because nothing can be done on it yet.
   - **a) Yes (advice).** B-124 replaces it with the shell, and the words move into it. A mockup would be drawn for a
     page that lives for one part.
   - b) A mockup first, as an image in the pull request, before any code.

**Decided here, say so if you want it otherwise:** `mctl hub open` starts no hub; it says `mctl hub start` when none
runs (B-108 needs both in one step at logon and decides there). Safari is not tried in CI before Phase 7. The page uses
no service worker.
