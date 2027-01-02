# dashboard Specification

## Purpose

What the page of the dashboard does that its user can see: how a browser becomes a device of the hub, what the page
keeps, what it says, how it follows its hub, what its tiles and its lane say about the sessions, and how it fits its window
and the look that its screen has. The page is served by the hub (`hub-api`) and opened by `mctl hub open` (`cli`).

## Requirements

### Requirement: The page signs in with the code of its address
A page that is loaded with a code after `#` and is not signed in SHALL trade that code at the hub for a credential, and
SHALL keep the credential in the storage of the browser for the origin of the page. Every later visit of that browser
SHALL be signed in without a code.

A browser that keeps nothing for the page SHALL be told that it is not signed in, and its code SHALL NOT be traded,
because it would be another device at every visit.

#### Scenario: The first visit
- **WHEN** `mctl hub open` leads a browser that was never signed in to the page
- **THEN** the page says that it is signed in

#### Scenario: A later visit
- **WHEN** the user opens the address of the hub in that browser again, without a code
- **THEN** the page says that it is signed in

#### Scenario: Another browser
- **WHEN** the user opens the address of the hub in a browser that was never signed in, without a code
- **THEN** the page says that it is not signed in, and names the command that signs it in

#### Scenario: A browser that keeps nothing
- **WHEN** the storage of a browser is turned off, and `mctl hub open` leads it to the page
- **THEN** the page says that it is not signed in, and the hub has no more devices than before

### Requirement: The code leaves the address at once
The page SHALL take the code out of the address bar before it does anything else, whether the code is used or not. The
page SHALL NOT show, log or keep the code or the credential anywhere but the credential in its storage.

#### Scenario: After the sign-in
- **WHEN** the page was opened with a code
- **THEN** the address bar shows the address without it, and the place of the board

### Requirement: A page that is signed in spends no code
A page that is loaded with a code while the hub knows its credential SHALL NOT trade the code. The hub SHALL have no
more devices afterwards than before.

#### Scenario: Opened every day
- **WHEN** the user runs `mctl hub open` on a browser that is signed in, ten times
- **THEN** the page says each time that it is signed in, and the hub knows one device for that browser

### Requirement: The page keeps its credential until it has a new one
The page SHALL replace its credential only by one that the hub has just handed to it. It SHALL keep the one it has
when the hub does not know it, when a code is refused, when the hub signs nobody in, and when the hub does not answer.

#### Scenario: A hub that could not open its list of devices
- **WHEN** the hub was started while its list of devices could not be opened, a browser that was signed in loads the
  page, and the hub is then started again with the list
- **THEN** the page says "not signed in" during the first run, and is signed in again in the second one, without a new
  code

#### Scenario: An old code
- **WHEN** the page is opened with a code that was used or is older than a minute, in a browser that is not signed in
- **THEN** the page says that the code no longer works and names the command for a new one

### Requirement: The page says what is true
The page SHALL say exactly one state at a time: signed in; not signed in, and how to sign in; code refused; sign-in
failed; the hub does not answer; the hub lets this browser see nothing; too many pages are open; or page and hub do
not fit. It SHALL say that the hub does not answer at the latest five seconds after it was loaded, SHALL say that it is
signed in only when the hub has confirmed the credential in this visit, and SHALL claim nothing before it knows.

#### Scenario: The hub stops while the page loads
- **WHEN** the hub has served the page and stops answering before the page has asked who it is
- **THEN** within five seconds the page says that the hub does not answer, and names a command that says more

### Requirement: The page shows the version of its hub
The page SHALL show the logo of m-control and the version of the hub that served it, also before it is signed in. The
version of a hub of a checkout ends with `-dev`.

#### Scenario: Installed and checked out
- **WHEN** the user opens the dashboard of the installed hub and the one of a checkout side by side
- **THEN** the two pages show different versions, and the one of the checkout ends with `-dev`

### Requirement: The page works under every address of this machine that serves it
The page SHALL send every request to the address that it was loaded from. A page that a dev server serves, which
passes the API on to a hub, SHALL sign in and work as the page of the hub does, with a storage of its own.

#### Scenario: Behind a dev server
- **WHEN** the page is loaded from a dev server on another port and opened with a code of the hub
- **THEN** it is signed in, and the page of the hub itself in the same browser is not affected

### Requirement: The page chooses its layout by its window
The page SHALL show one of three layouts, by the width and the height of its window in CSS pixels: the strip for a
window that is at least three times as wide as high, and for one that is at least twice as wide as high and lower than
480 pixels; the ultrawide for any other window that is at least twice as wide as high; the desktop for every other
window. It SHALL choose again whenever the window changes its size.

#### Scenario: The three screens
- **WHEN** the page is shown in a window of 2560 × 720, of 1920 × 1080 and of 3440 × 1440
- **THEN** it shows the strip, the desktop and the ultrawide

#### Scenario: The Xeneon with scaling
- **WHEN** the page is shown in a window of 2048 × 576 or of 1707 × 480
- **THEN** it shows the strip, with everything in the same place as at 2560 × 720

#### Scenario: A low window
- **WHEN** the page is shown in a window of 844 × 300
- **THEN** it shows the strip

#### Scenario: Higher than wide
- **WHEN** the page is shown in a window of 960 × 1040
- **THEN** it shows the desktop

### Requirement: A layout holds at its border
A layout that is shown SHALL change only when the ratio of the window is beyond a border by 5 % of it, or its height
beyond 480 pixels by 24, so that a window whose size moves around a border does not change its layout with every
movement. A page that is loaded has no layout to hold, and the borders decide.

#### Scenario: Dragged across a border and a little back
- **WHEN** a window of 1920 × 1080 is made lower until the page shows the ultrawide, and then 10 pixels higher again
- **THEN** the page still shows the ultrawide

### Requirement: Nothing of the shell is too small, cut or covered
In every window of at least 640 × 240 pixels the page SHALL show no text smaller than 14 pixels, SHALL NOT cut or
cover a text of its own, and SHALL NOT scroll as a whole. In a smaller window it SHALL scroll, and SHALL NOT make
anything smaller.

#### Scenario: A laptop with scaling
- **WHEN** the page is shown in a window of 1536 × 864
- **THEN** its smallest text is 14 pixels high, and nothing is cut

#### Scenario: A very small window
- **WHEN** the page is shown in a window of 500 × 400
- **THEN** the window scrolls, and the text is as large as in a window of 640 × 400

### Requirement: The lane is in every layout
Every layout SHALL have the lane on the left of the place of the board. In a window that is higher than wide the lane
SHALL stand above the place of the board, over the whole width.

#### Scenario: Half of a monitor
- **WHEN** the page is shown in a window of 960 × 1040
- **THEN** the lane is above the place of the board

### Requirement: The shell shows the logo, the version and the time in every layout
The desktop and the ultrawide SHALL have a bar on top with the full logo, the version of the hub, a way to the
settings and the time of day. The strip SHALL have these in the foot of its lane, with the symbol in place of the full
logo. A browser that is not signed in SHALL see the same shell, and in the place of the board what the page says about
its sign-in. A time of day SHALL have 24 hours and look the same in every language of the browser, here and wherever the
page names one.

#### Scenario: Not signed in
- **WHEN** a browser that was never signed in opens the page
- **THEN** it sees the shell with the version, and in the place of the board that it is not signed in and the command
  that signs it in

#### Scenario: A browser in a language with 12 hours
- **WHEN** a browser in the English of the United States shows the page at half past two in the afternoon
- **THEN** the clock says "14:30", and a hub that is gone since then is told with "14:30" too

### Requirement: The bar has a tab for each place of work
The desktop and the ultrawide SHALL have a row of tabs in the bar, with one tab for each place of work that exists: at
first "Agents" alone, which leads to the board. The page SHALL NOT show a tab for a place that does not exist. The tab
of the place that the settings lie over SHALL stay marked while they are open. Only the tab of the place that is shown
SHALL be named as the current one to a screen reader. The strip SHALL have no tabs.

#### Scenario: The first day in the bar
- **WHEN** the page is shown in a window of 1920 × 1080
- **THEN** the bar has one tab, "Agents", and it is marked

#### Scenario: From the settings
- **WHEN** the settings are open in such a window and the user taps "Agents"
- **THEN** the page shows the board

### Requirement: The logo follows its ground
The logo SHALL be light on a dark ground and dark on a light one, by the brightness that the page shows and not by
the one of the system.

#### Scenario: Dark in a light system
- **WHEN** the system is light and the user has chosen Dark
- **THEN** the logo is the light one

### Requirement: A screen has its own brightness
The user SHALL be able to choose between the brightness of the system, dark and light. The choice SHALL apply at once
and to this browser only, SHALL be kept in the storage of the browser, and SHALL apply to every window of that browser
without a reload. A page that is loaded SHALL show the chosen brightness from its first frame. A browser that keeps
nothing SHALL follow the system.

#### Scenario: Chosen and loaded again
- **WHEN** the user chooses Dark in a light system and loads the page again
- **THEN** the page is dark, and was never light on the way

