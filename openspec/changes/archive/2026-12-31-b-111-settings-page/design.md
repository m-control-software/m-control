# Design

## The gist

- **The settings get three sections that work: Appearance, Keyboard and About.** Alerts and Agents are not shown.
- **Appearance:** six themes, six fonts, motion, and the brightness of today. A choice applies at once, to this browser
  only, and a loaded page has it from its first frame.
- **Keyboard** lists four keys, all of which work: arrows, Enter, Esc and `?`. `?` is new and opens that list.
- **About:** the version of the page, which device this screen is, and two sentences on the licences.
- **Every choice looks like a button in every theme,** High contrast too, where it did not.
- **Esc and "Close" put the focus back on "Settings",** and the back button leads from any section to the board.
- **No setting that all screens share is built, because none would do anything yet.** That is question 1, and the
  only large one. The page does not depend on it.
- **Only the dashboard changes,** and it is built after B-125: "Reduced" motion has nothing to stop before the tiles.
- **The pictures are a drawing,** not the output of the product: a static page with the real colours, sizes, fonts and
  the real style sheets of the shell, measured in Chrome. Nobody has clicked anything in them.
- A second model attacked the first version. Its points are answered in a comment of the pull request and are in here.

## Corrected while it was built

What the proposal had wrong, or did not say. The sections below are corrected where they said something else.

| What | How it is |
|---|---|
| A font "is loaded" | `document.fonts.load()` without a text loads only the files that a space needs, so "ł" had none yet. And a face of the styles that failed once has failed for as long as the page is open: tried in Chrome 159, no later `load()` asks for the file again, so "tries again when the hub answers" could never work. The page makes faces of its own from the rules of the styles, a new one for each try, with every file of the font (`src/shell/fonts.ts`) |
| A page that is loaded | Has no older font to keep, and it left the files to the styles. One that failed then was missing until a reload, in Barlow as well, on `main` too. The page brings all files of the font that it was loaded with through `src/shell/fonts.ts` as well, after its first texts are drawn, and asks again whenever the hub is heard. So it also has all of that font when somebody comes back to it while the hub hangs. What it costs at the first visit: the letters of Polish in Barlow, 30 kB (Inter Tight 76, Sofia Sans 19, Atkinson 15, Iosevka none). At each later one: two to four questions of 300 bytes to this machine, for files that the browser has. The first picture comes as early as before: 84 to 108 ms with it and without it, in turns |
| A style sheet that the page may not read | One of a browser extension. It is passed over, or no font could be chosen |
| Sizes | Opening Appearance fetches 96 kB on top of the 46 kB of Barlow. Choosing a font then fetches the rest of it, with the letters of Polish: Sofia Sans 19 kB, Inter Tight 98, Atkinson 28, Iosevka 19 |
| The names in the list of the fonts | Each is in the font of the page until its own file is there. In its own from the start, it would be no text at all while the hub hangs |
| "The page says which device it is" | Is removed from the spec: it said the opposite, that the id is shown only while the hub has no session. The board of such a hub still says "This browser is signed in.", because the first visit has to say that it worked |
| "The back button leads to the place before", and the colour of the bar of the app | Two more requirements that this changes: the sections count as one place, and the bar follows the theme too |
| Esc and "Close" | Lead to the place that was there before, as the back button does, and not always to the board |
| A section without a control | See "The arrows in the page of a section" |
| The narrowest page | The name of a section was 14 px too wide at 640 × 240 in the font "System" of Linux, and up to 6 px in three others. The space at its sides is at most 6 % of the page now |
| The list of the keys at 640 × 240 | "sessions" had no room beside "Arrows" in Atkinson. There every text goes below its key |
| The looks that are checked | All fonts in the three narrowest windows, "System" only on Windows, because on another system it is any font. Elsewhere Atkinson, and Barlow for Appearance in High contrast: the check may take 25 s and no more |
| The test with a hub that hangs | The files hang in the browser and not in a frozen hub: Windows cannot freeze one. The case of a hub that is stopped is tested too |

