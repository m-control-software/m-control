# kiosk-window Specification

## Purpose

The dashboard in a window of its own that covers one screen of any size, which the user names, so that the screen can be touched
while the user types somewhere else. Windows only.

## Requirements

### Requirement: A tap does not interrupt typing
A tap or a click on the window SHALL reach the page, and SHALL NOT take the keyboard from the window that had it. The window
SHALL NOT take the keyboard when it appears, when its page loads or changes, or when it is placed again. If the system gives it the keyboard
all the same, it SHALL give it back to the window that had it.

#### Scenario: A tap while typing
- **WHEN** the user types in a window on another screen, taps a tile in the window, and types on
- **THEN** the tile reacts to the tap, and every letter arrives in the window that the user typed in

#### Scenario: The window appears
- **WHEN** the window appears while the user types in another window
- **THEN** every letter arrives in the window that the user typed in

#### Scenario: Given the keyboard by another program
- **WHEN** another program makes the window the active one while the user types
- **THEN** the window that the user typed in is the active one again within a second, without a step of the user

#### Scenario: A finger scrolls
- **WHEN** the board has more sessions than fit, and the user drags it with a finger while another window has the keyboard
- **THEN** the board scrolls, and the other window keeps the keyboard

### Requirement: The user names the screen
The user SHALL be able to name the screen for the window in the config, by the id of its model, or to say there that he wants no window (see
`config`). When he names none, the window SHALL take a Xeneon Edge. A screen of the config SHALL NOT be covered while it is the primary one,
because the window would lie over everything there. Whoever starts the program by hand SHALL be able to name a screen for that time, also by
the name that the system gives it, and also the primary one.

#### Scenario: Any screen
- **WHEN** the user names a screen that is no Xeneon Edge, has another size and cannot be touched
- **THEN** the window covers it and shows the dashboard in the layout for that size

#### Scenario: It becomes the primary screen
- **WHEN** the config names a screen, and the others are unplugged so that it is the primary one
- **THEN** the window is gone from it within 10 seconds, the hub goes on, and the window is back when the screen is not the primary one any more

#### Scenario: No window
- **WHEN** the config says that there is no window
- **THEN** none is shown on any screen, and the hub is looked after

#### Scenario: A config that cannot be used
- **WHEN** the config is no valid JSON, or its screen is no id of a model
- **THEN** no window is shown, the user can find out why, and no value of the config is in the message

#### Scenario: Only asked
- **WHEN** the user asks the program which screen it would take
- **THEN** it lists the attached screens and names the one, or says why there is none, and shows no window

### Requirement: The window is on its screen and on no other
The window SHALL cover the whole of its screen, and SHALL find it by what the user has named, not by its position. When that screen is not
attached, when more than one matches, or when another monitor shows the same picture, there SHALL be no window on any screen.

#### Scenario: The screen is there
- **WHEN** the screen is attached and the window starts
- **THEN** the window covers all of that screen, the taskbar there included, and no part of another screen

#### Scenario: The screen is not there
- **WHEN** the screen is not attached and the window starts
- **THEN** no window is shown on any screen, the hub runs as it would with the screen, and the user can find out how to name another one

#### Scenario: Another screen has its place
- **WHEN** the screens are attached in another order, or the user has moved them in the settings of the system
- **THEN** the window is on the same physical screen as before

#### Scenario: Two screens match
- **WHEN** two attached screens match what the window looks for
- **THEN** no window is shown, and the user can find out why

#### Scenario: The screen shows the picture of another one
- **WHEN** the system shows the same picture on the screen and on another one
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
The window SHALL show the dashboard of the hub of the m-control that it was started for, signed in, without a step of the user. It SHALL never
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

#### Scenario: A second window
- **WHEN** the window runs and is started once more
- **THEN** the first one goes on with the config of now, and there is no second one

### Requirement: The window can be closed on its screen
A finger or the mouse that stays for two seconds in the corner at the top on the right SHALL bring a question to the window, and the answer
SHALL close it or keep it. Without an answer it SHALL stay. Closing the window SHALL NOT end the hub, and the hub SHALL go on being looked
after. A start of the program by hand, and the next logon, SHALL bring the window back.

#### Scenario: Closed with a finger
- **WHEN** the user holds a finger in that corner, and taps "Close"
- **THEN** the window is gone, every letter of somebody who types meanwhile has arrived where he types, and the hub runs

#### Scenario: Kept
- **WHEN** the user holds a finger in that corner, and taps "Keep it"
- **THEN** the window shows the dashboard as before

### Requirement: The window says when it has no hub
While the hub does not answer, the window SHALL say so instead of an empty or a broken page, and SHALL show the dashboard again
by itself within 15 seconds once the hub answers. What it shows then SHALL be the page of the hub that runs now.

#### Scenario: No hub at the start
- **WHEN** the window starts and no hub runs
- **THEN** it says so and how to start one, and shows the dashboard once one runs

#### Scenario: The engine or the page ends while no hub runs
- **WHEN** the window says that no hub runs, and the browser engine or the page in it ends
- **THEN** the window says it again, without a step of the user

#### Scenario: Another version
- **WHEN** the hub is replaced by one of another version while the window is shown
- **THEN** the window shows the page of the new version, without a step of the user

#### Scenario: The browser engine ends
- **WHEN** the browser engine in the window ends or hangs
- **THEN** the window shows the dashboard again, without a step of the user

#### Scenario: The hub is stopped and started
- **WHEN** the user stops the hub while the window is shown, and starts it again a minute later
- **THEN** the window says meanwhile that the hub does not answer, and shows the dashboard again without a step of the user

### Requirement: The window leads nowhere else
The window SHALL show the page of the hub and nothing else. It SHALL NOT follow a link to another address, open another window,
or offer the menus and the keys of a browser.

#### Scenario: A link to elsewhere
- **WHEN** something in the page asks to open an address that is not the hub's
- **THEN** the window keeps showing the page of the hub

### Requirement: The window does nothing at rest
While nobody touches the window and nothing changes, the program SHALL NOT start another program, and SHALL ask the system for the name of a
program only when another window has come to the front.

#### Scenario: A quiet hour
- **WHEN** the dashboard is shown for an hour and nobody touches anything
- **THEN** the program has started no process in that hour

### Requirement: The log of the window can be shown to anybody
The window SHALL keep a log that says which screen it has taken or why none, whether the dashboard is shown, and each time that it had the
keyboard: which program had it before, and when it went. The log SHALL NOT have a path, the name of the user, the title of a window or of
a session, or anything that signs somebody in.

#### Scenario: Somebody asks what went wrong
- **WHEN** the user sends the log to somebody else
- **THEN** it says what the window did, and nothing of what the user works on

#### Scenario: The window never had the keyboard
- **WHEN** the window is closed after a day of taps
- **THEN** the log says that it had the keyboard 0 times