#### Scenario: Two windows
- **WHEN** the page is open in two windows of one browser and the user chooses Light in one
- **THEN** the other one is light too, without a reload

#### Scenario: Another browser
- **WHEN** the user chooses Dark in one browser
- **THEN** the page in another browser is as it was

#### Scenario: A storage with something else in it
- **WHEN** the entry of the page in the storage is not what the page wrote
- **THEN** the page follows the system, and the browser reports nothing

### Requirement: A place of the page has an address
Every place of the page SHALL have an address of its own, which differs from the address of the page only after `#`.
Opening that address SHALL lead to the place, and the back button of the browser SHALL lead to the place before. For
the back button the sections of the settings SHALL be one place. An address that names no place SHALL lead to a
statement that says so and offers the board.

#### Scenario: The settings by their address
- **WHEN** the user opens the address of the page with `#/settings` at its end
- **THEN** the page shows the settings

#### Scenario: Back
- **WHEN** the user goes from the board to the settings and presses the back button of the browser
- **THEN** the page shows the board

#### Scenario: No such place
- **WHEN** the user opens an address of the page that names no place
- **THEN** the page says that there is no such place, and one tap leads to the board

### Requirement: The page can be installed as an app
The page SHALL name a manifest with the name m-control, or "m-control demo" when its hub is a demo, and its icons, so that a browser which installs pages offers to
install it. No worker SHALL be registered for that. The installed app SHALL open the page of its hub in a window of its
own, and the colour that the page names for that window SHALL follow the brightness and the theme.

#### Scenario: Chrome is asked
- **WHEN** Chrome has loaded the page of a hub and is asked whether it can be installed
- **THEN** it names nothing that is in the way

#### Scenario: The window of the app
- **WHEN** the installed app runs and the user changes the brightness or the theme
- **THEN** the bar of its window changes with the page

#### Scenario: The app of a demo
- **WHEN** Chrome has loaded the page of a demo hub
- **THEN** it offers to install an app with the name "m-control demo"

### Requirement: The page claims nothing about agents that it cannot read
To a browser that is signed in, while the hub has no session, the lane and the place of the board SHALL say that the
hub sees no session now. They SHALL NOT say that no session runs: the page cannot know whether the hub can read them.
They SHALL NOT say so about a hub that has a session, and SHALL NOT say anything about agents to a browser that is not
signed in. Without a session the page SHALL NOT say that nothing needs the user, and it SHALL NOT offer a setting that
does not exist.

#### Scenario: The first day
- **WHEN** a browser that is signed in opens the page of a hub that has no session
- **THEN** the board says that the hub sees no session now, and that this browser is signed in

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in opens the page
- **THEN** neither the lane nor the board says anything about agents

#### Scenario: The first session starts
- **WHEN** a session of Claude Code starts while that page is open
- **THEN** its tile takes the place of that text, without a reload

### Requirement: A code that comes into an open page is used there
A page that is open already SHALL take a code that arrives after `#` out of its address, and the address SHALL show the
place that the page showed before. The code SHALL NOT be reachable with the back or the forward button. A page that is
not signed in SHALL trade it as at its load. Codes that arrive one right after the other SHALL NOT make more than one
device.

#### Scenario: Into an open page
- **WHEN** the page shows the settings, and its address is changed to one with a code after `#`
- **THEN** the page still shows the settings, the address bar shows their address, and no step back or forward
  shows the code

#### Scenario: Two codes at once
- **WHEN** two codes come into a page that is not signed in, the second one before the first one was answered
- **THEN** the page is signed in, and the hub has one more device

### Requirement: The page says when the hub does not answer, and since when
A signed-in page that is shown SHALL say that the hub does not answer within two seconds after the hub has stopped or its
process has ended, and within ten seconds when the hub runs and answers nothing. A page that is not signed in has no stream,
and SHALL say it within ten seconds in every case. It SHALL say since when, by the clock, and
SHALL mark what it still shows as old. It SHALL NOT look as it did while the hub answered.

#### Scenario: The hub is stopped
- **WHEN** the user runs `mctl hub stop` while a signed-in page is shown
- **THEN** within two seconds the page says that the hub does not answer, and since when

#### Scenario: The hub hangs
- **WHEN** the process of the hub is frozen while a signed-in page is shown
- **THEN** within ten seconds the page says that the hub does not answer, and since when

#### Scenario: Three minutes later
- **WHEN** the hub has not answered for three minutes
- **THEN** the page names the time of the last answer and says that it was three minutes ago

### Requirement: The page goes on by itself
When the hub answers again, or another hub has started at the same address, the page SHALL be signed in and current
again within ten seconds, without a reload and without a new code, and SHALL miss no change.

#### Scenario: A hub that hung goes on
- **WHEN** a frozen hub runs again
- **THEN** within ten seconds the page no longer says that the hub does not answer

#### Scenario: A new hub
- **WHEN** the hub is stopped and started again at the same address, with its list of devices
- **THEN** within ten seconds the page is signed in and shows what the new hub knows

#### Scenario: A hub that knows the browser again
- **WHEN** a page says that it is not signed in because the hub could not open its list of devices, and the hub is
  started again with the list
- **THEN** the page is signed in within about a minute, without a reload and without a new code

### Requirement: A page that is shown again does not show old data as current
When a tab is shown again, a frozen tab runs again or the machine wakes up, the page SHALL ask the hub at that moment.
When that question gets no answer, the page SHALL say so, with the time of the last answer, within three seconds, and
within one second when that answer is older than seven seconds.

#### Scenario: Back to the tab
- **WHEN** a tab with a signed-in page is hidden, the hub is stopped, and ten minutes later the tab is shown
- **THEN** the page says that the hub does not answer, and since when, as soon as it is shown

#### Scenario: A tab that the browser froze
- **WHEN** the browser freezes the tab of a signed-in page, a second browser signs in meanwhile, and the tab runs again
- **THEN** the page counts that device within ten seconds

#### Scenario: Back after a moment
- **WHEN** a tab with a signed-in page is hidden, the hub begins to hang, and three seconds later the tab is shown
- **THEN** within three seconds the page says that the hub does not answer

### Requirement: The page loads itself again once for a hub that it does not fit
A page that finds a hub of another contract version, or gets a message that its contract does not allow, SHALL load
itself again, once for that reason. When the page that comes then still does not fit, it SHALL say so, SHALL NOT load
itself again for the same reason, and SHALL show nothing of that hub as current.

#### Scenario: After an update
- **WHEN** the hub is replaced by a version with another contract while a page is open
- **THEN** the page loads itself again and is the page of the new hub, signed in

#### Scenario: Still not fitting
- **WHEN** the page that was loaded again is of another contract version than its hub
- **THEN** it says that the two do not fit together and what to do, and stays

#### Scenario: Two tabs
- **WHEN** two tabs are open when that happens
- **THEN** each loads itself again once

### Requirement: The page tells what was wrong at the start of the hub
A signed-in page SHALL show each notice that the hub reports, with a text of its own for each kind, in a place that
moves nothing else, and never in the colour for "needs you" or for "failed". The user SHALL be able to read the whole
text and to close a notice by touch, mouse and keyboard.

#### Scenario: A replaced store
- **WHEN** the hub replaced a damaged store at its start, and a signed-in page is open
- **THEN** the page says so without being asked

#### Scenario: By keyboard
- **WHEN** the user moves the focus to the notice, opens it with Enter and presses Esc
- **THEN** the whole text was shown, and the notice is closed

### Requirement: A closed notice stays closed while that hub runs
A notice that was closed SHALL stay closed in every tab of that browser, also after a reload, until a hub that was
started later reports that kind again.

#### Scenario: Closed
- **WHEN** the user closes a notice, loads the page again and opens it in a second tab
- **THEN** neither tab shows it

#### Scenario: The same again
- **WHEN** the hub is started again later and replaces a damaged store once more
- **THEN** the page shows the notice again

### Requirement: A hub without its list of devices is told by what the page can know
A hub that could not open its list of devices knows no browser, so no page gets that notice, and a browser that was
removed is answered in the same way. A page with a credential that the hub does not know SHALL say that this browser
was signed in before, name both reasons, and name the command that says whether the list is the reason and the one
that signs it in.

#### Scenario: The list could not be opened
- **WHEN** the hub was started while its list of devices could not be opened, and a browser that was signed in loads
  the page
- **THEN** the page says that it is not signed in, that it was before, and which command says why

#### Scenario: The browser was removed
- **WHEN** a browser with the page open is removed with `mctl hub devices remove`
- **THEN** within a second the page says that it is not signed in, that it was before, and that it may have been
  removed, and it shows nothing of the board

### Requirement: Tabs that open together are one device
Pages of one browser that sign in at the same time SHALL make one device at the hub, and each SHALL be signed in,
whether they came with one code or with several.

#### Scenario: Two tabs, two codes
- **WHEN** two tabs of a browser that was never signed in open at once, each with a code of its own
- **THEN** both say that they are signed in, and the hub has one more device

