# Spec Delta

## MODIFIED Requirements

### Requirement: The page says what is true
The page SHALL say exactly one state at a time: signed in; not signed in, and how to sign in; code refused; sign-in
failed; the hub does not answer; the hub lets this browser see nothing; too many pages are open; or page and hub do
not fit. It SHALL say that the hub does not answer at the latest five seconds after it was loaded, SHALL say that it is
signed in only when the hub has confirmed the credential in this visit, and SHALL claim nothing before it knows.

#### Scenario: The hub stops while the page loads
- **WHEN** the hub has served the page and stops answering before the page has asked who it is
- **THEN** within five seconds the page says that the hub does not answer, and names a command that says more

## ADDED Requirements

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
A hub that could not open its list of devices knows no browser, so no page gets that notice. A page with a credential
from before SHALL then say that this browser was signed in before, and name the command that says why.

#### Scenario: The list could not be opened
- **WHEN** the hub was started while its list of devices could not be opened, and a browser that was signed in loads
  the page
- **THEN** the page says that it is not signed in, that it was before, and which command says why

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
