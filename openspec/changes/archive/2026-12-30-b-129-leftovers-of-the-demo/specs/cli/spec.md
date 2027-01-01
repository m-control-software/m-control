# Spec Delta

## MODIFIED Requirements

### Requirement: hub start --demo starts the demo hub of this copy
`mctl hub start --demo` SHALL start a hub with made-up sessions in the place of the demo, wait for it as for any hub,
and say that its sessions are made up. `--demo=<scene>` SHALL show that scene, also when the demo hub runs already.
The usage text SHALL name the option. A scene on any other command SHALL be refused as a way to call it that does not
exist. When it does not start, the message SHALL say that it is the demo hub that did not.

#### Scenario: Started
- **WHEN** the user runs `mctl hub start --demo` and no demo hub runs
- **THEN** one runs, the output has its address and the words "made up", and the exit code is 0

#### Scenario: Another scene for a demo that runs
- **WHEN** a demo hub shows `day` and the user runs `mctl hub start --demo=twenty`
- **THEN** the same process goes on, and its board has the twenty sessions

#### Scenario: A hub that is no demo has the place
- **WHEN** a hub without `--demo` runs in the folder that `mctl hub start --demo` uses
- **THEN** nothing is started, the message says that the hub there is no demo, and the exit code is 1

#### Scenario: The demo cannot have its port
- **WHEN** another program has the port of the demo, and the user runs `mctl hub start --demo`
- **THEN** the message says that the demo hub did not start and why, and the exit code is 1

### Requirement: stop, status and open mean the real hub unless --demo is given
`mctl hub stop`, `status`, `open` and `devices` SHALL act on the demo hub with `--demo`, and on the hub of this copy
without it. `stop --demo`, `open --demo` and `devices --demo` SHALL leave a hub alone that is no demo, and say so. With
`--demo`, every command of `mctl hub` that a message names SHALL have `--demo` too. `--after-switch` SHALL never act on a
demo hub, also not on one that hangs.

#### Scenario: Only the demo runs
- **WHEN** only a demo hub runs and the user runs `mctl hub stop`
- **THEN** the demo hub goes on, and the output says that no hub runs

#### Scenario: Stopping the demo
- **WHEN** both run and the user runs `mctl hub stop --demo`
- **THEN** the demo hub has ended, and the other one goes on

#### Scenario: Opening the demo
- **WHEN** a demo hub runs and the user runs `mctl hub open --demo`
- **THEN** the browser is led to the address of the demo hub, and signed in there

#### Scenario: A hub that is no demo is where the demo should be
- **WHEN** a hub without `--demo` runs in the folder that `mctl hub stop --demo` uses
- **THEN** that hub goes on, the message says that it is no demo, and the exit code is 1

#### Scenario: A demo that has crashed
- **WHEN** the process of a demo hub was killed and the user runs `mctl hub status --demo`
- **THEN** the output says that it did not stop cleanly, and names `mctl hub start --demo`

#### Scenario: An install while a demo runs
- **WHEN** a demo hub runs and another version is installed
- **THEN** the demo hub goes on

#### Scenario: The devices of the demo
- **WHEN** a browser is signed in to each of the two hubs, and the user removes the one of the demo with `--demo`
- **THEN** that one is signed out, and the browser of the other hub is not

#### Scenario: An install with the variable on a demo that hangs
- **WHEN** `M_CONTROL_STATE_DIR` names the folder of a demo that hangs, and another version is installed
- **THEN** the demo hub is not ended

### Requirement: hub status says when a hub is a demo
For a demo hub, `mctl hub status --demo` SHALL begin with a line that says so and that its sessions are made up. Without `--demo`, it SHALL add one line with the address of a demo hub of this copy
that runs, and how to stop it. A demo hub that does not answer SHALL NOT hold up the command for more than about half a
second, and nothing SHALL be said about it.

#### Scenario: The demo
- **WHEN** a demo hub runs and the user runs `mctl hub status --demo`
- **THEN** the first line says that the demo hub runs and that its sessions are made up

#### Scenario: A demo that was forgotten
- **WHEN** both run and the user runs `mctl hub status`
- **THEN** the output describes the real hub, and one line names the address of the demo and `mctl hub stop --demo`

#### Scenario: A demo that hangs
- **WHEN** both run, the demo hub hangs, and the user runs `mctl hub status`
- **THEN** the output is that of the real hub alone, and so is the exit code

#### Scenario: No demo
- **WHEN** no demo hub runs and the user runs `mctl hub status`
- **THEN** the output is what it was before this requirement

### Requirement: hub devices remove signs devices out
`mctl hub devices remove` SHALL take one id or several, each by its first characters. It SHALL remove each of these
devices once, and say for each which one it was and how many pages it had open. The exit code SHALL be 0 only when every
one of them is removed and that is on the disk. Only a hub that has proven itself SHALL be asked. When the hub
refuses a removal, the message SHALL give the reason of the hub.