### Requirement: An answer to the sign-in that comes late still counts
A page that has sent its code SHALL keep the credential of the answer whenever that comes while the page is open, also
after it has said that the hub does not answer.

#### Scenario: A hub that hangs during the sign-in
- **WHEN** the hub is frozen when a new browser sends its code, and runs again twenty seconds later
- **THEN** the page is signed in, and the hub has one more device, which this browser holds

### Requirement: The page of a demo says so all the time
A page whose hub is a demo SHALL show a label that says so, and a frame around the screen,
in every layout, in both modes of every theme, in a low window, before and after the sign-in, and while the hub does
not answer. Nothing on the page SHALL hide or cover either, and they SHALL move and cover nothing that the page of a
real hub shows: the label stands next to the version, or below it when there is no room. The page of a hub that is no demo SHALL show neither.

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in loads the page of a demo hub
- **THEN** the label is shown

#### Scenario: Signed in, in every layout
- **WHEN** a signed-in page of a demo hub is shown as strip, desktop and ultrawide, and in a window of 844 × 300
- **THEN** the label and the frame are shown in each

#### Scenario: The demo hub has stopped
- **WHEN** the demo hub stops while its page is open
- **THEN** the page says that the hub does not answer, and the label is still shown

#### Scenario: A real hub
- **WHEN** a browser loads the page of a hub that was started without `--demo`
- **THEN** no label and no frame is shown

### Requirement: The stream decides whether the page is one of a demo
The page SHALL take from what the hub wrote into it whether its hub is a demo, and from `demo` of `start` as soon as it
has one, which then decides. When that is another answer than before, the page SHALL drop the sessions that it has.

#### Scenario: Behind a dev server
- **WHEN** a page from a dev server is signed in to a demo hub
- **THEN** the label is shown as soon as the page has the first message of the stream

#### Scenario: A real hub at the address of a demo
- **WHEN** a page of a demo hub gets the first message of a hub that is no demo
- **THEN** no made-up session is left on the page when the label goes

### Requirement: The page of a demo names the commands of the demo
Where the page of a demo hub names a command of `mctl hub`, it SHALL name it with `--demo`.

#### Scenario: Not signed in
- **WHEN** a browser that is not signed in loads the page of a demo hub
- **THEN** the page names `mctl hub open --demo`

### Requirement: A device that is gone leaves the page
When the stream says that a device is gone, the page SHALL not count or show it any more, without a reload.

#### Scenario: Another browser is removed
- **WHEN** the page says that the hub knows three devices, and one of the others is removed
- **THEN** the page says two

### Requirement: The board shows every session as a tile
A signed-in page SHALL show one tile for each session that the hub has, in the order of the hub, with the project, the
title, the words and the icon of its status, and for how long it has that status. A tile SHALL keep its spot when its
status changes. Only a session that waits for the user SHALL have the colour for "needs you", and it SHALL have a wait
bar. A status that was inferred SHALL say so.

#### Scenario: The day of the demo
- **WHEN** a signed-in page of `mctl hub start --demo` is shown
- **THEN** it has eight tiles, and the two that wait are lit and have a wait bar

#### Scenario: A status changes
- **WHEN** a session goes from working to waiting for permission
- **THEN** its tile is lit on the same spot, and no other tile has moved

#### Scenario: An inferred status
- **WHEN** the hub says that the status of a working session is not verified
- **THEN** its tile says "Probably working"

### Requirement: A spot without a session is there
A board SHALL have a spot for 8 sessions, or for 20 when it has more than 8, as far as there is room. A spot without a
session SHALL be shown as an empty one, so that no tile changes its size when another session comes or goes.

#### Scenario: One session
- **WHEN** the hub has one session and the page is shown in a window of 2560 × 720
- **THEN** its tile has the size that it has among eight, and seven empty spots are beside it

### Requirement: A tile is large or compact by its room
The board SHALL show large tiles for up to 8 sessions and compact ones for 9 to 20. With up to 8 sessions in a window
where its columns are too narrow for a large tile, it SHALL first have fewer columns, and SHALL show compact tiles only
when large ones would not fit its height.

#### Scenario: Twenty sessions
- **WHEN** the hub has twenty sessions and the page is shown in a window of 2560 × 720
- **THEN** all twenty tiles are compact and on the screen, in five columns

#### Scenario: Eight sessions on the Xeneon
- **WHEN** the hub has eight sessions and the page is shown in a window of 2560 × 720, in any font
- **THEN** all eight tiles are large, in four columns

#### Scenario: Eight sessions in a narrower window
- **WHEN** the hub has eight sessions and the page is shown in a window of 1100 × 800
- **THEN** the tiles are large, in three columns

#### Scenario: Eight sessions in a low window
- **WHEN** the hub has eight sessions and the page is shown in a window of 844 × 300
- **THEN** the tiles are compact

### Requirement: The kind of tile does not change under a finger
When the number of sessions passes 8, the board SHALL keep its kind of tile until nobody has touched it for 10 seconds.
On a board that nobody has touched for so long it SHALL change at once.

#### Scenario: A ninth session
- **WHEN** a ninth session arrives while the user moves a finger over the board
- **THEN** the tiles stay large and the board scrolls, until ten seconds have passed without a touch

#### Scenario: Nobody is there
- **WHEN** a ninth session arrives on a board that nobody touches
- **THEN** the tiles are compact at once

### Requirement: A compact tile says less
A compact tile SHALL show the project, the label of the profile, the title, the status and its time.

#### Scenario: The branch
- **WHEN** the board has nine sessions
- **THEN** no tile shows its branch, its agent or the age of its reading

### Requirement: A status and a time on a tile are never cut or covered
In every window of at least 640 × 240 pixels, the words of a status and every time on a tile SHALL be shown in full and
SHALL NOT be covered, wherever the board is scrolled to. A text of the page itself that has no room on a tile SHALL
take a shorter form, and a tile SHALL NOT get narrower for it. Where the tiles have no room, the board SHALL have fewer
columns and SHALL scroll, and the page as a whole SHALL NOT.

#### Scenario: Twenty sessions in a low window
- **WHEN** the hub has twenty sessions and the page is shown in a window of 844 × 300
- **THEN** no status and no time is cut or covered, and the board scrolls

#### Scenario: The first moment after a resize
- **WHEN** a window with twenty sessions gets smaller, from 1920 × 1080 to 640 × 480
- **THEN** the board is that of the new window as soon as the browser tells the page its size, and the page does not scroll
  in any moment, also not before that

#### Scenario: The smallest window
- **WHEN** the same page is shown in a window of 640 × 240
- **THEN** no status and no time is cut or covered

### Requirement: The times on a tile follow the clock
The time of a status and the age of a reading SHALL be the clock of the browser minus the time that the hub gave, and
SHALL go on without a message of the hub.

Every time on the page SHALL come from one clock: while the hub does not answer, the lane and the tiles SHALL say the
same time since it was heard, at every moment.

#### Scenario: The hub has not answered for a while
- **WHEN** the hub has stopped, and the page is looked at in any moment after that
- **THEN** the lane and every tile that was read before have the same number

#### Scenario: A message between two ticks of the clock
- **WHEN** the hub sends a session that has had its status for 2 minutes
- **THEN** its tile says "2 min", and in no moment "1 min"

#### Scenario: A minute without a message
- **WHEN** a tile says "8 min" and the hub sends nothing about that session for a minute
- **THEN** the tile says "9 min"

### Requirement: A name that is cut can be read in full
A project and a branch that do not fit SHALL lose their middle. With a mouse over a tile, and with the keyboard focus on
it, the page SHALL show in full every name of that tile that is cut, measured at that moment. It SHALL show nothing for a
tile on which no name is cut, and nothing after a touch. A name SHALL be cut between two letters, and SHALL be
shortened again when its room changes.

#### Scenario: A long project
- **WHEN** the mouse is over a tile whose project is cut
- **THEN** the whole name of the project is shown

#### Scenario: The keyboard
- **WHEN** a tile with a cut branch gets the keyboard focus
- **THEN** the whole branch is shown

#### Scenario: Nothing is cut
- **WHEN** the mouse is over a tile whose names all fit
- **THEN** nothing is shown

#### Scenario: A tap
- **WHEN** the user taps a tile whose project is cut, on a touch screen
- **THEN** nothing is shown

#### Scenario: An arrow key to a tile that is scrolled away
- **WHEN** an arrow key moves the focus to a tile with a cut name that the board has to scroll to
- **THEN** the whole name is shown next to that tile

### Requirement: The names in full stay in the window
The names that are shown in full SHALL be inside of the place of the board, in every window of at least 640 × 240 pixels,
and the page as a whole SHALL NOT scroll for them. When they are higher than that place they SHALL scroll in it. They SHALL be
below or above their tile where they have room, and otherwise beside it, and never over it.

#### Scenario: Two long names in the smallest window
- **WHEN** a tile with a long project and a long title gets the keyboard focus in a window of 640 × 240
- **THEN** both names are shown whole and inside of the window, for every tile of the board

