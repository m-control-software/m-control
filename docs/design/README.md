# Dashboard design

The approved direction for the m-control dashboard (B-101), and the reasons for it.

- **Status:** approved by the owner on 2026-12-24, after three rounds: "This version
  is good enough for now, thank you, I approve it!" The same message asked for two
  additions: the settings screen with sections, and an alert when a session fails.
  Both are in this version.
- **Mockup:** [mockup.html](mockup.html). Download it and open it in a browser. It
  needs no network. Tiles and settings work by touch, mouse and keyboard.
- **Images:** [images/](images/), every screen, dark above light.
- **Not product code.** The mockup is plain HTML, CSS and JavaScript with invented
  data. B-103 chose [the stack](../adr/0017-angular-for-the-dashboard-with-a-drag-of-our-own.md).
- **The living values are in `packages/tokens`** since B-102: colours, sizes, fonts,
  motion, and the words and icon of each status. The mockup stays the picture that was
  approved, so where the two differ, the package is right. [What B-102
  changed](#what-b-102-changed) lists it. To see today's look, run
  `pnpm look --page=<file.html>`.

## What the design must do

1. **Answer from the chair.** One look says how many sessions need you, which ones,
   and for how long.
2. **Never lie by looking calm.** A session that cannot be read never looks idle.
3. **Promise nothing it cannot do.** Most sessions are only observed, so most tiles
   say where to answer and have no button.

## The direction: Place

Every session keeps its spot on the board, like a light on a cockpit warning panel:
quiet while all is normal, lit where something is not. A lane on the left counts and
orders the waits.

![The strip with two sessions waiting, dark and light](images/strip-two-waiting.png)

**Why this one.** Nothing moves under a finger. You learn where each session lives,
so the light alone tells you which one it is. Twenty sessions fit without hiding
one. The quiet state leaves room for a real alert.

**Its weak point** was that a 4-minute and a 40-minute wait looked the same. The wait
bar, borrowed from the rejected direction "Time", fixes that.

## Status

Solid means known. Hatched means not known. Colour always comes with an icon and words.

![A tile in every status](images/strip-every-status.png)

| Status in the model | Words on the tile | Look |
|---------------------|-------------------|------|
| `awaiting-permission` | Needs permission | The theme's strongest colour, wait bar |
| `awaiting-input` | Needs an answer | The same, another icon |
| `failed` | Failed | Red |
| `done` | Done | A bright band across the tile |
| `working` | Working | Plain tile, coloured icon that turns |
| `starting` | Starting | Plain tile, dashed icon |
| `idle` | Idle | Plain tile, muted text |
| `stale` | No reading | Hatched, dashed edge, "Last seen: working" |
| `unknown` | Status unknown | Hatched, dashed edge, "It cannot say if it waits" |
| `ended` | Ended | Outline only |

- **"Done"** means that a turn ended and no prompt came after it. Whether anybody has read the answer, nobody knows, so no tile
  says it.
- **Inferred** statuses say so: "Probably working", "Inferred from the log", or "Not confirmed" when it comes from elsewhere. Where the
  words do not fit, the doubt stays: "Permission?".
- **Age of the reading** is on every large tile: "read 2 s ago". Compact tiles
  (more than 8 sessions) drop it, and "No reading" still shows how long ago it was.
- **An hour or more** is "1 h 05", from ten hours on "12 h", and from two days on "3 d". The
  age of a reading has one unit: "read 2 h ago".
- **A tile says "Claude"** for Claude Code, as it says "Copilot" for GitHub Copilot. The
  settings have the full names.
- **Two open requests** in one session: "2 requests are open".
- The strongest colour means "needs you" and nothing else, in every theme. In Signal that
  colour is the brand orange, so the logo there has one colour.

## The wait bar and the three modes

Every wait has a bar, on its tile and in the lane. It runs from 0 to the takeover
limit, with a mark at the alert limit: a gap with a line on each side, so it shows on the
filled part and on the empty one. All bars share one scale, so you can compare waits
without reading.

| Mode | Starts when | What changes | How it ends |
|------|-------------|--------------|-------------|
| **Ambient** | A session starts to wait | Its tile lights up and pulses three times. The lane counts it. | You answer the agent |
| **Alert** | The oldest wait reaches 10 min | The lane fills with the strongest colour, the edge pulses slowly, the other tiles step back. Nothing moves. | You answer, or tap ["Remind me in 15 min"](#after-you-tap-got-it-or-remind-me) |
| **Alert, failed** | A session fails, at once | The same, in red. It never becomes a takeover, because nothing is blocked. | You open the session, or tap "Got it" |
| **Critical** | A wait reaches 30 min. Later also a reminder marked as critical (B-405). | One message takes the whole strip. | You tap ["Got it"](#after-you-tap-got-it-or-remind-me). The wait stays lit, and the strip takes over once more after another 30 min. |

- The limits are settings. The bar and its mark follow them.
- If a long wait and a failure alert together, the wait gets the lane and the failure
  is listed below it.
- **"Got it" never answers the agent**, and the screen says so.
- **The takeover ignores touch for its first second**, so a finger on its way to a tile
  cannot dismiss it.
- On a desktop, critical is a banner that covers nothing.
- With a chat open, only the left column changes, so typing is never interrupted.

[Alert](images/strip-alert-wait.png) · [Failed](images/strip-alert-failed.png) ·
[Critical](images/strip-critical.png) · [Critical during a chat](images/strip-chat-critical.png)

### After you tap "Got it" or "Remind me"

Both lead back to the ambient board, or to the chat if one was open. The wait goes on: its
tile stays lit, the lane still counts it, and its bar keeps filling and then stays full.

| You tap | Until when that wait raises nothing | What comes then |
|---------|-------------------------------------|-----------------|
| **"Got it"** on a takeover ([the board after it](images/strip-after-got-it.png)) | Until the second takeover, 30 min after the tap | The second takeover. After its "Got it", nothing more. |
| **"Remind me in 15 min"** ([the board after it](images/strip-after-remind-me.png)) | For exactly 15 min, also if it passes the takeover limit meanwhile | An alert, or a takeover if the wait is over that limit by then |

- **Both cover only the waits that were shown**, which means named on the alert or the
  takeover. "Also waiting: tidepool, 24 min" is named. A wait that is only lit on the board
  behind it is not.
- **A new wait follows its own clock**, also in a session whose earlier wait was covered.
- If you answer the agent, nothing more comes for that wait.
- Both times are settings: the takeover limit and the "remind me" time.
- Esc on a takeover does the same as "Got it".

## Three kinds of empty

| Case | What it says |
|------|--------------|
| [Nothing needs you](images/strip-nothing-waiting.png) | "Nothing needs you", and the name of every session that cannot say if it waits, `stale` as well as `unknown` |
| [No sources set up](images/strip-empty-no-sources.png) | "No agents connected", with the list of agents and a button that opens Settings → Agents |
| [A source has failed](images/strip-empty-source-failed.png) | "Can't tell", which source is not read since when, and the same names |

Until B-209 brings the rest, the lane has the top of these: the count, or "Nothing needs you" with what the sessions do
and who cannot say, or "Can't tell" when no session can be read.

## When the hub does not answer

Approved with B-123. The page asks the hub every five seconds and whenever it is shown again.

![The strip while the hub does not answer](images/strip-hub-gone.png)

- **The top of the lane says "Can't tell"**, that the hub does not answer, since when, and for how long. Both times come from the
  clock, never from counting. The page goes on by itself.
- **Every tile becomes "No reading"**, hatched, keeps its spot and says what it was last. The time on it is how long ago the hub was
  heard. So no tile is lit: the strongest colour is not for something that nobody knows. A tile that cannot say its status stays as it
  is.
- **No time is fresher than what it is about.** A tile that was "No reading" before keeps its own, older time, and "read 9 min ago" is
  the age of the reading, not of the hub. The picture has "3 min" on every tile; decided otherwise with B-125.
- **"Last seen: needs permission"**, with a colon, on a large tile. A compact one says "Was: Permission" in the place of the title. A
  status that was inferred stays one: "Last seen: probably working", "Was: Working?".
- The lane adds "The board shows what it said last."

## Notices of the hub

Approved with B-123: what was wrong when the hub was started, such as a damaged store.

![A notice, opened over the board](images/strip-hub-notice.png)

- **One row in the list of the lane** names it, and nothing moves. Its colour is that of the text, never the one for "needs you" or
  "failed". With more than one the row says how many.
- **A tap, a click or Enter opens the whole text** over the board. The lane stays readable, and nobody gets to what is below.
- **"Got it" and Esc close it**, in every window of that browser, until a hub that was started later says it again. "Got it" ignores
  the first second, as a takeover does.

## A demo hub

Approved with B-106. The sessions of `mctl hub start --demo` are made up, and nobody may take one for a real one.

- **The label DEMO next to the version**, below it when there is no room, and **a frame around the whole screen**, in the gap
  that is there anyway. Both have the colour of a button (`plate`), never the one for "needs you".
- **Nothing moves and nothing is covered**, so a picture of the demo is a picture of the real layout.
- **The lane says "These sessions are made up."** The tab and the installed app of a demo are called
  "m-control demo", with the same icon. The name was approved with B-129, for the tab with B-130, and the sentence takes the place of "8 made-up sessions" from there.
- The label and the frame are there in every layout and all the time: before the sign-in, over the settings, and while the hub does not answer.

## Layout per screen

| Screen | Layout |
|--------|--------|
| **Strip** | Lane, then the board: up to 8 large tiles, up to 20 compact ones |
| **[Desktop 16:9](images/desktop-two-waiting.png)** | The same lane and tiles, with one open session below the board |
| **[Ultrawide 21:9](images/ultrawide-two-waiting.png)** | The board in one row, or two rows with 20 sessions, and two open sessions side by side |

**Which one a window gets** (`packages/tokens/src/layout.ts`, B-124), by its width divided by its height:

| Width / height | Layout |
|----------------|--------|
| 3 or more | Strip |
| 2 to 3, and lower than 480 px | Strip: a bar on top would take a sixth of the window |
| 2 to 3 | Ultrawide |
| Below 2 | Desktop. Below 1 the lane is above the board |

- **A layout that is shown holds 5 % beyond a border,** and 24 px beyond the 480, so a window that is dragged does not flip.
- **A unit is never smaller than 4 px,** so the smallest text is 14 px in every window. Below 640 × 240 px the page scrolls.
  There is no layout for a phone yet (Phase 7).
- **The bar has one tab for each place that exists.** It starts with "Agents" alone; Today, Reviews and Tools come with
  the items that make them. The strip has no tabs.

- **A smaller window gets fewer columns first, then compact tiles, and then a board that scrolls** (`boardPlan` in
  `packages/tokens/src/board.ts`, B-125). In 844 × 300 a board has three compact tiles in a row.
- **A board has 8 spots, or 20,** and those without a session are there too, as in the picture of
  [one session](images/strip-one-session.png). So no tile changes its size when another session comes or goes.
- **Tiles never sort themselves.** They sit by project and keep their spot. Only the
  lane sorts, oldest wait first.
- The board changes between large and compact only when nobody has touched it for
  10 seconds. Until then a ninth session is below the others, and the board scrolls. On a board that
  nobody has touched for so long it changes at once. The spot of an ended session stays empty for a while.
- A tile that is too low for all its lines, as on a phone held sideways, is a compact one with
  any number of sessions. Its status and time are never cut or covered.
- In the lane, a session is named by its project, and also by its title if the project has
  more than one. With more than three names, a project with several is counted: "gantry (2)".
- With more than 20 sessions the last spot says how many are not shown, and how many of those
  need you: "4 not shown", "1 of them needs you."

## Acting on a session

- **What looks like a button is one, and nothing else is.** Observed sessions say
  "Answer in the terminal". Only managed sessions get ["Answer here"](images/strip-answerable-tile.png).
- **Tapping the tile itself** opens the chat of a managed session, and
  [the details](images/strip-open-session.png) of an observed one. The items in the lane do
  the same. The chat says which requests are open and leads to them.
- **Nothing is approved on the board.** "Answer here" opens
  [the exact request](images/strip-open-requests.png). Each pair of buttons answers
  one request. No swipe, long press, drag or single key approves anything.
- **[Chat](images/strip-chat.png)** on the strip has three columns: the count and small
  tiles, the conversation, and the text box. The [on-screen keys](images/strip-chat-keyboard.png)
  belong to the page, so they need no window focus. Tapping the text box asks for the
  real keyboard. This holds whatever B-108 finds out about focus.

### An open session

Built with B-211. A tap on a tile or on a row of the lane opens the session in the place of the board, in every layout. The lane stays.
It looks as in [the approved picture](images/strip-open-session.png). What differs, and why:

- **No "It passed in 48 s".** The log of a session has no such time: from a call to its result it also counts how long you took to allow it.
- **No "6 files changed" with lines added and removed.** The log does not say it, and `git diff` can start programs that the folder names,
  in which an agent writes. So the column lists the files that the agent edited in this turn, by their names.
- **The two buttons** (B-142) are where the picture has them, above the files. What came of a tap stands above them, in the place of "m-control only watches
  this session", so that no sentence moves a button away from the finger. Only when Windows says so, it says that something is in front.
- **The steps are the last turn:** from your last prompt on, one short sentence for each call, or for several of one kind in a row. A call
  that failed, was not allowed or has no result has a sentence of its own. Below them is the last answer, whole and formatted. "Conversation"
  shows everything that was said, with the same steps in between.
- **What waits is lit by the status alone.** The log is late: in a terminal, the call that waits is normally not in it before you have
  answered. So the view says "Needs permission. The terminal shows for what.", and below it, not lit, "Open right now:" with each call
  that has no result, whole. It never says which of them waits, because nobody knows.
- **It opens at the last word:** what is lit is on the screen, also below a long text. A long answer begins at its first line.
- **A line has 100 characters at most,** and a table and code have the whole column, and scroll sideways in themselves.
- **Nothing moves while you read.** At the end, the view follows the agent. Further up, a line "New below" appears with "To the end".
- **"Whole window" covers the lane too, and is for reading.** It has no right column: what waits says where to answer, and the files end the
  steps. A line has up to 140 characters, so a screen has 1.6 times as much running text. One row at the top has the count, the newest wait
  and the oldest one, lit, and then the session and its controls. A tap on a wait opens it. Esc leads back to the lane first, and then to the
  tile. The two buttons are in that row, before the switch. On the strip they are called "Terminal" and "Folder" there, and the way back "Lane", so that it
  stays one row; a screen reader says the whole names. What came of a tap stands there in the place of the names and the status, for 15 seconds. On a desktop it
  is one line below.
- **A link is its text and its address, and a picture is the characters that it is.** What an agent writes is not trusted.
- **While the hub does not answer,** the text stays, the head says since when, and nothing is lit.
- **It stays open until somebody closes it.** A page that is loaded again shows the board.

**The lane names who waits** (B-211), the oldest first, each with its time, its status and where it runs, and without the wait bar until
B-209. When more wait than fit, a line counts those in between, and the newest always has the last row. In a window that is too low for two
rows there are the newest and the oldest only, as "Newest of 6".

### When Approve and Deny work

A tile and the buttons on the request sheet can lie at the same point, so a double tap on
"Answer here" would answer a request nobody has read. These rules prevent it, for touch,
mouse and Enter alike:

- **A press counts only if it started after the sheet had been still for one second.**
  Until then both buttons are dimmed.
- **The second starts again whenever the buttons move or the requests change:** one is
  answered, arrives or disappears, or the window changes its size.
- **A press that does not count does nothing**, however long it is held. Holding Enter
  never presses twice.
- **The keyboard focus never starts on Approve.** It starts on the text of the first
  request, and again there after each answer. Down leads to Deny first.
- **The buttons are always on the screen, and [a long request scrolls](images/strip-long-request.png)
  above them.** Approve works only after the end of the request has been on the screen, and
  a line above the buttons says so. Deny does not need the end.

## Names that do not fit

**What m-control says itself is never cut off**, in any font. `pnpm look` checks it. Names
from your work may be: the project, the title, the branch, a file. Project and branch lose
their middle, because both ends say something. Where fewer than seven letters fit, only the start stays.

- **With a mouse or the keyboard, a tooltip shows the whole name**, on mouse-over and on
  focus, and only when the name is really cut. The code measures that at this moment,
  because the font, the size and the window change it. A name that a script has shortened
  in the middle has to say so itself: `scrollWidth` does not see it.
- **On touch there is no tooltip.** The details and the chat of a session show the project,
  the title and the branch in full, on more lines if they need them. In the mockup both cut
  the project and the title, and the branch is missing.

## Touch, mouse and keyboard

All three do everything. Mouse-over, keyboard focus and pressed each have
[their own look](images/strip-touch-mouse-keyboard.png). The focus ring has a light line on
both sides on light themes, and a dark one on dark themes, so it shows on every colour. It is around a control, and
inside of a tile and of a section in the list of the settings: there, the edge of the window or of what scrolls would cut it (B-134).

| Key | Does |
|-----|------|
| Arrows | Move between sessions and buttons. On a long request, up and down scroll it first. |
| Enter | Open, or press the button |
| Esc | Close what is open, and back to where you were |
| N | Jump to the longest wait. Works on the board only. |
| ? | List the keys, from everywhere but under a notice. The arrows do not lead out of one either. |

- **The page lists only the keys that work** (B-111): not N yet.
- **In the page of a section of the settings, up and down go to its next control, and scroll it when there is none.** One
  without a control, such as About, is reached with the right arrow when it scrolls. Up and down then scroll it, and left leads out.
- **The focus goes with the settings:** to the open section when they open, and back to "Settings" when they close.

### Moving a tile

Added on 2026-12-27 at the owner's request (B-103). The mockup does not have it.

- **A long press lifts a tile** (350 ms in the spike), before the finger moves. The spot it would
  go to is highlighted, and letting go drops it. A drop outside the board puts it back.
- **A tap still opens the session.** A tap never moves a tile, and a drag never opens one.
- **Mouse:** press and move. **Keyboard:** Space lifts and drops, arrows choose the spot, Esc puts
  it back.
- **The tile is inserted** ([ADR-0017](../adr/0017-angular-for-the-dashboard-with-a-drag-of-our-own.md#decision)).
  Only the tiles from the new spot towards the old one, up to the first empty spot, make room.
  The others stay.
- **A tile may leave its project's group.** The group only decides where a new session appears.

## Settings

Laid out as in an IDE: [sections on the left, one page on the right](images/strip-settings-alerts.png).
Three things are different, because this is a status board:

- The lane stays visible, so you never miss a wait while changing a setting.
- A change applies at once. There is no Save button.
- The alert limits are shown on the wait bar itself, which moves as you change them.

**Built with B-111:** Appearance, Keyboard and About. **Built with B-217:** the two limits of Alerts. Nothing is shown before it works, so
the rest of Alerts comes with B-209 and B-210, and Agents with the observers. What differs from the mockup, on purpose:

- **Every choice has a thin line around it, in every theme.** In High contrast a choice had the colour of its ground, and looked like
  plain text.
- **The check of the chosen theme is in the corner of its tile.** "High contrast" leaves no room for it beside the name.
- **A font shows when all its files are there,** and its name in the list too. Until then the old one stays, also while the hub does
  not answer.
- **When the system asks for less motion, nothing moves with "Full" either,** and the page says so.
- **About says "This page" with one version,** since when this screen is signed in and as which device, and the two licences.
- **Where a section has no room its page scrolls.** In the lowest windows, such as 844 × 300, the list of the sections does too, and
  "Close" stays.
- **The rows of Alerts say what the limits do today:** "Mark on the wait bars at" and "Wait bars are full at", and that no alert comes
  yet. B-209 gives them the words of the mockup.
- **A limit goes in steps of 5 minutes:** the alert limit from 5 up to one step below the takeover limit, and that one up to 120. A button at
  its end is dimmed and keeps the focus.
- **"Alert" below the bar moves aside** where "0" or "Takeover" is. With a takeover limit of 120 minutes the mark can be at either end.
- **In the narrowest window** the buttons are below the name, and "120 min" can take two lines. No button moves when a value changes.

| Section | Holds | Applies to |
|---------|-------|------------|
| Alerts | Alert limit, takeover limit, "remind me" time, what a failure does, sound, quiet hours | All screens |
| [Appearance](images/strip-settings-appearance.png) | Theme, brightness, font, motion | This screen only |
| [Agents](images/strip-settings-agents.png) | Which sources are read | All screens |
| [Keyboard](images/strip-settings-keyboard.png) | The list of keys | |
| [About](images/strip-settings-about.png) | Versions, licences | |

**Themes:** Panel (default), Signal (the brand colours), Pine, Plum, Harbour and High
contrast, [each in dark and light](images/themes.png). **Fonts:** Barlow (default),
Sofia Sans, Inter Tight, Atkinson Hyperlegible, Iosevka and the system font
([five of them](images/fonts.png)).

A theme is only a list of colours, and a font is a name plus a width factor. Neither
can change the layout. Every theme and font has to pass an automatic check, or one of
them will break without anyone noticing: contrast in `packages/tokens/src/contrast.ts`, and
nothing cut off in `pnpm look`.

## Sizes

The Xeneon Edge is about 355 × 100 mm, so 1 mm is 1 % of the strip's height. Everything
on the strip is sized that way, so Windows scaling changes nothing you see. The table is what
was approved. A change goes into `packages/tokens/src/sizes.ts` and nowhere else.

| | Minimum | At 100 % | At 125 % | At 150 % |
|---|---------|----------|----------|----------|
| Viewport | | 2560 × 720 | 2048 × 576 | 1707 × 480 |
| Any touch target | **10 mm**, 2 mm apart where a slip matters | 72 px | 58 px | 48 px |
| Approve and Deny | **14 mm**, 8 mm apart | 101 px | 81 px | 67 px |
| Text | **3.5 mm** | 25 px | 20 px | 17 px |
| 44 CSS px, for comparison | | 6.1 mm | 7.6 mm | 9.2 mm |

Labels are placed by their visible letters (`text-box: trim-both cap alphabetic`), not
by the font's line box. That keeps them centred in every font. It works in the
Chromium used for these checks (159); check it in any other browser.

## Logo and version

The full logo is on the desktop, the symbol on the strip, a one-colour version on alert
colours and everywhere in the Signal theme. The version is next to it. A development build
should say `v0.3.0-dev`, so that nobody mistakes it for the installed one.

The page draws the logo with the colours of the theme (`--c-brand-ink`, `--c-brand-spot`), so it follows the brightness and
has one colour in Signal and on an alert by itself. The files in `apps/dashboard/public/brand/` are the reference, and a
test compares the two.

## Not confirmed yet

- **On a real Xeneon:** the 10 mm and 3.5 mm minimums, the brightness of a full strip in
  the evening, and whether the slow pulse helps or annoys. The mockup assumes about
  70 cm between eyes and strip.
- **The font "System" on Linux.** Its width is made for Segoe UI, and `pnpm look` checks it
  on Windows only.
- **The red alert** was added after the approval, at the owner's request.
- **The settings by a finger on a real strip, and in Segoe UI.** `smoke-page` checks them in Chrome with touch, and on Windows in CI.

## Where settings are stored

Decided with B-114, built with the items that bring a setting (B-111, B-115, B-124):

- **A screen is one browser that is signed in.** Its theme, brightness, font and motion stay in the
  storage of that browser, so the page has them before the hub answers. Two windows of one browser
  look the same.
- **What all screens share,** such as the alerts and which agents are read, is in the store of the hub.
  It is changed through the dashboard or the API, and every screen gets the new state at once. When
  two change it together, the last one wins for each field.
- **What names a path, a command or a credential of this machine** stays in `~/.m-control/config.json`.
  The hub reads that file and never writes it.

## What B-102 changed

Every token that has another value than the approved mockup, and every status word, shape
and size that changed with it. The mockup and the images here still show the old values.

**The specimen is a test page, not the design.** `pnpm look` draws enough of each screen to
check the tokens, and may be simpler than the mockup: spaces, the order of things and small
details can differ. For the layout of a component, the mockup and this README decide.

**Colours**

| What | Was | Is | Why |
|------|-----|----|-----|
| Muted text on light themes | Panel `#3a4a52`, Pine `#3a504c`, Plum `#4e3d5d`, Harbour `#33466a` | `#314048`, `#374d49`, `#493858`, `#2f4165` | 3.89 to 4.32 on a free place, now at least 4.5 |
| Red in Harbour, dark | `#cf2740` | `#ce2640` | A button on it had 4.46 under the mouse |
| Empty part of a wait bar in the lane, in Signal, light | `#6a665e` | `#4f4b44` | 1.98 against the filled part, now 3.0 |

**Shapes**

| What | Was | Is | Why |
|------|-----|----|-----|
| Focus ring | A line in the colour of the grout inside of it. The text of a request had a thinner ring of its own, 0.8 | A light or dark line on both sides, 0.4 wide instead of 0.3, and the same ring everywhere | 1.4 to 2.8 on the grout of light themes and High contrast, now at least 6 |
| Mark on the wait bar | One gap, and in the settings one light line | A gap between two lines | 1.5 to 2.5 on the empty part, now at least 3 |
| "Answer here" on a desktop with a touch screen | 33 px high | 44 px | The minimum for a finger |
| Six small values | Selected session on a desktop 1.2, takeover edge 2, corner of a key 1.2, outline of a text box and a theme 0.4, line beside a tool call and around the chosen small tile 0.8 | 1.1, 1.8, 1.4, 0.5, 0.9 | They follow the few widths and radii that the other parts have |

**Texts**

| What | Was | Is | Why |
|------|-----|----|-----|
| Agent on a tile | "Claude Code" | "Claude" | "Claude Code · VS Code" was cut in Atkinson next to "read 9 min ago" |
| Last known status | "Was working when last read", "Had finished when last read" | "Last seen: working", "Last seen: done" | Cut in Atkinson, the second also in Iosevka. The colon came with B-125 |
| A finished turn | "Done, not read" | "Done", also in the mockup | Decided by the owner when he saw it with real sessions (B-140): he had read the answer, and only not replied. The images still have the old words |
| An hour or more | "72 min", "read 72 min ago" | "1 h 12", "read 1 h ago"; later "12 h", "3 d" | Three digits did not fit in the lane, on an alert or on a tile. The mockup shows no wait over 55 min |
| Width factor | Sofia Sans 0.98, Atkinson 0.89, Iosevka 0.92 | 0.965, 0.88, 0.88 | "Needs permission · Terminal" was cut in the lane in all three |
| "Nothing needs you", "Can’t tell", "No agents" | The same size in every font | They follow the width factor | "Nothing needs you" went on to a second line in Sofia Sans, Atkinson and Iosevka |
| Name on a compact tile | Leaves 14 for the time | Leaves 15 | Room for "9 h 59" |

**Texts on a tile that has no room for them** (B-125). A tile takes the first form that fits, measured in the browser, because
the font decides it.

| Long | Shorter |
|------|---------|
| "Needs permission", "Probably needs permission" | "Permission", "Permission?" |
| "Grok Build · Terminal" | "Grok Build" |
| "Last seen: needs permission" | "Was: Permission" |
| "Answer in the desktop app" | "Answer in the app" |
| "It cannot say if it waits" | "Cannot say if it waits" |
| "Project unknown" | "No name", and "?" on the smallest tile |

**Too small to notice**

- Text of several lines has one line height, 1.3. It was 1.2 to 1.4, and 0.95 for the
  heading of a takeover, which matters only when that heading needs two lines. That heading
  also had its letters 0.01 em closer.
- Spaces outside of a tile follow one scale, so some differ a little from the mockup.
- Letters are up to 7 % wider or narrower at some sizes. They are equally tall in all fonts
  through `size-adjust` in the font files' CSS. The mockup used `font-size-adjust`, which
  Chrome 159 applies twice at some sizes, so a word could fit at one scale and be cut at the
  next.

The strip has no layout for 9 to 12 large tiles. The picture of
[every status](images/strip-every-status.png) has 12, only to show them together, and the
texts are not made to fit there.

## What this changes for other items

| Item | Consequence |
|------|-------------|
| B-105 | The logo and the version label. |
| B-111, B-124 | A settings page with sections, and the way to it. |
| B-209 | A failure raises an alert. The limits come from settings. What "Got it" and "Remind me" silence, and for how long, is defined above. |
| B-210 | Sound and quiet hours have a place in the settings. |
| B-212 | "Attention first" is the lane's job. Tiles keep their spot until you [move them](#moving-a-tile). |

## Rejected directions

**[Time](images/rejected-time.png).** Each session is a line that runs to now, as on a
strip-chart recorder. Best at showing how long a wait or a lost reading lasts. Rejected
because it starts empty after a hub restart and fits only eight rows.

**[Need](images/rejected-need.png).** The longest wait takes most of the strip. Best from
across the room. Rejected because the layout moves with every wait, and a real alert has
little left to add.

## References and licences

- Annunciator panels and the "dark cockpit" idea: normal is unlit, each light has a fixed
  spot.
- Strip-chart recorders: when the pen lifts, the paper shows it.
- [SideCrab](https://github.com/Dixie-sketch/Clawdeck): a signal that grows with the age
  of the oldest question.
- [Seshboard](https://github.com/estruyf/seshboard): "next oldest wait" as the main order.
- [c9watch](https://github.com/minchenlee/c9watch): say how many sessions are not shown.

Fonts in the mockup, all under the SIL Open Font License 1.1: Barlow Semi Condensed, Sofia
Sans Semi Condensed, Inter Tight, Atkinson Hyperlegible Next, and Iosevka cut down to Latin
characters. The licence and the five copyright lines are in [OFL.txt](OFL.txt), and at the
bottom of the mockup's first page, so they travel with the file. The status icons were drawn for this mockup. The logo is from the owner's
brand kit.
