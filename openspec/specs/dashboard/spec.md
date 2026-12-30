# dashboard Specification

## Purpose

What the page of the dashboard does that its user can see: how a browser becomes a device of the hub, what the page
keeps, what it says, how it follows its hub, and how it fits its window and the brightness of its screen. The page is served by the hub (`hub-api`) and opened by `mctl hub open` (`cli`). The tiles
come with B-125.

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
Opening that address SHALL lead to the place, and the back button of the browser SHALL lead to the place before. An
address that names no place SHALL lead to a statement that says so and offers the board.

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
own, and the colour that the page names for that window SHALL follow the brightness.

#### Scenario: Chrome is asked
- **WHEN** Chrome has loaded the page of a hub and is asked whether it can be installed
- **THEN** it names nothing that is in the way

#### Scenario: The window of the app
- **WHEN** the installed app runs and the user changes the brightness
- **THEN** the bar of its window changes with the page

#### Scenario: The app of a demo
- **WHEN** Chrome has loaded the page of a demo hub
- **THEN** it offers to install an app with the name "m-control demo"

### Requirement: The page claims nothing about agents that it cannot read
To a browser that is signed in, while the hub has no session, the lane and the place of the board SHALL say that no agent
can be read yet. They SHALL NOT say so about a hub that has a session, and SHALL NOT say anything about agents to a
browser that is not signed in. The page SHALL NOT say that nothing needs the user, and SHALL NOT offer a
setting that does not exist.

#### Scenario: The first day
- **WHEN** a browser that is signed in opens the page
- **THEN** the board says that no agent can be read yet, and that this browser is signed in

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in opens the page
- **THEN** neither the lane nor the board says anything about agents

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

### Requirement: The page follows the hub without a reload
A page that is signed in SHALL show what the hub knows as the hub changes it, without being loaded again. Until the
page has tiles, it SHALL say how many sessions and devices the hub knows, and SHALL NOT say that there are no agents
while the hub has a session.

#### Scenario: Another browser signs in
- **WHEN** a page is signed in, and a second browser signs in at the same hub
- **THEN** the first page counts one device more within two seconds

#### Scenario: A hub with sessions, before there are tiles
- **WHEN** a signed-in page is open at a hub that has three sessions
- **THEN** the page says that the hub knows three sessions which it cannot show yet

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
When the hub does not answer, the page SHALL say so within one second, with the time of the last answer.

#### Scenario: Back to the tab
- **WHEN** a tab with a signed-in page is hidden, the hub is stopped, and ten minutes later the tab is shown
- **THEN** the page says that the hub does not answer, and since when, as soon as it is shown

#### Scenario: A tab that the browser froze
- **WHEN** the browser freezes the tab of a signed-in page, a second browser signs in meanwhile, and the tab runs again
- **THEN** the page counts that device within ten seconds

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

### Requirement: The page says which device it is
A page that is signed in SHALL show the first eight characters of the id of its device, as `mctl hub devices` lists
it, where it says since when it is signed in.

#### Scenario: Finding the line
- **WHEN** two browsers are signed in and the user looks at the page of one
- **THEN** the id on the page is the beginning of exactly one line of `mctl hub devices`

### Requirement: The page of a demo calls its sessions made up
Where the page of a demo hub says how many sessions there are, it SHALL call them made up. The page of another hub SHALL
NOT.

#### Scenario: How many sessions
- **WHEN** a signed-in page of a demo hub has eight sessions, or one
- **THEN** it says "8 made-up sessions", or "1 made-up session"