#### Scenario: The time of the tile
- **WHEN** a tile with long names gets the keyboard focus in a window of 640 × 240, and the names have no room above or below it
- **THEN** they are beside the tile, and its status and its time can be read

### Requirement: The focus stays on the board when its tile goes
When the session of the tile that has the focus goes, the focus SHALL go to the tile that is on its spot then, or to the
last one, and to the board when there is no tile left.

#### Scenario: One of four goes
- **WHEN** the second of four tiles has the focus and its session goes
- **THEN** the tile that is the second one now has the focus

#### Scenario: The last one goes
- **WHEN** the only tile has the focus and its session goes
- **THEN** the board has the focus

### Requirement: No tile is lit while the hub does not answer
While the hub does not answer, every tile whose status is known SHALL say "No reading", SHALL look as a session that
cannot be read, SHALL keep its spot, and SHALL say which status it had last, and that it was inferred if it was. No tile
SHALL have the colour for "needs you" or for "failed". A tile whose status was unknown SHALL stay as it is. The tiles
SHALL be as before as soon as the hub answers.

#### Scenario: The hub is stopped
- **WHEN** the hub stops while a signed-in page shows a session that waits for permission
- **THEN** within two seconds its tile says "No reading" and "Last seen: needs permission", and is not lit

#### Scenario: The hub is back
- **WHEN** the hub answers again
- **THEN** the tile is lit again and says "Needs permission"

### Requirement: No time on a tile is fresher than what it is about
While the hub does not answer, the time of a tile that was read before SHALL be how long ago the hub was heard, and a
tile that was not read before SHALL keep its own, older time. The age of a reading SHALL be the one of the reading, also
when the hub was heard after it.

#### Scenario: A session that was not read before
- **WHEN** the hub stops, and one session had not been read for nine minutes
- **THEN** three minutes later its tile says "12 min", and that it was read 12 minutes ago

### Requirement: A tile promises nothing that it cannot do
A tile SHALL open its session with a tap, a click and Enter, and SHALL look as a control: it SHALL change under the
mouse, under a finger and with the keyboard focus. A spot without a session SHALL NOT look or act as a control. While
the hub does not answer, a tile SHALL still open its session, and the view SHALL say that the hub does not answer.

#### Scenario: A tap
- **WHEN** the user taps a tile
- **THEN** the session of that tile is open, and the lane is where it was

#### Scenario: A spot without a session
- **WHEN** the user taps a spot that has no session
- **THEN** nothing on the page changes

#### Scenario: A wait in the lane
- **WHEN** the user taps the row of a session that waits, in the lane
- **THEN** that session is open

### Requirement: The board says how many sessions it does not show
With more than 20 sessions the board SHALL show 19 tiles, and in the last spot how many sessions are not shown and
how many of those wait for the user.

#### Scenario: Twenty-three sessions
- **WHEN** the hub has 23 sessions
- **THEN** the board has 19 tiles and says that 4 are not shown

#### Scenario: One of the hidden ones waits
- **WHEN** the hub has 23 sessions and the last one waits for permission
- **THEN** the last spot says that one of the 4 needs the user

### Requirement: The lane says who needs the user
To a signed-in page whose hub answers and has a session, the top of the lane SHALL say as a heading how many sessions
wait for the user, with how many of all sessions are read clearly. A notice of the hub SHALL NOT move it. It SHALL say
none of this while the hub does not answer.

#### Scenario: Two wait
- **WHEN** two of eight sessions wait, and two others cannot be read or cannot say their status
- **THEN** the lane says "2 need you" and "6 of 8 read clearly"

#### Scenario: The hub does not answer
- **WHEN** the hub stops
- **THEN** the lane has no count

### Requirement: A calm lane names who cannot say if it waits
When no session waits, the lane SHALL say "Nothing needs you" and how many sessions do what, and SHALL name every session that cannot be read or cannot
say its status: by its project, with its title when the project has several sessions, and with a count for each
project when there are more than three. When no session can be read it SHALL say "Can't tell", and SHALL NOT say that
nothing needs the user.

#### Scenario: Nothing waits, and one cannot say
- **WHEN** no session waits and the session of the project moss has an unknown status
- **THEN** the lane says "Nothing needs you" and that moss cannot say if it waits

#### Scenario: Nobody can be read
- **WHEN** every session is unread or unknown
- **THEN** the lane says "Can't tell"

### Requirement: A place shows the tiles and the lane in every state
The page SHALL have a place at `#/kitchen-sink` that shows a tile in every status, large and compact, inferred, with
nothing known, with long names, at the smallest size of each kind, and all of these as while the hub does not answer;
and the top of the lane in each of its cases. It SHALL show them in each layout at once, with a time that stands still,
and SHALL say on top that everything on it is made up. It SHALL need no hub and no sign-in, and no other place
SHALL link to it.

#### Scenario: Without a hub
- **WHEN** a browser opens `#/kitchen-sink` of a page whose hub does not answer
- **THEN** every status is shown as a large and as a compact tile, below a sentence that says that they are made up

### Requirement: Nobody takes a made-up tile for a real session
The sentence that everything at `#/kitchen-sink` is made up SHALL stay in view wherever that place is scrolled to.

#### Scenario: At the end of the place
- **WHEN** `#/kitchen-sink` is scrolled to its end in a window of 640 × 240
- **THEN** the sentence is still shown

### Requirement: The page says that the board is old while the hub does not answer
While the hub does not answer and the board still shows sessions, the lane SHALL say, next to since when, that the
board shows what the hub said last.

#### Scenario: With sessions on the board
- **WHEN** the hub stops while the board shows eight sessions
- **THEN** the lane says "The board shows what it said last."

#### Scenario: Without a session
- **WHEN** the hub stops while it had no session
- **THEN** the lane does not say it

### Requirement: The page changes with the hub
A page that is signed in SHALL show what the hub knows as the hub changes it, without being loaded again. While the hub
has no session, it SHALL say how many devices the hub knows. It SHALL NOT say that there are no agents while the hub
has a session.

#### Scenario: Another browser signs in
- **WHEN** a page is signed in at a hub without a session, and a second browser signs in at the same hub
- **THEN** the first page counts one device more within two seconds

#### Scenario: A session comes
- **WHEN** a signed-in page is open at a hub, and the hub gets its first session
- **THEN** the page has a tile for it, and says no more that there are no agents

### Requirement: The lane of a demo says that its sessions are made up
While the page of a demo hub that answers has sessions, the lane SHALL say that they are made up. The page of another
hub SHALL NOT.

#### Scenario: The lane of a demo
- **WHEN** a signed-in page of a demo hub has eight sessions
- **THEN** the lane says "These sessions are made up."

### Requirement: A screen has its own theme, font and motion
The user SHALL be able to choose one of the themes and one of the fonts of the design, and between full and reduced
motion. A theme and a motion SHALL apply at once, and a font as soon as the page has its files. Each choice SHALL apply
to this browser only, SHALL be kept in the storage of the browser, and
SHALL apply to every window of that browser without a reload. A page that is loaded SHALL show the chosen theme from
its first frame.

#### Scenario: A theme, chosen and loaded again
- **WHEN** the user chooses the theme Pine and loads the page again
- **THEN** the page has the colours of Pine, and never had those of another theme on the way

#### Scenario: Two windows
- **WHEN** the page is open in two windows of one browser and the user chooses a theme in one
- **THEN** the other one has that theme too, without a reload

#### Scenario: Another browser
- **WHEN** the user chooses a theme, a font and reduced motion in one browser
- **THEN** the page in another browser is as it was

#### Scenario: Reduced motion
- **WHEN** the user chooses "Reduced"
- **THEN** nothing on the page moves any more

### Requirement: An open page changes its font only when all of the new one is there
A font that is chosen while a page is open SHALL be shown there only when the page has all of its files: for every
letter that the font has, and in both weights. Until then every text SHALL stay as it was, in every window of that
browser, and the page SHALL try again whenever the hub answers. Going back to a font that the page has had SHALL need
no file.

#### Scenario: A font
- **WHEN** the user chooses the font Atkinson
- **THEN** every text of the page is in that font, and none was shown in a third font or not at all meanwhile

#### Scenario: A font while the hub does not answer
- **WHEN** the user chooses a font whose files the page does not have yet, and the hub does not answer
- **THEN** every text stays as it was, in every window of that browser, and changes to the chosen font when the hub answers again

#### Scenario: Only some of the files come
- **WHEN** the user chooses a font, the letters of English come, and the ones that Polish has besides or one of the weights do not
- **THEN** every text stays as it was, also a name such as "Zażółć", until the rest has come

#### Scenario: Back to the font of before
- **WHEN** the user goes from Barlow to Inter Tight, and the hub hangs when he chooses Barlow again
- **THEN** every text is in Barlow at once

#### Scenario: The names in the list of the fonts
- **WHEN** the section Appearance is opened while the hub does not answer
- **THEN** the name of every font can be read, in the font of the page until its own is there