## Questions for the owner

### 1. Which setting do all screens share, as of this item?

The item asks for the first shared setting, and that it "reaches the other screens at once". Two models looked for one
that exists and does something when this item is merged, in the code, the contracts, the design and the backlog. **There
is none:**

| Candidate | Why it is not one today |
|---|---|
| The alert limit and the takeover limit | Nothing raises an alert or takes over before B-209. With the tiles of B-125 they would only move the mark on a wait bar. You would set "alert after 10 min" and no alert would come |
| "Remind me" time, what a failure does, sound, quiet hours | B-209 and B-210 |
| Which agents are read | The observers, Phase 2 |
| Theme, brightness, font, motion | Belong to one screen, by your decision of B-114 |

| | What you get | What it leads to | Code that changes with it |
|---|---|---|---|
| **a** | The page of this proposal. The shared part comes inside of B-209, with the alert limits | B-209 is an M already and grows by about a third, so it may have to be split anyway | Nothing of this proposal |
| **b** | Also a section "Alerts" here, with the alert limit and the takeover limit. A change moves the mark on the wait bars of every screen at once | The section promises an alert that does not come before B-209, against "promise nothing it cannot do" | About half as much again, in a second proposal and a second night |
| **c** | The machinery without any setting in it, proven by tests only | A contract and a table whose shape nobody has needed yet. B-119 decided against exactly that | About a third more, most of it changed again by B-209 |
| **d** | The page of this proposal. **A new item right before B-209** brings the shared settings with the two limits: where the hub keeps them, how they reach every screen, who may change them, and the first real action | B-111 and B-209 both keep their size. The new item is built when B-125 and B-111 are merged, and B-209 makes its limits raise something | Nothing of this proposal |