#### Scenario: Removed
- **WHEN** the user runs `mctl hub devices remove 3f9a`, and one browser has an id that begins so
- **THEN** that browser is signed out, the output names its whole short id, and the exit code is 0

#### Scenario: Several at once
- **WHEN** the user gives the ids of two browsers, one of them twice
- **THEN** both are signed out, each has one line, and the exit code is 0

#### Scenario: The file was not written
- **WHEN** the hub answers that the device is out and its file is not written
- **THEN** the output says that it is signed out for now and would be known again if the hub ends before the file is
  written, the other devices of the command are removed too, and the exit code is 1

#### Scenario: No answer
- **WHEN** the hub does not answer the removal
- **THEN** the output says that it is not known whether the device was removed, how to look, and which of the others were
  not tried, and the exit code is 1

#### Scenario: Two commands at once
- **WHEN** two commands remove the same browser at the same moment
- **THEN** it is signed out, one of them says so, and the other says that it is not signed in any more, with the exit
  code 1

#### Scenario: The hub refuses
- **WHEN** the hub refuses the removal of a device that was in its list
- **THEN** the message says what the hub said, such as that it is starting or stopping, that it is older than this command,
  or that it takes the device for the command line, and the exit code is 1

### Requirement: hub devices remove removes nothing when an id is wrong
Before it removes anything, `mctl hub devices remove` SHALL look up every id that it was given. Fewer than four
characters, a beginning that no device has, one that several devices have, and the command line SHALL each be named with
the reason. So SHALL the beginning of an id that several devices have in full: only the whole id removes these, and then
all of them. When there is one of them, nothing SHALL be removed.

#### Scenario: One of several is wrong
- **WHEN** the user gives the ids of two browsers and one that no device has
- **THEN** the wrong one is named, both browsers stay signed in, and the exit code is 1

#### Scenario: Two that begin alike
- **WHEN** two devices have an id that begins with what was given
- **THEN** both are named, nothing is removed, and the exit code is 1

#### Scenario: The command line
- **WHEN** the user gives the id of the command line
- **THEN** nothing is removed, the output says that it cannot be, and the exit code is 1

#### Scenario: Two devices with one id
- **WHEN** the file has two browsers with the same id, and the user gives its first characters
- **THEN** nothing is removed, and the message says that two devices have this id and that the whole id removes both
- **WHEN** the user gives the whole id
- **THEN** both are signed out, the output says that they were two, and no other device
  is removed

## ADDED Requirements

### Requirement: A command without --demo refuses the folder of a demo
When the state folder of a command of `mctl hub` without `--demo` belongs to a demo, as with a wrong
`M_CONTROL_STATE_DIR`, the command SHALL change nothing there, open nothing and list nothing, whether the demo hub runs,
hangs or does not run. It SHALL say that the folder belongs to a demo and how to reach that one, and exit with 1.

#### Scenario: The demo runs
- **WHEN** `M_CONTROL_STATE_DIR` names the folder of a demo that runs, and the user runs `mctl hub start`, `stop`,
  `status`, `open`, `devices` or `devices remove` with the id of one of its browsers
- **THEN** the demo hub goes on with every browser that it knew, the message says that the folder belongs to a demo and
  names `--demo`, and the exit code is 1

#### Scenario: The demo hangs
- **WHEN** that demo hub hangs, and the user runs `mctl hub stop`
- **THEN** it is not ended, and the message and the exit code are the same

### Requirement: hub status --demo names no command that leaves the hub alone
When the place of the demo has the state of a hub that is no demo, `mctl hub status --demo` SHALL say so, also when that
hub does not answer, and SHALL name no command that would leave that hub alone.

#### Scenario: A real hub hangs in the place of the demo
- **WHEN** the folder `demo` leads to the folder of a real hub that hangs, and the user runs `mctl hub status --demo`
- **THEN** the message says that the hub there is no demo and does not answer, it does not name `mctl hub stop --demo`, and
  the exit code is 1

### Requirement: hub devices tells apart what looks alike
`mctl hub devices` SHALL show an entry that calls itself the command line and has a credential of its own as one that can be
removed, and apart from the command line. When several devices that can be removed have one id, it SHALL say so, and
that they are removed together.

#### Scenario: An entry that calls itself the command line
- **WHEN** somebody has written an entry into `devices.json` that calls itself the command line and has a credential, and
  the user runs `mctl hub devices`
- **THEN** its line does not say that it cannot be removed, and the line of the real command line does

#### Scenario: Two browsers with one id
- **WHEN** two browsers in the file have the same id
- **THEN** each has a line, and the output says that these two are removed together