### Requirement: A page that is loaded gets all of its font by itself
The texts of a page that is loaded SHALL wait for the font of this screen. A letter whose file fails, or has not come
after some three seconds, SHALL be shown in a font of the system meanwhile. The page SHALL ask again for what is missing
whenever the hub answers, and SHALL show each letter in the font of this screen as soon as its file is there, without a
reload.

#### Scenario: All files come
- **WHEN** the user has chosen Atkinson and loads the page again
- **THEN** no text of the page was in another font on the way

#### Scenario: The hub goes away while the page is loaded
- **WHEN** the hub sends the page and stops before it has sent the files of its font, and is started again
- **THEN** the texts are in a font of the system meanwhile, and in the font of this screen within ten seconds after the hub answers, without a reload

#### Scenario: Only the letters of Polish are missing
- **WHEN** a page is loaded and only the file with the letters that Polish has besides fails
- **THEN** "Zażółć" is in two fonts until the hub answers the next time, and in the font of this screen after that

### Requirement: A choice of the look never claims more than is true
While the system asks for less motion, nothing SHALL move with either choice, and the page SHALL say so next to the
choice. A value in the storage that the page does not know SHALL count as the default, and SHALL not be replaced until
the user chooses.

#### Scenario: A system that asks for less motion
- **WHEN** the system asks for less motion and "Full" is chosen
- **THEN** nothing moves, and the page says under the choice that the system asks for it

#### Scenario: A value of a newer page
- **WHEN** the entry in the storage names a theme that this page does not know
- **THEN** the page shows the default theme, leaves the entry as it is, and the browser reports nothing

### Requirement: The page lists the keys that work
The section Keyboard SHALL list the keys of the page with what each does, and every key of that list SHALL do what
its line says. The key `?` SHALL open that list from every place of the page, except while the user types a text and
while something lies over the board.

#### Scenario: Every listed key works
- **WHEN** the user presses a key of the list
- **THEN** the page does what the line of that key says

#### Scenario: The question mark
- **WHEN** the page shows the board and the user presses `?`
- **THEN** the page shows the section Keyboard

#### Scenario: Under a notice
- **WHEN** a notice of the hub is open and the user presses `?`
- **THEN** the notice stays, and the place below it is the one it was

### Requirement: The page says what it is and which device it is
The section About SHALL show the version of the page, SHALL name the licence of m-control and the licence of its
fonts with the name of each font, and SHALL say since when this browser is signed in and as which device, with the first
eight characters of its id, as `mctl hub devices` lists it. It SHALL do so whether the hub has a session or not. A
browser that is not signed in SHALL be told so there, and while the hub does not answer the section SHALL say that this
is not known.

#### Scenario: Which device
- **WHEN** two browsers are signed in at a hub, and the user looks at the section About of one
- **THEN** the id there is the beginning of exactly one line of `mctl hub devices`

#### Scenario: A hub with sessions
- **WHEN** a signed-in page of `mctl hub start --demo` shows the section About
- **THEN** the section says since when this browser is signed in and as which device

#### Scenario: The hub does not answer
- **WHEN** the hub is stopped while a page shows the section About
- **THEN** the section says that it is not known while the hub does not answer, and names no id

#### Scenario: Not signed in
- **WHEN** a browser that is not signed in shows the section About
- **THEN** the section says that this browser is not signed in, and names no id

### Requirement: Leaving the settings leads to where the user was
Esc, "Close" and the back button of the browser SHALL each lead from any section of the settings to the place that was
shown before the settings were opened, however many sections were opened meanwhile.

#### Scenario: Three sections and back
- **WHEN** the user opens the settings from the board, then Keyboard, then About, and presses the back button once
- **THEN** the page shows the board

### Requirement: The focus follows the settings
When the settings are opened, or another section of them, the keyboard focus SHALL be on the section that is open. When
they are left by Esc, by "Close" or by the back button, the focus SHALL be on the control that opens the settings. A
tab that the user pressed to leave them SHALL keep the focus. A notice that lies over the place SHALL keep it too, and
a page that is loaded SHALL set none.

#### Scenario: Esc and Enter
- **WHEN** the user presses Esc in the settings and then Enter
- **THEN** the page shows the board after the first key and the settings after the second

#### Scenario: A tab of the bar
- **WHEN** the settings are open and the user presses Enter on the tab "Agents"
- **THEN** the page shows the board, and the focus is on that tab

#### Scenario: The question mark inside of a section
- **WHEN** the focus is on a choice of Appearance and the user presses `?`
- **THEN** the page shows Keyboard, and the focus is on that section in the list

### Requirement: The page of a section can be read with the keyboard alone
In the page of a section, the up and down arrows SHALL first lead to its next control, which SHALL come into view as a
whole, and SHALL scroll the page where it has no further control that way and is not at its end. The page of a section
that scrolls and has no control SHALL be reached with the right arrow from the list of the sections; the up and down
arrows SHALL then scroll it and SHALL NOT leave it, and the left arrow SHALL lead out of it.

#### Scenario: A text without a control
- **WHEN** the section About is open in a window of 640 × 240, and the user presses the right arrow and then the down arrow until nothing moves any more
- **THEN** the last line of the section is in view

#### Scenario: From control to control
- **WHEN** the section Appearance is open in a window of 844 × 300, and the user presses the down arrow until nothing moves any more
- **THEN** each control that got the focus was in view as a whole, and the last line of the section is in view

### Requirement: Nothing of the settings is cut in any font
In every font that can be chosen and in every layout, down to a window of 640 × 240 pixels, no heading, name or
control of the settings SHALL be cut, covered or outside of its part, and no control SHALL be lower than a finger
needs. A choice SHALL look like a control in every theme, chosen or not. What has no room SHALL scroll inside of the
page of the section, or inside of the list of sections, and the open section and the control that closes the settings
SHALL stay in view.

#### Scenario: The heading in a wide font
- **WHEN** the section Appearance is shown in a window of 640 × 240 in Inter Tight, Atkinson or Sofia Sans
- **THEN** the heading "Appearance" is shown in full

#### Scenario: A low window
- **WHEN** the section Appearance is shown in a window of 844 × 300
- **THEN** the page of the section scrolls by a finger, by the wheel of a mouse and by the keyboard, and the sections, "Close" and the lane are in view

#### Scenario: The smallest window
- **WHEN** the section About is shown in a window of 640 × 240
- **THEN** "About" is marked and in view in the list of sections, "Close" is in view, and every value of the section can be read

#### Scenario: High contrast
- **WHEN** the theme High contrast is chosen
- **THEN** every choice of Appearance has a line around it, and the mark of the chosen theme does not touch its name

### Requirement: The ring of the keyboard focus is whole
Every control that has the keyboard focus SHALL have a ring around it or inside of its edge. In every place and every
window of at least 640 × 240 pixels, nothing SHALL cut that ring and nothing SHALL lie over it: no part of the page that
scrolls, not the edge of the window, no other control and no name that is shown in full.

#### Scenario: The list of the sections
- **WHEN** the first, a middle or the last section in the list of the settings gets the keyboard focus
- **THEN** its ring is shown on all four sides

#### Scenario: A tile at the edge of the window
- **WHEN** the last tile of the first row gets the keyboard focus on a strip
- **THEN** its ring is shown on all four sides

### Requirement: An open notice keeps the arrow keys
While a notice of the hub is open, the arrow keys SHALL lead only to its own controls and to those of the other open
notices, and where there is none that way they SHALL scroll the notices. The key `?` SHALL do nothing then.

#### Scenario: "Settings" is near
- **WHEN** a notice is open on a desktop, and the user presses each arrow key
- **THEN** the focus stays in the notice

### Requirement: The focus outlives a change of the layout
When the window gets a layout without the control that has the keyboard focus, the focus SHALL be on the control that
opens the settings. A page on which nobody had the focus SHALL give it to none.

#### Scenario: From a desktop to a strip
- **WHEN** "Settings" or the tab "Agents" in the bar has the focus and the window becomes a strip
- **THEN** the focus is on the control of the strip that opens the settings, and it is there also after the way back

### Requirement: Right leads from the sections into the page of the open one
From the list of the sections, the right arrow SHALL lead to a control of the page beside it, also when a control outside
of that page is nearer.

#### Scenario: A small window
- **WHEN** the section Appearance is open in a window of 640 × 480, where "Settings" in the bar is near, and the user presses the right arrow in the list of the sections
- **THEN** the focus is on a choice of Appearance

### Requirement: The made-up place shows whole pages too
The place at `#/kitchen-sink` SHALL also show whole pages, so that every part of the page is there: without a session,
with each notice and with all of them opened, with each reason why the page is not signed in, with each section of the
settings, and for an address that names no place. A click or a key on one of them SHALL do nothing.

#### Scenario: Without a sign-in
- **WHEN** a browser that is not signed in opens `#/kitchen-sink`
- **THEN** every section of the settings, the opened notices and the bar are shown, and a click on one of their controls changes nothing

### Requirement: The section Alerts sets the two limits of all screens
The section Alerts SHALL show the alert limit and the takeover limit that the hub has, each with a button for less and
one for more, and a wait bar that shows both. It SHALL say that it applies to all screens. A press SHALL change the
limit by one step, and the hub SHALL have the new limit. The chosen value SHALL be shown at once, and the wait bar of
the section SHALL follow it.

