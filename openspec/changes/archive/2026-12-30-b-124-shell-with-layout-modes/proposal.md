# Proposal

## Why

The page of B-105 is one centred screen that says whether this browser is signed in. Nothing of the approved design is
there yet: no layout for the strip, the desktop or the ultrawide, no way to choose dark or light, no place for a
board, and the page cannot be installed as an app. B-125 needs a layout to put a tile into, B-111 needs a place for its
settings, and B-123 needs places for its notices.

## What Changes

- **The page chooses one of three layouts by its window:** the strip, the desktop or the ultrawide, by the ratio of
  width to height, and the strip also for a wide window that is low. A unit never gets smaller than 4 px, so the
  smallest text is 14 px in every window. A layout is held for 5 % around a border, so it does not flip while a window
  is dragged.
- **The shell of the design:** the lane on the left in every layout, and the place of the board. On the desktop and
  the ultrawide a bar on top with the logo, the version, the row of tabs with "Agents" alone, the way to the settings
  and the clock; on the strip these are in the foot of the lane, with the symbol and without tabs. In a window that is higher than wide the lane stands above the board.
- **Brightness: system, dark or light,** for this screen only, kept in the browser, set before the first paint, and
  the same in every window of that browser at once.
- **Places after `#`:** the board at `#/`, the settings at `#/settings/appearance`, and a plain "no such place" for
  anything else. A code that arrives after `#` in a tab that is open already is taken out of the address at once.
- **The logo is drawn with the colours of the theme,** so it follows the brightness, has one colour in Signal and on an
  alert, and needs no file per ground.
- **The page can be installed as an app** from Chrome and Edge: a manifest, four icons, and a bar of the app's window
  that follows the brightness. The hub serves `.png` and `.webmanifest`.
- **The first day is said plainly:** no agent can be read yet, and the page says so and promises nothing.

**Not part of this change:** a tile or a board (B-125); the lane's content (B-209); themes, fonts and motion, Keyboard
and About (B-111); what the page says when the hub is gone, and the notices (B-123: this change gives them their places in the lane and over the board); a
layout for phones (Phase 7); a service worker (decided against in B-105).

## What a user notices

The owner's yes to this proposal is also the go for the merge, when the result is this list:

1. On the Xeneon the page is the strip: a lane on the left with the symbol, the version, the clock and one button in
   its foot, and one large area. On a 16:9 monitor and on an ultrawide the lane has no foot, and a bar on top has the
   full logo, the version, the tab "Agents", the button and the clock.
