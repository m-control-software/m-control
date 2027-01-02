# autostart Specification

## Purpose

What m-control runs after the user has logged on, without a step of the user: how that is turned on and off, what it needs, and
what it never starts. Windows only for now.

## Requirements

### Requirement: The autostart is off until the user turns it on
An install, an update and a rollback SHALL NOT turn the autostart on or off. The installer SHALL say with which command it is turned on.

#### Scenario: A first install
- **WHEN** the user installs m-control and logs on again
- **THEN** nothing of m-control has started by itself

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

### Requirement: A hub that crashed is started again
What the autostart runs SHALL start the hub again when it has ended without a stop, three times at most. After that it SHALL start none
until somebody else has started one, and its log SHALL say why. A hub that an install or a rollback replaces, and a user who logs off,
are no crash. It SHALL NOT end a hub, also not one that hangs. A first start after the logon that fails SHALL be tried again in the same way.

#### Scenario: A crash
- **WHEN** the hub is ended by force while the user is logged on with the autostart
- **THEN** the hub runs again within a minute, and the log says that it is the first time of three

#### Scenario: It goes on crashing
- **WHEN** the hub has crashed four times, and nobody has started one by hand
- **THEN** none is started any more, and the log says so

### Requirement: A stop by the user wins
After `mctl hub stop`, what the autostart runs SHALL start no hub until the next logon or until the user starts it once more, also when that hub
had to be ended by force and when it had crashed before.

#### Scenario: Stopped
- **WHEN** the user runs `mctl hub stop`
- **THEN** no hub runs a minute later

#### Scenario: Stopped by force
- **WHEN** the hub hangs, and `mctl hub stop` ends it by force
- **THEN** no hub runs a minute later

#### Scenario: Stopped while the next start is waiting
- **WHEN** the hub has crashed or its first start has failed, the next start is waiting, and the user runs `mctl hub stop`
- **THEN** that start does not happen, and no hub runs a minute later

### Requirement: The autostart outlives an update of Node
What the autostart runs SHALL take the Node that m-control was installed with or that turned it on. When that one is gone it SHALL take the one
of the PATH, and then the one in the folder that the installer of Node uses. Without any, its log SHALL say so.

#### Scenario: Node was moved
- **WHEN** the Node of the last install is deleted, another one is in the PATH, and the user logs on
- **THEN** the hub runs

#### Scenario: Said before it matters
- **WHEN** the Node that was written down is gone, and the user runs `mctl doctor` or `mctl autostart status`
- **THEN** the output says so, and with which command to put it right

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
- **WHEN** somebody has changed the entry in the system or switched it off there, and the user asks
- **THEN** the answer says what is there instead and how to put it right, and the exit code is 1

#### Scenario: Off
- **WHEN** the autostart is off and the user asks
- **THEN** the answer says so, and the exit code is 1

### Requirement: A policy is respected
When the system does not let m-control read or change what starts at logon, or does not let its program start, `mctl` SHALL change nothing,
SHALL say so with the reason that the system gives, and SHALL exit with 1. It SHALL NOT try another way.

#### Scenario: The registry is closed
- **WHEN** a policy forbids the tools for the registry, and the user turns the autostart on
- **THEN** it is not on, the message has the words of the system, and the exit code is 1

### Requirement: A system without an autostart says so
On a system for which m-control has no autostart yet, its commands SHALL change nothing, SHALL say so, and SHALL exit with 1.

#### Scenario: Linux
- **WHEN** the user turns the autostart on on Linux
- **THEN** nothing is changed, the message says that there is none for this system yet, and the exit code is 1