#### Scenario: A tap
- **WHEN** the hub says 10 and 30, and the user taps "more" in the row of the alert limit
- **THEN** the row says 15 min, the mark of the bar in the section moves, and the hub has the alert limit 15

#### Scenario: Another screen
- **WHEN** the section is open on two screens, and the user changes the takeover limit to 45 on one of them
- **THEN** the other one says 45 min within a second, without a reload

#### Scenario: By the keyboard alone
- **WHEN** the user moves to "more" of the takeover limit with the arrow keys and presses Enter three times
- **THEN** the hub has the takeover limit 45, and the focus is still on that button

#### Scenario: Taps in a row
- **WHEN** the user taps "more" three times faster than the hub answers
- **THEN** the row says 25 min after the third tap, and the hub ends with 25

### Requirement: A limit is chosen in steps, between its ends
A step SHALL be 5 minutes. The alert limit SHALL go from 5 minutes up to one step below the takeover limit, and the
takeover limit from one step above the alert limit up to 120 minutes. A button that would lead past that SHALL look
unavailable, SHALL do nothing, and SHALL keep the keyboard focus. A limit that is not on a step SHALL be shown as it
is, and a press SHALL lead to the next step.

#### Scenario: At the other limit
- **WHEN** the hub says 25 and 30
- **THEN** "more" of the alert limit and "less" of the takeover limit look unavailable, and a press changes nothing

#### Scenario: At the end
- **WHEN** the takeover limit is 120 minutes and the focus is on its "more"
- **THEN** a press changes nothing, and the focus stays on that button

#### Scenario: A limit from somewhere else
- **WHEN** the hub says an alert limit of 7
- **THEN** the row says 7 min, "less" leads to 5 and "more" to 10

### Requirement: The section shows what the hub has, and says when a change did not happen
After every answer of the hub the section SHALL show the limits of the hub. When two screens change the same limit at
the same moment, both SHALL end with the value of the hub. When a change was refused, failed or got no answer, both
rows SHALL show the values of the hub, and the section SHALL say in a sentence what happened.

#### Scenario: Two screens at the same moment
- **WHEN** one screen sets the alert limit to 15 and another one sets it to 20 at the same moment
- **THEN** both show the same value in the end, which is the one that the hub got last

#### Scenario: The limits would cross
- **WHEN** this screen shows 10 and 30, another screen has just set the takeover limit to 15, and the user here taps
  "more" of the alert limit before the page has heard of it
- **THEN** the row shows 10 min, and the section says that the limit was not changed and why

#### Scenario: A fault of the hub
- **WHEN** the hub answers a change with a fault
- **THEN** the row shows the value of the hub, and the section says that it could not be saved

### Requirement: The page asks for one change of the settings at a time
The page SHALL have one request for a change of the settings on its way at most, for both limits together, and SHALL
send what was chosen meanwhile after the answer. After a refusal, a fault or no answer it SHALL drop what was chosen
meanwhile. It SHALL NOT send a change again by itself.

#### Scenario: Both limits before the hub answers
- **WHEN** the hub says 10 and 30, and the user sets the alert limit to 25 and right after that taps "more" of the
  takeover limit twice, before the hub has answered
- **THEN** the hub ends with 25 and 40, and the page says nothing about another screen

#### Scenario: No answer
- **WHEN** the hub does not answer a change within two seconds, and the user has tapped once more meanwhile
- **THEN** the row shows the value of the hub, the section says that the hub did not answer, and nothing is sent any more

### Requirement: The limits cannot be changed while the hub does not answer
While the hub does not answer, both rows of the section Alerts SHALL look unavailable, SHALL do nothing and SHALL say
so, with the limits that were known last. They SHALL work again when the hub answers.

#### Scenario: The hub is stopped
- **WHEN** the section is open and the hub stops
- **THEN** both rows look unavailable and say that the hub does not answer, and a press sends nothing

#### Scenario: The hub is back
- **WHEN** the hub is started again
- **THEN** the rows work, and show what the hub has

### Requirement: The wait bars follow the limits of the hub
The wait bar of a tile SHALL be full when the wait is as long as the takeover limit of the hub, and SHALL have its mark
where the alert limit is. After a change of a limit every wait bar SHALL follow, on every screen, without a reload.

#### Scenario: The takeover limit is doubled
- **WHEN** a session has waited for 15 minutes, the limits are 10 and 30, and the takeover limit is set to 60
- **THEN** its bar goes from half to a quarter, and its mark from a third to a sixth

#### Scenario: On the other screen
- **WHEN** the alert limit is changed on one screen while another screen shows the board
- **THEN** the mark of every wait bar on the other screen moves within a second

### Requirement: The section promises no alert before one comes
As long as nothing raises an alert or takes over the screen, the section Alerts SHALL name its two rows by what the
limits do to the wait bars, and SHALL say in a sentence that no alert comes yet.

#### Scenario: Before the alerts
- **WHEN** the user opens the section Alerts
- **THEN** no text of it says that an alert will come or that the strip will be taken over, and one sentence says that
  no alert comes yet

### Requirement: Nothing of the section Alerts is cut in any font
In every window of at least 640 × 240 pixels and in every font, every text and every button of the section Alerts
SHALL be shown in full or be reached by scrolling the page of the section, with the longest value that can be chosen.
A button SHALL NOT move when its value gets longer, or when the section says what happened to a change. Where a row has
no room for its name and its buttons side by side, the buttons SHALL go below the name, and the name MAY break into
lines.

#### Scenario: The longest value
- **WHEN** the takeover limit is 120 minutes, in the widest font, in a window of 640 × 240
- **THEN** "120 min" and both buttons of its row are shown in full, and the buttons are where they were at 30 min

#### Scenario: On the strip
- **WHEN** the section is shown in a window of 2560 × 720
- **THEN** every button is at least as large as a finger needs, and nothing scrolls

### Requirement: The settings have a section for each thing that does something
The settings SHALL show their sections on the left and the page of one section on the right, with the lane beside
them in every layout. They SHALL have the sections Alerts, Appearance, Keyboard and About, each with an address of its
own, and SHALL show no section whose settings do nothing yet. Opening the settings SHALL show the first section. Every
section SHALL be reached and used by touch, by mouse and by the keyboard alone. A change SHALL apply at once, without a
button that saves it.

#### Scenario: The four sections
- **WHEN** the user opens the settings
- **THEN** the page lists Alerts, Appearance, Keyboard and About, marks the one that is open, and does not list Agents

#### Scenario: Alerts comes first
- **WHEN** the user opens the settings
- **THEN** Alerts is the first section of the list, and it is the one that is shown and marked

#### Scenario: A section by its address
- **WHEN** the user opens the address of the page with `#/settings/keyboard` at its end
- **THEN** the page shows the section Keyboard

#### Scenario: By the keyboard alone
- **WHEN** the user moves to "About" with the arrow keys and presses Enter
- **THEN** the page shows the section About

#### Scenario: A section that is scrolled away
- **WHEN** the window is 640 × 240, and the user presses the down arrow from the first section of the list on
- **THEN** the focus goes through all sections and then to "Close", and each one comes into view

#### Scenario: The lane stays
- **WHEN** a section is open on the strip, on the desktop or on the ultrawide
- **THEN** the lane is where it was and can be read

### Requirement: A tile says the profile of its session
A tile, large or compact, SHALL show the label of the profile of its session at the start of the line of the title. A
session without a label SHALL have that line as before. Where the line has no room for all of it, the title SHALL lose
its end first, and the line SHALL be readable in full as every name that is cut. While the hub does not answer, a
compact tile SHALL say in that line what the session was, as before. What a screen reader is told of a tile SHALL have
the label.

#### Scenario: Two profiles
- **WHEN** the board has a session of the profile `work` and one of a profile without a label, and neither has a title
- **THEN** the line of the title says `work` on the one tile, and is empty on the other

#### Scenario: A session with a title
- **WHEN** a session of the profile `work` has the title `Fix the sync`
- **THEN** its tile says `work · Fix the sync`

#### Scenario: Nine sessions
- **WHEN** the board shows compact tiles
- **THEN** each tile of a profile with a label shows it

#### Scenario: A device that may not see content
- **WHEN** the hub gives a session without its label
- **THEN** the tile is as the one of a session without a label

### Requirement: The page says that the config was not used
For the notice that the hub could not use its config, the page SHALL say that only one folder of each agent is read,
and which command says what is wrong. It SHALL show that notice as every other one.

#### Scenario: A broken config
- **WHEN** the hub was started with a config that it could not use, and a signed-in page is open
- **THEN** the page says so without being asked, and names `mctl doctor`

### Requirement: The lane lists who waits
The lane SHALL have one row for each session whose status needs the user, with its time, its project, and its status
with the place where it runs, the oldest wait first. A project with more than one session SHALL be named with the
title too. A row SHALL open its session with a tap, a click and Enter. The list SHALL have no wait bar, and SHALL be
there while a session is open beside the lane.

