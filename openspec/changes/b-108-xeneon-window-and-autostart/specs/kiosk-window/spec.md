# Spec Delta

## Purpose

The dashboard in a window of its own that covers one named screen, such as the Xeneon Edge, so that the screen can be touched
while the user types somewhere else. Windows only.

## ADDED Requirements

### Requirement: A tap does not interrupt typing
A tap or a click on the window SHALL reach the page, and SHALL NOT take the keyboard from the window that had it. The window
SHALL NOT take the keyboard when it appears, when its page loads or changes, or when it is placed again.

#### Scenario: A tap while typing
- **WHEN** the user types in a window on another screen, taps a tile in the window, and types on
- **THEN** the tile reacts to the tap, and every letter arrives in the window that the user typed in

#### Scenario: The window appears
- **WHEN** the window appears while the user types in another window
- **THEN** every letter arrives in the window that the user typed in

#### Scenario: A finger scrolls
- **WHEN** the board has more sessions than fit, and the user drags it with a finger while another window has the keyboard
- **THEN** the board scrolls, and the other window keeps the keyboard

### Requirement: The window is on its screen and on no other
The window SHALL cover the whole of the screen that it is for, and SHALL find that screen by what the screen is, not by its
number or its position. When that screen is not attached, or when more than one screen matches, there SHALL be no window on any
screen. It SHALL never cover the primary screen unless the user has named that screen.

#### Scenario: The screen is there
- **WHEN** the screen is attached and the window starts
- **THEN** the window covers all of that screen, the taskbar there included, and no part of another screen

#### Scenario: The screen is not there
- **WHEN** the screen is not attached and the window starts
- **THEN** no window is shown on any screen, and the hub runs as it would with the screen

#### Scenario: Another screen has its place
- **WHEN** the screens are attached in another order, or the user has moved them in the settings of the system
- **THEN** the window is on the same physical screen as before

#### Scenario: Two screens match
- **WHEN** two attached screens match what the window looks for
- **THEN** no window is shown, and the user can find out why

### Requirement: The window comes back by itself
After the computer wakes up, after the user unlocks it, after the screen was unplugged and plugged in again, and after its
resolution or its scaling has changed, the window SHALL cover its screen again within 10 seconds, without a step of the user.
While the screen is away, the window SHALL be on no other screen.

#### Scenario: Sleep
- **WHEN** the computer sleeps and wakes up with the screen attached
- **THEN** within 10 seconds the window covers its screen and shows the page

#### Scenario: Unplugged and back
- **WHEN** the screen is unplugged for a minute and plugged in again
- **THEN** the window is on no other screen meanwhile, and covers its screen within 10 seconds after it is back

#### Scenario: Another resolution
- **WHEN** the resolution or the scaling of the screen changes
- **THEN** the window covers all of the screen at its new size, and nothing of the page is cut

### Requirement: The window shows the real hub, signed in
The window SHALL show the dashboard of the installed hub of this user, signed in, without a step of the user. It SHALL never
show the page of a demo hub by itself, also when a demo hub runs and the real one does not.

#### Scenario: The hub runs
- **WHEN** the hub runs and the window starts
- **THEN** it shows the dashboard of that hub, signed in

#### Scenario: Only a demo hub runs
- **WHEN** a demo hub runs, the real hub does not, and the window starts by itself
- **THEN** it does not show the page of the demo

#### Scenario: Started a second time
- **WHEN** the window starts on a computer where it was signed in before
- **THEN** it is signed in, and the hub has no device more than before

### Requirement: The window says when it has no hub
While the hub does not answer, the window SHALL say so instead of an empty or a broken page, and SHALL show the dashboard again
by itself once the hub answers.

#### Scenario: The hub is stopped and started
- **WHEN** the user stops the hub while the window is shown, and starts it again a minute later
- **THEN** the window says meanwhile that the hub does not answer, and shows the dashboard again without a step of the user

### Requirement: The window leads nowhere else
The window SHALL show the page of the hub and nothing else. It SHALL NOT follow a link to another address, open another window,
or offer the menus and the keys of a browser.

#### Scenario: A link to elsewhere
- **WHEN** something in the page asks to open an address that is not the hub's
- **THEN** the window keeps showing the page of the hub