2. A window that is dragged narrower or lower changes its layout at the borders of [the table](design.md#1-which-layout),
   once, and text never gets smaller than 14 px. 844 × 300 looks like a small strip.
3. One tap leads to where the brightness is changed: Settings, Appearance. Dark or light applies at once, survives a reload
   without a flash of the other one, and a second window of the same browser follows within a second.
4. The logo is dark on light and light on dark, also when the brightness is not the one of the system.
5. The board says that no agent can be read yet, in one plain statement, and never "Nothing needs you". The lane says "No agents".
6. Chrome offers to install the page. The installed app has the icon of the kit, opens without an address bar, and
   its bar on top has the colour of the page. It is signed in when that browser was.
7. `http://127.0.0.1:<port>/#/settings` opens the settings, the back button of the browser leads back, and an address
   that names no place says so and offers the board.
8. A browser that is not signed in sees the same shell, and in place of the board what the page of B-105 says today.

## Questions for the owner

**Answered on 2026-12-30: 1 B, 2 B, 3 B, 4 A, 5 A.** For the first one the owner chose against the advice: more places
will come soon, so the row of tabs is there from the first day. Each other tab comes with the item that makes its place.

Pictures: `q1-navigation.png` to `q5-portrait.png`, and `shell-*.png` for the shell as proposed (advice taken in each).

1. **The navigation on the first day.** The design has Agents, Today, Reviews and Tools in the bar of the desktop.
   None leads anywhere yet. **A:** no tabs until a second place exists. **B:** "Agents" alone, as the current one.
   **C:** all four, three dimmed. *Advice: A.* B-111 says "do not show a section before it works", and a single tab
   is a label, not a choice. The tabs come with the item that brings the second place.
2. **Where the brightness is switched until B-111.** **A:** one button that steps through System, Dark, Light, in the
   bar and in the foot of the lane; B-111 takes it away again. **B:** the Settings button of the design, and behind it
   the page Appearance with the one row Brightness; B-111 adds the rest to the same page. *Advice: B.* Nothing is
   thrown away, the button sits where the design has it, and the page has a second real place, so the places after `#`
   are proven by use. It costs about a third of a session more, and keeps this item at the upper end of an M.
3. **What the board says while no agent can be read.** The empty states of the design lead to Settings → Agents, which
   does not exist before Phase 2. **A:** the empty page of the design with its list of four agents, each "Not in this
   version". **B:** one plain statement. **C:** only what is true of this browser: the logo and "Signed in since …".
   *Advice: B.* A names three agents that no item of Phase 1 or 2 brings, which is a promise. C says nothing about
   why the board is empty.
4. **The one fixed colour of the installed app.** While the page runs, the bar of the app's window follows the
   brightness in both options (tried). The fixed colour of the manifest shows for a moment at each start, before the
   page has drawn itself. **A:** `#0C0D10` as in the kit, twice; the file stays byte for byte yours. **B:** `#1A2329`,
   the dark ground of Panel; two lines of the file change. *Advice: A.* It is the brand's dark, seen for a moment, and
   a file that is unchanged can be compared with the kit by a test.
5. **A window that is higher than wide,** which is also half of a 16:9 monitor (960 × 1040). The layout for phones is
   reserved. **A:** the desktop layout, with the lane above the board.
   **B:** a sentence that asks for a wider window. *Advice: A.* B hides a wait from somebody who has snapped the
   window to half a screen. A phone itself stays unsupported until Phase 7: below 640 × 240 px the page scrolls.

**Decided, say so if not:**

- The item says "theme switch (system, light, dark)". The design calls that brightness, next to the six themes; this
  change uses the word of the design. The themes come with B-111.
- The clock of the design is in the shell, in the form of the browser's language.
- The settings can be opened by a browser that is not signed in: brightness needs no hub.
- The two files of the symbol are committed unchanged and stay the reference: a test compares the logo that the page
  draws with them. The page itself draws the logo, so that it can follow the theme.
- **No one-colour logo is made.** The tokens have had the colours for it since B-102: in Signal and on an alert the
  two parts of the logo get the same colour by themselves. Nothing is left for a later item.
- The smallest unit is 4 px, in `packages/tokens`, for every layout. On the Xeneon it is never reached (4.8 px at
  150 %).
- An installed app whose hub does not run shows the browser's own "This site can't be reached" with a Reload button
  (tried). Without a service worker nothing else is possible, and B-105 decided against one.

## Where the item is wrong, too large or too early

- **"Navigation" has nothing to navigate to.** What this change can honestly build is the frame, the places after `#`
  and one way to one other place. That is question 1 and 2. The tab "Agents" is
  the link to the board.
- **It reads as a change of the page only, and it changes the hub:** the hub refuses to serve a page with a file type
  that it does not know, and it knows neither `.png` nor `.webmanifest` (tried: such a hub starts and answers 503).
- **The colour of the manifest matters less than the item thinks:** question 4.
- **"Can be installed as an app" cannot be clicked here.** What is proven is in [design.md](design.md#what-was-tried);
  one check by hand on Windows stays for O-15.
- **Not too large,** with one condition: with answer B to question 2 it is 2 to 3 sessions.

## Capabilities

### Modified Capabilities

- `dashboard`: the layouts, the brightness, the places, the code in an open tab, the app, and the first day.
- `hub-api`: the page may have a manifest and images.

## Impact

- `apps/dashboard`: `src/shell/` (new), `src/hub/` (a code in an open tab, one visit at a time), `src/app.ts`, `src/main.ts`, `src/styles.css`, `src/index.html`, `public/`,
  `package.json` (new: `@angular/router` 22.3.4, the release of the Angular that is there), `AGENTS.md`.
- `packages/tokens`: the smallest unit, and the rule that chooses a layout, as data with one function.
- `apps/hub/src/adapters/page.ts`: two file types.
- `scripts/smoke-page.mjs`: the table of windows in both modes, the places, the app. A few seconds more in `verify`.
- The script of the page grows from 564 kB to 714 kB: the router is 111 kB of it, the shell and the tokens are the rest.
- B-123 changes the same four files, and is merged after this change: [the seam](design.md#9-the-seam-with-b-123).
