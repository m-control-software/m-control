# dashboard Specification

## Purpose

What the page of the dashboard does that its user can see: how a browser becomes a device of the hub, what the page
keeps, and what it says. The page is served by the hub (`hub-api`) and opened by `mctl hub open` (`cli`). It has one
screen so far; the layouts, the stream and the tiles come with B-123 to B-125.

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
- **THEN** the address bar shows the address without it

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
The page SHALL say exactly one of these: that it is signed in; that it is not, and how to sign in; that the code was
refused; that the hub could not sign it in; or that the hub does not answer. It SHALL say that the hub does not answer
at the latest five seconds after it was loaded, and SHALL NOT say that it is signed in unless the hub has confirmed the
credential in this visit. Until it knows, it SHALL show the logo and the version, and claim nothing.

#### Scenario: The hub stops while the page loads
- **WHEN** the hub has served the page and stops answering before the page has asked who it is
- **THEN** within five seconds the page says that the hub does not answer, and how to start one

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