#### Scenario: A second wait
- **WHEN** one session waits, another one begins to wait, and a third session is open
- **THEN** within two seconds the lane has a row for each of the two, with the new one below the old one

#### Scenario: Nothing waits
- **WHEN** no session waits
- **THEN** the lane has no row, and says what it said before this change

### Requirement: The newest wait always has a row
When more sessions wait than the lane has room for, the list SHALL have the oldest waits, then one line that says how
many more wait, and the newest wait as its last row. No row SHALL be cut or covered, and the list SHALL NOT scroll. In
a window that is too low for two rows, the lane SHALL have only the newest and the oldest wait, each with its time, and
SHALL say of how many they are.

#### Scenario: Eight wait on the strip
- **WHEN** eight sessions wait in a window of 2560 × 720, and a ninth begins to wait
- **THEN** the last row is the ninth, and the line above it counts the ones that have no row

### Requirement: An open session shows what it is doing
The view of an open session SHALL show, without another tap, the steps of the last turn from the last prompt of the
user, each as one short sentence, and after them the last answer in full: every text of the agent since its last call
that has a result. A question SHALL be shown with its heading and with the description of each choice, and a plan that
waits in full.

#### Scenario: One tap
- **WHEN** the user taps the tile of a session that has asked a question after two paragraphs of reasons
- **THEN** the view shows the prompt, the steps, both paragraphs, and the question with its choices and their
  descriptions

#### Scenario: A long turn
- **WHEN** the last prompt is not in the first four answers of the hub
- **THEN** the steps begin with a line that earlier steps are not shown, and a button that asks for them

### Requirement: What waits is told by the status, and the place where it runs says for what
The view SHALL light what waits only while the status of the session says that it waits, and in the colour of "needs
you". For a permission it SHALL say that the place where the session runs shows for what, and below that, as open
right now, every call of the turn without a result, in full. For a question that the conversation does not have, it
SHALL say that this place shows it. It SHALL never say or hint that an open call is the one that waits.

#### Scenario: A permission, and the log has nothing
- **WHEN** a session in a terminal waits for a permission, and every call of its turn has a result
- **THEN** the view says that it needs permission and that the terminal shows for what, lit, and names no call

#### Scenario: One open call
- **WHEN** a session in a terminal waits for a permission, and one call has no result: a command of three lines
- **THEN** the view says the same, and below it "Open right now:" with all three lines

#### Scenario: Three open calls
- **WHEN** a session waits for a permission, and three calls of one answer have no result
- **THEN** the view shows all three below "Open right now:", and sets none of them apart

#### Scenario: A question that is not in the log
- **WHEN** a session in a terminal needs an answer, and its conversation ends with a result
- **THEN** the view says that it needs an answer and that the terminal shows the question, lit

#### Scenario: A call without a result in a session that works
- **WHEN** a session works, and its last call has no result
- **THEN** nothing in the view is lit

### Requirement: What waits is in sight when the view opens
When a view opens for a session that waits, the part that is lit SHALL be on the screen, also when a long text stands
before it.

#### Scenario: A question below a long text
- **WHEN** the user opens a session whose question follows 30 kB of text, in a window of 2560 × 720
- **THEN** the question is on the screen without a scroll

### Requirement: Calls become short steps
Calls of one kind that follow each other and went well SHALL be one step that names the first and counts the rest,
commands too. A call that failed, was refused or has no result SHALL be a step of its own that says so. A call that
m-control has no word for SHALL be a step with the name of its tool. What the agent said between two calls SHALL be no
step. No step SHALL say how long something took.

#### Scenario: Twelve files
- **WHEN** the agent read twelve files in a row
- **THEN** one step names the first file and says "and 11 more files"

#### Scenario: Sixty commands, one of which failed
- **WHEN** the agent ran sixty commands in a row, and the tenth failed
- **THEN** the steps are: nine commands, the one that failed, fifty commands

#### Scenario: A tool without a word
- **WHEN** the agent called a tool of a server that the user added, four times in a row
- **THEN** one step says that it used that tool 4 times

### Requirement: A command is named by what it does
A step SHALL name a command by its first line that is no comment, and SHALL say when more lines follow. A command of
comments alone SHALL be named by the first one.

#### Scenario: A command of several lines
- **WHEN** the agent ran a command of three lines: a comment, one that removes a folder, and a build
- **THEN** its step names the line that removes the folder, and says that more lines follow

### Requirement: The view shows the names of a session in full
The view of an open session SHALL show the project, the title and the branch of the session in full, on as many lines
as they need, in every font and in every window of at least 640 × 240 pixels. It SHALL also say the agent, the profile,
where the session runs, and the status with its time, as the tile does.

#### Scenario: A branch of 90 characters
- **WHEN** a session with a branch of 90 characters is open on the strip
- **THEN** every character of the branch can be read, and nothing of the head is cut or covered

### Requirement: No conversation is asked for before a tap
The page SHALL ask the hub for a conversation only while the view of that session is open, and SHALL drop every text of
it when the view closes. The open session SHALL be no part of the address of the page. While a view is open, the page
SHALL ask for what is new every two seconds, and at once when the stream says that the session changed; but not while
the tab is hidden, while the hub does not answer, or after an ended session was read once more.

#### Scenario: A page that only shows the board
- **WHEN** a page shows twenty sessions for an hour and nobody opens one
- **THEN** it has asked for no conversation

#### Scenario: A reload
- **WHEN** the page is loaded again while a session is open
- **THEN** it shows the board, and has asked for no conversation

#### Scenario: A new step
- **WHEN** the log of an open session gets the line of a call
- **THEN** the step is in the view within three seconds

#### Scenario: More than one answer holds
- **WHEN** the hub says that there is more behind its answer
- **THEN** the page asks again at once, until there is no more

### Requirement: The page asks less when there is nothing to read
While the hub says that a session has no conversation yet, the page SHALL ask every ten seconds, and at once when the
session changes. After an answer that it could not be read this time, it SHALL wait 2, 4 and 8 seconds and then 30
each time. For a session whose conversation m-control cannot read it SHALL NOT ask again. The page SHALL keep at most
2,000 entries of one conversation: above that, and while the reader is at the end, it SHALL begin anew from the end.

#### Scenario: A log that cannot be opened for an hour
- **WHEN** a view is open for an hour on a conversation that cannot be read
- **THEN** the page has asked about 120 times, and not 1,800 times

#### Scenario: A view that is open all day
- **WHEN** a view has 2,000 entries, the reader is at the end, and more arrive
- **THEN** the page drops what it has and shows the end, with the button for earlier ones

### Requirement: A switch shows the whole conversation
The view SHALL have a switch between the steps and the whole conversation: every message of the user and of the agent
that the hub gave, in order, with the steps between them. One line SHALL say what is left out: the thinking of the
agent, what the tools gave, and the work of helpers. A button SHALL ask for older entries until the beginning, and the
text on the screen SHALL stay where it is when they arrive.

#### Scenario: Older ones
- **WHEN** the user asks for older entries while he reads in the middle
- **THEN** the line under his finger is at the same height after they have arrived

#### Scenario: The beginning
- **WHEN** the hub says that there is nothing older
- **THEN** the button is gone, and a line says that the conversation begins here

#### Scenario: A part that is too large
- **WHEN** the conversation has a note that a part is too large to show
- **THEN** a line in that place says so

### Requirement: The view follows the end only for a reader who is there
When new entries arrive while the end of the text is on the screen, the view SHALL show them. When the reader has
scrolled away from the end, nothing SHALL move, and a line SHALL say that there is something new below, with a button
that leads to the end.

#### Scenario: Reading while the agent works
- **WHEN** the user reads the middle of a long answer and the agent says something new
- **THEN** the text does not move, a line says that there is more below, and its button shows the end

### Requirement: A long text can be read by touch, by mouse and with the keys
The text of an open session SHALL scroll with a finger, with the wheel and with the arrow keys, Page Up, Page Down,
Home and End. Only the text SHALL scroll, and never the page. A line of running text SHALL have at most 100 characters
beside the lane, and at most 140 in the whole window. A code block and a table SHALL scroll sideways in themselves, and SHALL NOT make the view wider.

#### Scenario: A strip of 720 pixels
- **WHEN** an answer of 40 kB is open in a window of 2560 × 720
- **THEN** its last line can be reached with a finger alone, and with the keys alone

#### Scenario: A line of code of 400 characters
- **WHEN** an answer has a code block with such a line
- **THEN** the block scrolls sideways, and the text around it is as wide as before

### Requirement: The text of a message is shown as text, with a small set of forms
The page SHALL show the text of a message as paragraphs with their line breaks, and SHALL give a form to headings,
lists, fenced code, quotes, tables, a line of dashes, and in a line to code, bold and italic. It SHALL make every
element itself and SHALL never give a text to the browser as markup. Whatever has none of these forms SHALL be shown
as it was written.

#### Scenario: Markup in an answer
- **WHEN** a message has the text of a script element
- **THEN** it is shown as characters, and the page has no such element