**Advice: d.** A setting that changes nothing is not a setting, so not here (b, c). And the first setting together with
the first real action is enough for one item, so not inside of B-209 either (a). With d as with a, "Done when" of B-111
loses "a shared setting reaches the other screens at once", and the new item gets it. Whether its section "Alerts" is
shown before B-209 is merged is a question of that item; [what it needs](#what-a-shared-setting-would-need) is written
down here, so nothing is lost.

### 2. What does About show?

| | What you see | Picture |
|---|---|---|
| **a** | "This page" with its version, "This screen" with since when it is signed in and as which device, and two sentences on the licences | `about-strip-dark` |
| **b** | As the mockup: "Dashboard" and "Hub" with a version each, and one sentence on the fonts | `q-about-b-strip` |

Both pictures are drawings. **Advice: a.** Another answer changes one component.

- **Why "This screen" is there.** Today the board says "This browser is signed in since 30 December, as 3f9a1c2e."
  That id tells your devices apart in `mctl hub devices`. Once the board has tiles (B-125), the sentence has no place
  there. About is where one looks for "what is this", so it moves here, in the words of today. **B-125 loses it until
  this item is merged.** In b it would be a third line.
- **Why one version in a.** A page that stays open keeps its version when the hub is updated, as long as the contract
  is the same: the attack tried it, and the page said 0.4.0 next to a hub of 0.5.0. "This page" is true then. The two
  lines of b are true only if the page asks the hub for its version, which is one request more and a sentence for when
  they differ ("Load the page again"). That is worth having, and it belongs to the whole page, not to About: see
  [Found on the way](#found-on-the-way).
- The texts of the licences are files of the page already. If you want to read them on the screen, say so: it is one
  more page with a "Back" button, about as much code as About itself, and not drawn.

## Decided without you

| What | How | Why |
|---|---|---|
| A choice that is not chosen | Has a thin line around it, in every theme (High contrast, dark, light) | In High contrast a choice had the colour of its ground, so eight of eleven looked like plain text. "What looks like a button is one" needs the reverse too. One rule, no new colour. It differs from the mockup, and changes the brightness row of today |
| The check of the chosen theme | In the upper corner of its tile, on a small plate, and not beside the name | "High contrast" and a check do not fit beside each other in a tile of the strip in any font. The other way is a shorter name, "Contrast": one word in the tokens. In High contrast the plate has the colour of the swatch below it, and the check still shows |
| Motion has "Full" and "Reduced", as approved | When the system asks for less motion, nothing moves with either, and a line under the row says so | "Full" must not claim otherwise |
| "System" is offered as a font on every system | As approved. On Linux it is whatever the system has: here Inter, and nothing was cut with it | Its width was made for Segoe UI. Windows is not checked here |
| Each font's name is written in that font | As the mockup. Opening Appearance loads one weight of each, 96 kB more from this machine | You see what you choose |
| A font that is chosen | Shows only when its files are loaded, in every window. Until then the old one stays, also while the hub does not answer | The attack tried the first version: with a hub that hangs, the whole page had no text for three seconds |
| Keyboard has four lines | "Move between buttons", "Press the button", "Close what is open", "Show this list". After B-125 the first is "Move between sessions and buttons" | The item: only keys that work. N and the sentence on Approve come with what they are about |
| `?` | Opens Settings → Keyboard from every place. Not while a text is typed, and not while something lies over the board, such as a notice | The mockup does it, and the list promises it |
| The back button | From any section it leads to where you were before the settings, not through the sections one by one | Esc, "Close" and back then do the same |
| The focus | Opening the settings puts it on the open section. Esc, "Close" and back put it on "Settings". A tab that you press keeps it. When the control that has it disappears, it goes to the open section | B-124 left it nowhere |
| A window with little room | The page of a section scrolls, and nothing else. Only at 640 × 240 the list of sections scrolls too, above "Close", which stays | Nothing is squeezed or cut |
| The desktop and the ultrawide | The two columns of the strip, at the top. The ultrawide is not wider than 330 units | The mockup |
| The heading of a section | Follows the width of the font, and "This screen only" goes below it when there is no room | The fault of B-124. Holds in six fonts at 640 × 240 |
| A value in About that has no room | Goes below its name | At 640 × 240 it was squeezed into single letters |

## Pictures

34 **drawings** were in this folder until the merge: a static page with the built `tokens.css`, the fonts, and
`controls.css`, `shell.css` and `places.css` of `main`, plus every rule that this change would add. They and that style
sheet are in [the history of the pull
request](https://github.com/m-control-software/m-control/tree/230bc2e/openspec/changes/b-111-settings-page). Taken in
Chrome for Testing 159 on Linux: each section in four windows, dark and light, High contrast and Signal chosen, and
640 × 240 and 640 × 700. The built page was compared with each of them.

**Measured in the drawing, and only there:** Keyboard, About, and Appearance with Panel and with High contrast chosen, in
six fonts and seven windows (2560 × 720, 1920 × 1080, 3440 × 1440, 844 × 300, 640 × 240, 960 × 480, 640 × 700), 168
looks and the 34 pictures. No text is wider than its box or outside of its part, no check touches a name or lies on a
ring, no value is squeezed, the open section and "Close" are in view. On the strip the lowest control is 72 px, the
10 mm of the design. **This is not "nothing is cut" for the product:** the built page has to be measured, with every
theme chosen, and with a mouse and with touch.

**What differs from the approved mockup, on purpose**

| Differs | Why |
|---|---|
| Three sections, not five | The item: no section before it works |
| The lane says "No agents", the bar has one tab | The page of today. B-125 and B-209 fill the lane |
| A thin line around every choice; the check of a theme in its corner | See "Decided without you" |
| About | Question 2 |
| Keyboard has four lines and no sentence below | See above |
| On the strip the themes are a little lower than in the mockup, where they fill the height | A fixed height holds in every window |

**In the drawings and not in the product:** the logo is the file of the kit and not the drawn one. "Signed in since
14:02" is the place of the words of today, which name a day. On the ultrawide "This screen only" is at the far right,
and belongs at the end of the 330 units.

## For whoever builds it

For the builder, who knows only the repository. **It is built on a `main` that has B-125.** "Measured" means in the
drawing; "the attack tried" means a throwaway prototype in the built page from a real hub. Nothing else was run.

### 1. Places and components

Routes below `settings`: `appearance`, `keyboard`, `about`; `settings` leads on to `appearance`, and any other name is
"no such place", as today. `Settings` becomes the frame (`.sections` with a list that scrolls, "Close", and an outlet),
and each section a component of its own in `src/shell/settings/`. The list of sections is data, one line each, as `TABS`
in `shell.ts`. **A link from one section to another replaces the entry of the history** (`replaceUrl`): the attack tried
plain links, and back led through Keyboard and Appearance.

### 2. The look of a screen

- **The entry** stays `m-control.appearance`: `{ brightness, theme, font, motion }`. `theme` is an id of `THEMES`,
  `font` of `FONTS`, `motion` is `full` or `reduced`. A missing or unknown value is the default (Panel, Barlow, full),
  and it is never written back: it may be of a newer page. `choose` writes one field and keeps the others, as today.
- **`Appearance`** (the service) gets a signal and a `choose…` for each, sets `data-theme`, `data-font` and
  `data-motion="reduced"` on the root, and colours the bar again after a theme, as after a brightness. The `storage`
  listener of today carries all four to the other windows.
- **`public/appearance.js`** sets the same three attributes before the first frame, for known values only. It cannot
  import the tokens, so it has the lists of ids, and the test that runs its text compares them with `THEMES` and `FONTS`.
- **A font is shown only when it is loaded.** The faces have `font-display: block`, so an attribute for a font that is
  not there empties every text for up to three seconds, and a third font follows. So in every window, also the one that
  hears of the choice through `storage`: every file of the font, as faces of our own, and the attribute only when all
  of them are there. Until then the entry has the choice and the page the old font. It tries again when the hub
  answers again (`Hub`), and when the page is shown again. At the load there is no old font: the head script sets the
  attribute, and the text waits for its file. What does not come then is brought in the same way afterwards.
- **Sizes.** `packages/tokens/fonts` is 334 kB in 17 files, all in the build today. A browser fetches a file when a text
  needs it: Barlow 46 kB today. Opening Appearance loads weight 700 of the others in Latin, 96 kB; choosing one loads
  the rest of it, 19 to 98 kB.
- **Two windows of one browser** are one screen (B-114): they share the entry and follow at once. An installed app shares
  it with its browser. "This screen only" stays the word for it.
- **Motion.** `main` has no animation and no transition in the page today; the first come with `tile.css` of B-125. So
  the check of "Reduced" needs a tile that turns.

### 3. Keys

`KEYS` is data in one file: the key and what it does. A test presses every key of the list in the built page. `?` is
handled where the arrows are (`shell.ts`): not while a text is typed, not when something has taken the key, and not
while `NoticesView.isOpen`, because the place below a notice would change unseen.

**The arrows in the page of a section.** Up and down first go to the next control inside of the page. When there is
none that way and the page can still scroll, the browser scrolls it, so what stands above the first control and below
the last one is reached too. Only at the end do they go on to the rest of the screen. The page of a section that scrolls
and has no control is a stop of the arrows itself: right leads into it from the list, up and down scroll it and never
leave it, left leads out. It gets no `tabindex`: Chrome gives the focus to a part that scrolls and has no control, and
only then, so there is no stop where nothing scrolls.

### 4. The focus

`shell.ts` knows every change of place.

- Into the settings, and from one section to another: the link of the open section. That also covers `?` pressed on a
  control of a section, which is gone afterwards.
- Out of them by Esc, "Close" or the back button: the link "Settings" that is shown (the bar's, or the foot's).
- Out of them by a control that is still there, such as the tab "Agents": the focus stays where it is.
- So the rule is: into the settings and between their sections always the open section. Out of them "Settings", unless
  somebody pressed a control that is still there. Not while a notice lies over the place, and not when the page is loaded.

Chrome shows the ring after a key and not after a tap. Reasoning; `smoke-page` has to show it.

### 5. About

`VERSION` for "This page". "This screen" is the sentence of `words.ts` that the board has today, moved, with its states
(not signed in: the line says so). Two sentences, with the names of the fonts from `FONTS`. No request, no asset.

### 6. Styles

`drawing/settings.css` had every rule of the drawings. Each rule goes to `places.css`, and the line around a choice to `controls.css`, from the tokens only
(`pnpm raw-values`). What it taught:

1. `.pick` centres its content, so a theme, which is a grid, needs `align-items: stretch` or its colours have no height.
2. One column or two, with no number of pixels and no query: `repeat(auto-fit, minmax(min(100%, 95 units), 1fr))`.
   Three choices or two: `repeat(auto-fill, minmax(max(27 units, 30%), 1fr))`. With a fixed three, "High contrast" was
   cut at 844 × 300, and "Reduced" at 640.
3. `--fs-title` does not follow the width of the font. The heading of a section multiplies it by `--fit`.
4. The list of sections scrolls in an element of its own. A "Close" that sticks to the bottom covered the open section.
5. A name and its value in a grid of two columns squeeze the value to single letters at 640 × 240: a row that wraps.

### 7. The check

`scripts/smoke-page-shell.mjs`, with the rules it has (nothing cut, covered, too small or too low for a finger):

- The three sections in its eleven windows: in all six fonts in the three narrowest, and in Barlow and Atkinson in the
  others. Appearance once more in each window with High contrast chosen. About 120 looks; today's 99 take 7 s, so
  about 9 s more (an estimate).
- **The page of a section may scroll in every window.** Today the script calls four windows `roomy` and lets nothing
  scroll there; Appearance scrolls at 844 × 300, 960 × 480, 640 × 480 and 640 × 700. Nothing else of the settings
  scrolls there.
- A theme, a font and motion chosen by touch, by mouse and by keyboard; the first frame after a reload; a second tab;
  another context stays as it was; a font chosen while its files hang, while only some come, and while the hub is
  stopped keeps the old one and shows text all the time.
- `?` from the board, from a control of Appearance, and under an open notice; the focus after Esc, "Close", back and
  the tab; back after three sections.

Unit tests for the service, the head script, the routes, the list of keys and the focus rule.

## What a shared setting would need

Not built. For the new item of answer 1 d. It follows B-114 (decision 10) and B-119.

| Question | Answer |
|---|---|
| Where | One table in the store, one row per field, added by a migration that only adds, so a rollback keeps working |
| Reading | Scope `status`. In the snapshot of the stream, and a topic `settings` that sends the whole state after each change |
| Changing | One action, scope `admin`, with the key that every action has. It names only the fields that it changes; the last one wins for each field |
| The audit | Who, when, which fields. Never the values, as for every action |
| A hub of another version | Keeps a field that it does not know, and uses its own default for a value that it does not know, without writing it back. The contract number rises, so an open page loads itself again |
| A new device | Gets the state with its first snapshot. A removed one loses its stream, as today |
| A damaged store | The hub starts with the defaults and says so in the notice that exists: "store-replaced" then also means that the settings are the defaults again |

## Found on the way

- **A page that stays open does not notice a newer hub with the same contract.** It goes on as the old page, and its
  version in the foot is the old one. Nothing is wrong with what it shows, and nothing tells. Not this item: it is about
  the whole page, and the answer may be "load again by itself".
- On a desktop with a mouse "Settings" is 37 px high, and at 844 × 300 the square button 40 px. Both are `main`, and
  allowed there for a mouse.

## Risks

- **The pictures are drawings.** → The builder's first step is the frame and one section in the built page, compared
  with them.
- **"Reduced" does nothing without B-125.** → B-111 is built and merged after it. If B-125 waits long, Motion is the
  one row to leave out, and one task.
- **B-125 changes `shell.ts` too** (the arrows reach a tile), and its board loses "signed in since". → This item is
  built on top of it. Nothing here contradicts its proposal. Its line "The limits as settings: B-111" should name the
  item of answer 1.
- **Windows and Segoe UI, a finger on a real strip, a screen reader:** not checked. → For the owner, after the build.
