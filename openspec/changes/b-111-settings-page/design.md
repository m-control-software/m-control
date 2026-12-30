# Design

## The gist

- **The settings get three sections that work: Appearance, Keyboard and About.** Alerts and Agents are not shown.
- **Appearance:** six themes, six fonts, motion, and the brightness of today. A choice applies at once, to this browser
  only, and a loaded page has it from its first frame.
- **Keyboard** lists four keys, all of which work: arrows, Enter, Esc and `?`. `?` is new and opens that list.
- **About:** the version, the contract, and the licences, readable inside of the page.
- **Nothing is cut** in any of the six fonts, down to 640 × 240. Esc and "Close" put the focus back on "Settings".
- **No setting that all screens share is built, because none would do anything yet.** That is question 1, and the
  only large one. The page does not depend on it.
- **Only the dashboard changes.** No contract, no hub, no store, no token, no new package.
- **The pictures are a drawing,** not the output of the product: a static page with the real colours, sizes, fonts and
  the real style sheets of the shell, measured in Chrome. Nobody has clicked anything in them.

## Questions for the owner

### 1. Which setting do all screens share, as of this item?

The item asks for the first shared setting, and that it "reaches the other screens at once". I looked for one that
exists and does something when this item is merged, and **found none**:

| Candidate | Why it is not one today |
|---|---|
| The alert limit and the takeover limit | Nothing raises an alert or takes over before B-209. With the tiles of B-125 they would only move the mark on a wait bar. You would set "alert after 10 min" and no alert would come |
| "Remind me" time, what a failure does, sound, quiet hours | B-209 and B-210 |
| Which agents are read | The observers, Phase 2 |
| Theme, brightness, font, motion | Belong to one screen, by your decision of B-114 |

| | What you get | What it leads to | Code that changes with it |
|---|---|---|---|
| **a** | The page of this proposal. The shared part (where the hub keeps it, how it is sent, who may change it) comes with B-209, together with the alert limits | B-111 is smaller and wholly real. B-209 grows by about a third and builds the first setting and the first real action together, where both can be tried on something that works. "Done when" of B-111 loses "a shared setting reaches the other screens at once" | Nothing of this proposal |
| **b** | Also a section "Alerts" with two rows, the alert limit and the takeover limit. A change moves the mark on the wait bars of every screen at once | It needs B-125 merged first. The section promises an alert that does not come before B-209, against "promise nothing it cannot do". The page of this proposal stays as it is | About half as much again: the hub, the contract, the store, one section. A second proposal for that part, and a second night |
| **c** | The machinery without any setting in it, proven by tests only | A contract and a table whose shape nobody has needed yet. B-119 decided against exactly that: "a topic needs the shape of what it sends" | About a third more, most of it changed again by B-209 |