#### Scenario: A list item in two lines, with code
- **WHEN** a list item goes on in the next line and has a fenced code block below it
- **THEN** the item is one paragraph, and the code block is inside of it

#### Scenario: A text that looks like the page
- **WHEN** a message has a line that reads like a button of m-control
- **THEN** it is inside of the text of that message, with its font and its ground, and is no control

### Requirement: No text can keep the page from showing a wait
The work to give a text its form SHALL grow with its length and not faster. One message SHALL make at most 2,000
elements with a form; the rest of it SHALL be plain text with its line breaks.

#### Scenario: A text made to be slow
- **WHEN** a message has 100,000 characters without a space, a list 50 levels deep and 10,000 marks for bold that are
  never closed
- **THEN** the number of steps of the parser is at most a fixed multiple of the length

#### Scenario: Twenty thousand small code pieces
- **WHEN** a message of 512 kB is nothing but small pieces of code in a line
- **THEN** the page makes 2,000 elements for it, shows the rest as plain text, and the lane shows a wait that arrives
  meanwhile

### Requirement: A message has no link and loads no picture
A link in a message SHALL be shown as its label and its address, both as text, and SHALL NOT be a control. A picture
SHALL be shown as text, and nothing SHALL be loaded for it. No text of a message SHALL make the browser ask any host
for anything.

#### Scenario: A link
- **WHEN** a message has a link whose label is "the docs"
- **THEN** the view shows the label and the address as text, and a tap on either does nothing

#### Scenario: A picture from another host
- **WHEN** a message has a picture from another host
- **THEN** it is shown as characters, and the browser asks no other host for anything

### Requirement: The view can fill the window, and a wait is still seen
A button SHALL let the view of a session cover the lane too. Then one line at the top SHALL say how many sessions
need the user, in the colour of the lane, and name the newest wait and the oldest one, each with its project, its
status and its time. That line SHALL change in the same moment as the lane would, SHALL never be covered or scrolled
away, and a tap on a wait SHALL open that session. What marks a demo SHALL stay.

#### Scenario: A second wait arrives
- **WHEN** one session has waited for an hour, and another one begins to wait while a third fills the window
- **THEN** within two seconds the line names the new wait as well as the old one, and says that two need the user

#### Scenario: Nothing waits
- **WHEN** a view fills the window and no session waits
- **THEN** the line says so in the words of the calm lane, and is not lit

#### Scenario: A demo
- **WHEN** a view fills the window of the page of a demo hub
- **THEN** the label and the frame of the demo are there

### Requirement: The whole window is for reading
A view that fills the window SHALL have no column beside the text. Who waits, the names of the session and its controls
SHALL be in one row at the top where they have room. A screen of it SHALL have at least half as much running text again
as a screen of the view beside the lane, in a window of 2560 × 720 and in one of 1920 × 1080.

#### Scenario: A long answer on the strip
- **WHEN** an answer of long paragraphs is open beside the lane in a window of 2560 × 720, and the user lets it fill the
  window
- **THEN** a screen has at least 1.5 times as many characters of it as before, and the newest and the oldest wait are
  still named above it

### Requirement: An open session is closed with a button and with Esc
The view SHALL have a button that closes it. Esc SHALL take a view that fills the window back to the view beside the
lane, and SHALL close that one. After closing, the keyboard focus SHALL be on the tile of the session, or where the
focus of a tile that is gone would be. What is below the view SHALL be reached by no key and no pointer while it is
open.

#### Scenario: Esc twice
- **WHEN** the user presses Esc twice in a view that fills the window
- **THEN** after the first the lane is back beside the view, and after the second the board is back with the focus on
  the tile of that session

### Requirement: The view says when it cannot show a conversation
The view SHALL say in one sentence each, below the head: that it reads the conversation, until the first answer; that
m-control cannot read the conversation of this session; that it has none yet; that it could not be read and is tried
again; that the hub had a fault; and that this screen may not show conversations. It SHALL NOT show an empty
conversation as if nothing had been said.

#### Scenario: Nothing in the newest part
- **WHEN** the newest part of a conversation has no entry, and there are older ones
- **THEN** the view says that the newest part has nothing to show, has a button that asks for what is older, and does
  not say that the session has no conversation

#### Scenario: A session before its first prompt
- **WHEN** the user opens a session that has no log yet
- **THEN** the view has the head and says that the session has no conversation yet, and shows the first prompt within
  twelve seconds of its line in the log

#### Scenario: A fault of the hub
- **WHEN** the hub answers `INTERNAL`
- **THEN** the view says that the hub had a fault and that its log says where, and keeps the text that it has

### Requirement: The text goes when the session goes, and stays while the hub is away
When the hub says that a session is gone, or that this device may not see it any more, the page SHALL drop the text of
its open view at once and say that the session is gone. When a session ends, its view SHALL stay and say so. While the
hub does not answer, the view SHALL keep its text, SHALL say since when, and SHALL NOT show the status as current. When
the hub answers again, the view SHALL go on from where it was.

#### Scenario: Five minutes after the end
- **WHEN** the hub takes an ended session off the board while its view is open
- **THEN** the view has no text of the conversation any more, and says that the session is gone

#### Scenario: The hub stops
- **WHEN** the hub stops while a view is open
- **THEN** within two seconds the view says that the hub does not answer, and the answer that was read is still there

### Requirement: The view shows where to answer, and the files of the turn
The view SHALL say where the session runs and that m-control only watches it, in the words of the design. It SHALL list
the names of the files that the agent has edited in the turn that is shown, each once, without counts of lines, and
"and n more" after the first six. It SHALL show no button for something that the page cannot do. Without the right
column, what waits SHALL say where to answer, and the files SHALL end the steps.

#### Scenario: A session in a terminal
- **WHEN** a session of a terminal that needs an answer is open
- **THEN** the view says to answer in the terminal, and has a button that shows the terminal below it

### Requirement: The made-up place shows the view of a session
The made-up place SHALL show the list of the waits, with more waits than fit, and the view of a session in every state
that it has: each kind of step, a question, each row of what waits, each sentence for a conversation that cannot be
shown, a session that is gone, the hub that does not answer, and the line at the top of a view that fills the window;
and a message with every form of text next to the longest of each. Nothing of them SHALL be cut in any font.

#### Scenario: Every font
- **WHEN** the made-up place is checked in every font
- **THEN** no text that m-control says in the view of a session or in the list of the waits is cut or covered

### Requirement: An open session has a button for its window and one for its folder
The view of a session SHALL have two buttons: one that asks the hub to bring the program of the session to the front,
named after where the session runs, and one that asks it to open the folder of the session. They SHALL be in the right
column, and in the head of a view that fills the window. Each SHALL work with a tap, a click and the keyboard. The
page SHALL send the id of the session and a new key for each tap, and nothing else.

#### Scenario: A session in VS Code
- **WHEN** a session that runs in VS Code is open
- **THEN** the first button names VS Code

#### Scenario: The whole window
- **WHEN** the view fills the window
- **THEN** both buttons are in its head, and nothing of the head is cut in a window of 2560 × 720

### Requirement: The page says what came of a tap
After each tap the view SHALL say in one sentence what the hub answered, in the words of the design, and SHALL tell a
screen reader. It SHALL say that the program is in front only for the outcome `shown`. For `behind` it SHALL say that
the system kept the window behind, and where to look. When no window was found, it SHALL say what the user can do so
that one is found.

#### Scenario: The system kept the window behind
- **WHEN** the hub answers `behind`
- **THEN** the view says so, names the program, and does not say that it is in front

#### Scenario: No window was found
- **WHEN** the hub answers `not-found`
- **THEN** the view says so, and how to start a session so that its window is found

#### Scenario: No answer in time
- **WHEN** the hub answers `late`
- **THEN** the view says that no answer came in time and that the window may have come all the same, and does not say
  that it did not work

#### Scenario: Nobody knows
- **WHEN** the hub answers that the outcome is unknown, because it stopped in the middle
- **THEN** the view says that nobody knows whether it was done, and the next tap is a new request

### Requirement: The page says what it could not choose
For a program with tabs or several windows, the view SHALL say which window came and that m-control cannot choose the
tab, and SHALL name the project to look for.

#### Scenario: Windows Terminal comes
- **WHEN** the hub answers `shown` for Windows Terminal
- **THEN** the view says that the window that was used last is in front, and that m-control cannot choose the tab

### Requirement: A button cannot be tapped twice for one answer
While a request of one of the two buttons has no answer, both SHALL be disabled, and the view SHALL say what it waits
for. They SHALL be disabled too for a session that has ended and while the hub does not answer.

#### Scenario: Two taps
- **WHEN** the user taps a button twice within a moment
- **THEN** one request is sent

### Requirement: The made-up place shows the buttons in every state
The made-up place of the page SHALL show the buttons with each sentence that a tap can end in, and while one waits.

#### Scenario: Every sentence
- **WHEN** the made-up place is open
- **THEN** each outcome of the contract has its sentence there
