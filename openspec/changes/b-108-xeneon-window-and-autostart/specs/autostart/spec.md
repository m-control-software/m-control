# Spec Delta

## Purpose

What m-control runs after the user has logged on, without a step of the user: how that is turned on and off, what it needs, and
what it never starts. Windows only for now.

## ADDED Requirements

### Requirement: The hub runs after logon
Once the autostart is on, the installed hub of this user SHALL run after each logon without a step of the user. The kiosk
window SHALL follow it where the user wants one and its screen is attached. When the hub runs already, no second one SHALL be started and the one that
runs SHALL go on.

#### Scenario: After a restart of the computer
- **WHEN** the autostart is on, the computer is restarted, and the user logs on
- **THEN** within a minute the hub answers, and the dashboard is on the screen that was chosen, without a step of the user

#### Scenario: The hub runs already
- **WHEN** what the autostart runs is run while the hub runs
- **THEN** the same hub goes on, and nothing is said on the screen

### Requirement: The hub at logon does not depend on the window
The hub SHALL run after logon also when there is no window: because no screen was chosen, because the chosen one is not attached, or because
the window cannot be shown on this computer. The end of the window SHALL NOT end the hub.

#### Scenario: No second screen
- **WHEN** the autostart is on, the computer has only its own screen, and the user logs on
- **THEN** the hub runs, no window is shown, and the dashboard can be opened in a browser or as an app

#### Scenario: The window cannot be shown
- **WHEN** the browser engine that the window needs is missing, and the user logs on with the autostart on
- **THEN** the hub runs all the same

### Requirement: The autostart shows no console window
Nothing that the autostart runs SHALL show a console window, not for a moment at logon and not later.

#### Scenario: At logon
- **WHEN** the autostart is on and the user logs on
- **THEN** no console window appears on any screen

### Requirement: The autostart needs no administrator rights
Turning the autostart on, turning it off, and everything that it runs SHALL work for a user without administrator rights, and
SHALL NOT ask for them.

#### Scenario: A user without the rights
- **WHEN** a user without administrator rights turns the autostart on
- **THEN** it is on, and Windows has asked for no other account

### Requirement: The autostart never starts a demo
What the autostart runs SHALL start the real hub only. It SHALL NOT start a demo hub and SHALL NOT show the page of one, and
there SHALL be no way to turn the autostart on for a demo.

#### Scenario: A demo ran before the restart
- **WHEN** a demo hub ran when the computer was restarted, and the user logs on with the autostart on
- **THEN** the real hub runs and no demo hub does

#### Scenario: Asked for a demo
- **WHEN** the user tries to turn the autostart on for a demo hub
- **THEN** nothing is changed, the reason is said, and the exit code is 1

### Requirement: The autostart follows the installed version
What the autostart runs SHALL be the version that is current at that logon, after an update and after a rollback, without
turning it on again. It SHALL never run a hub of a checkout.

#### Scenario: After an update
- **WHEN** the autostart is on, another version is installed, and the user logs on again
- **THEN** the hub of the new version runs

#### Scenario: Turned on from a checkout
- **WHEN** the user turns the autostart on with the `mctl` of a checkout
- **THEN** nothing is changed, the message says to use the installed `mctl`, and the exit code is 1

### Requirement: Turning the autostart off leaves nothing
Turning the autostart off SHALL remove everything that turning it on has added to the system, and SHALL leave a hub that runs
as it is. Turning it off twice, or turning it on twice, SHALL end as once.

#### Scenario: Off
- **WHEN** the user turns the autostart off and logs on again
- **THEN** nothing of m-control starts by itself, and the system lists nothing of it among what starts at logon

#### Scenario: Off while the hub runs
- **WHEN** the user turns the autostart off while the hub runs
- **THEN** the hub goes on

### Requirement: The state of the autostart can be asked
The user SHALL be able to ask whether the autostart is on, and the answer SHALL say when what is registered in the system is not
what m-control would register now.

#### Scenario: On
- **WHEN** the autostart is on and the user asks
- **THEN** the answer says that it is on, and the exit code is 0

#### Scenario: Changed by hand
- **WHEN** somebody has changed or switched off the entry in the system, and the user asks
- **THEN** the answer says what is there instead, and how to put it right

### Requirement: A system without an autostart says so
On a system for which m-control has no autostart yet, turning it on SHALL change nothing, SHALL say so, and SHALL exit with 1.

#### Scenario: Linux
- **WHEN** the user turns the autostart on on Linux
- **THEN** nothing is changed, the message says that there is none for this system yet, and the exit code is 1