**Advice: a.** A setting that changes nothing is not a setting, and the first one decides the shape of the machinery.
[What b would need](#what-a-shared-setting-would-need) is written down, so nothing is lost.

### 2. What does About show?

| | What you see | Picture |
|---|---|---|
| **a** | One version, the number of the contract, one sentence on the licences, and "Show the licences", which shows the texts in the same place | [about-strip-dark.png](pictures/about-strip-dark.png) |
| **b** | As the mockup: "Dashboard" and "Hub" with a version each, and the sentence on the fonts | [q-about-b-strip.png](pictures/q-about-b-strip.png) |

Both pictures are drawings. **Advice: a.** The page can only know the version of the hub that served it, so both lines of
b would always show the same number and suggest that they could differ. And the licences of the fonts ask that their text
travels with them, which a sentence does not do for somebody who has only the screen. Another answer changes one
component. In a, the button and the page behind it are about half of that component.

## Decided without you

| What | How | Why |
|---|---|---|
| Motion has "Full" and "Reduced", as approved | When the system asks for less motion, nothing moves with either, and a line under the row says so | The tokens stop all motion for such a system, and "Full" must not claim otherwise |
| "System" is offered as a font on every system | As approved. On Linux it is whatever the system has: here Inter, and nothing was cut with it | Its width was made for Segoe UI. Windows is not checked here |
| Each font's name is written in that font | As the mockup. Opening Appearance loads all six, about 200 kB from this machine | You see what you choose |
| Themes are drawn by their own colours, in the brightness that the page has | As the mockup | |
| Keyboard has four lines | "Move between buttons", "Press the button", "Close what is open", "Show this list". With B-125 merged first, the first line is "Move between sessions and buttons" | The item: only keys that work. N and the sentence on Approve come with what they are about |
| `?` opens Settings → Keyboard, from everywhere | The mockup does it, and the list promises it | |
| The focus | Opening the settings puts it on the open section. Leaving them, by Esc, "Close", the back button or a tab, puts it on "Settings" | B-124 left it nowhere |
| A low window | The page of a section scrolls. The sections do not, down to 844 × 300. Below that they scroll above "Close", which stays | Nothing is squeezed or cut |
| The desktop and the ultrawide | The two columns of the strip, at the top. The ultrawide is not wider than 330 units | The mockup |
| The heading of a section | It follows the width of the font, as "Nothing needs you" does, and "This screen only" goes below it when there is no room | This is the fault of B-124. Measured: nothing cut in six fonts at 640 × 240 |
| What the entry in the browser looks like | The one of today, with three more fields | B-124 planned it so |

**Found, and not changed:** in High contrast a choice that is not chosen has the colour of its ground and no line, so it
does not look like a button ([picture](pictures/appearance-strip-contrast-light-iosevka.png)). The mockup has the same.
It is the brightness row of today too. A token, so a small item of its own; my advice is a thin line in that theme.

## Pictures

All are **drawings**: `/tmp/night/b111/spike`, a static page with the built `tokens.css`, the fonts, and `controls.css`,
`shell.css` and `places.css` of the dashboard as they are on `main`, plus the styles that this change would add. Taken
in Chrome 159 on Linux. They are removed before the merge.

| | Strip 2560 × 720 | Desktop 1920 × 1080 | Ultrawide 3440 × 1440 | Low 844 × 300 |
|---|---|---|---|---|
| Appearance | [dark](pictures/appearance-strip-dark.png) · [light](pictures/appearance-strip-light.png) | [dark](pictures/appearance-desktop-dark.png) · [light](pictures/appearance-desktop-light.png) | [dark](pictures/appearance-ultrawide-dark.png) · [light](pictures/appearance-ultrawide-light.png) | [dark](pictures/appearance-low-dark.png) · [light](pictures/appearance-low-light.png) |
| Keyboard | [dark](pictures/keyboard-strip-dark.png) · [light](pictures/keyboard-strip-light.png) | [dark](pictures/keyboard-desktop-dark.png) · [light](pictures/keyboard-desktop-light.png) | [dark](pictures/keyboard-ultrawide-dark.png) · [light](pictures/keyboard-ultrawide-light.png) | [dark](pictures/keyboard-low-dark.png) · [light](pictures/keyboard-low-light.png) |
| About (2 a) | [dark](pictures/about-strip-dark.png) · [light](pictures/about-strip-light.png) | [dark](pictures/about-desktop-dark.png) · [light](pictures/about-desktop-light.png) | [dark](pictures/about-ultrawide-dark.png) · [light](pictures/about-ultrawide-light.png) | [dark](pictures/about-low-dark.png) · [light](pictures/about-low-light.png) |

Also: [Signal with Atkinson](pictures/appearance-strip-signal-atkinson.png), [High contrast, light, with
Iosevka](pictures/appearance-strip-contrast-light-iosevka.png), the smallest window 640 × 240 in
[Barlow](pictures/appearance-smallest-barlow.png) and [Atkinson](pictures/appearance-smallest-atkinson.png), and
[About as in the mockup (2 b)](pictures/q-about-b-strip.png).

**What differs from the approved mockup, on purpose**

| Differs | Why |
|---|---|
| Three sections, not five | The item: no section before it works |
| The lane says "No agents" | It is the lane of today. B-125 and B-209 fill it |
| The bar has one tab | B-124 |
| About (2 a) | Question 2 |
| Keyboard has four lines and no sentence below | See above |
| On the strip the themes are a little lower than in the mockup, where they fill the height | A fixed height holds in every window. The builder may let them fill the strip if it costs no rule per window |

**In the drawings and not in the product:** the logo is the file of the kit and not the drawn one, and in the pictures of
640 × 240 "Close" is half below the edge, which the row "A low window" above repairs.

## For whoever builds it

Everything below is for the builder, who knows only the repository. "Measured" means in the spike; nothing else was run.

### 1. Places and components

Routes below `settings`: `appearance`, `keyboard`, `about`, `about/licences`; `settings` leads on to `appearance`, and any
other name is "no such place", as today. `Settings` becomes the frame (`.sections` and an outlet), and each section a
component of its own in `src/shell/settings/`. The list of sections is data, one line each, as `TABS` in `shell.ts`.

### 2. The look of a screen

- **The entry** stays `m-control.appearance`: `{ brightness, theme, font, motion }`. `theme` is an id of `THEMES`,
  `font` of `FONTS`, `motion` is `full` or `reduced`. A missing or unknown value is the default (Panel, Barlow, full),
  and it is never written back: it may be of a newer page. `choose` writes one field and keeps the others, as today.
- **`Appearance`** (the service) gets a signal and a `choose…` for each, sets `data-theme`, `data-font` and
  `data-motion="reduced"` on the root, and colours the bar again after a theme, as it does after a brightness. The
  `storage` listener of today carries all four to the other windows.
- **`public/appearance.js`** sets the same three attributes before the first frame, for known values only. It cannot
  import the tokens, so it has the lists of ids, and the test that runs its text compares them with `THEMES` and `FONTS`.
- **No flash of another font.** The faces have `font-display: block`, and the attribute is there before the first frame,
  so a loaded page shows its text in the chosen font or, for the moment of loading the file from this machine, not yet.
  When a font is chosen, `document.fonts.load()` for both weights comes first, then the attribute, after one second at
  the latest. Reasoning; not measured in the built page.
- **Sizes.** `packages/tokens/fonts` is 334 kB in 17 files, all in the build today. A browser fetches a file when a text
  needs it: Barlow 46 kB today; all six Latin files, 195 kB, when Appearance is opened.
- **Two windows of one browser** are one screen (B-114): they share the entry and follow at once. An installed app shares
  it with its browser. "This screen only" stays the word for it.

### 3. Keys

`KEYS` is data in one file: the key and what it does. A test presses every key of the list in the built page. `?` is
handled where the arrows are (`shell.ts`), not while a text is typed, and not when something has taken the key.

### 4. The focus

`shell.ts` knows every change of place. From a place of the settings to one that is not: focus the link "Settings" that is
shown (the bar's, or the foot's). Into the settings: the link of the open section. Chrome shows the ring after a key and
not after a tap. Reasoning; `smoke-page` has to show it.

### 5. About

The version is `VERSION`, the contract `CONTRACT_VERSION`. `about/licences` fetches three texts of the page itself and
shows them as text, never as HTML: the licence of m-control (the root `LICENSE`, one more asset in `angular.json`),
`media/OFL.txt` with the five copyright lines of `FONTS`, and `3rdpartylicenses.txt`, which the build writes and
`copy-page.mjs` ships. The hub serves `.txt` already. A text that cannot be fetched says so, and names the file.

### 6. Styles

In `places.css`, from the tokens only (`pnpm raw-values`). The spike's `spike.css` has every rule that the drawings
needed, none of them with a number of its own that is not a multiple of the unit. Three traps it found:

1. `.pick` centres its content, so a theme, which is a grid, needs `align-items: stretch` or its colours have no height.
2. Three columns that may become two: `repeat(auto-fill, minmax(max(<least>, 30%), 1fr))`. With a fixed three, "High
   contrast" was cut in 844 × 300, and "Reduced" in two columns at 640.
3. `--fs-title` does not follow the width of the font. The heading of a section multiplies it by `--fit`.

### 7. The check

`scripts/smoke-page-shell.mjs`: its eleven windows get the three sections and the licences in place of the one place of
today, in each of the six fonts, with the rules it has (nothing cut, covered, too small or too low for a finger). Then:
a theme, a font and motion chosen by touch, by mouse and by keyboard; the first frame after a reload; a second tab;
another context stays as it was; `?` from the board; the focus after Esc, "Close" and back. Unit tests for the service,
the head script, the routes and the list of keys.

## What a shared setting would need

Not built. For B-209, or for answer 1 b. It follows B-114 (decision 10) and B-119.

| Question | Answer |
|---|---|
| Where | One table in the store, one row per field, added by a migration that only adds, so a rollback keeps working |
| Reading | Scope `status`. In the snapshot of the stream, and a topic `settings` that sends the whole state after each change |
| Changing | One action, scope `admin`, with the key that every action has. It names only the fields that it changes; the last one wins for each field |
| The audit | Who, when, which fields. Never the values, as for every action |
| A hub of another version | Keeps a field that it does not know, and uses its own default for a value that it does not know, without writing it back. The contract number rises, so an open page loads itself again |
| A new device | Gets the state with its first snapshot. A removed one loses its stream, as today |
| A damaged store | The hub starts with the defaults and says so in the notice that exists: "store-replaced" then also means that the settings are the defaults again |

## Risks

- **The pictures are drawings.** → The builder's first step is the frame and one section in the built page, compared
  with them.
- **Windows and Segoe UI, a finger on a real strip, a screen reader:** not checked. → For the owner, after the build.
- **B-125 changes `shell.ts` too** (the arrows reach a tile). → Whoever is merged second merges `main` first. Nothing
  here contradicts its proposal. With answer 1 a, its line "The limits as settings: B-111" should name B-209.
