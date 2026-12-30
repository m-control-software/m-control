# Spec Delta

## MODIFIED Requirements

### Requirement: hub refuses what it does not know
`mctl hub` without one of its five commands, `start`, `stop`, `status`, `open` and `devices`, with another word, with a
further argument or with an option that the command does not have SHALL change nothing, print how to use it on standard
error and exit with 1. `open` has the options `--at=<address>` and `--no-browser`. The one exception is an option of
`start` and `stop` that an install and a rollback use. It is not in the help, and nobody SHALL rely on it.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the five commands are named, and the exit code is 1

#### Scenario: An option that open does not have
- **WHEN** the user runs `mctl hub open --print`
- **THEN** the usage is printed, no code is asked for, and the exit code is 1

#### Scenario: remove without an id
- **WHEN** the user runs `mctl hub devices remove`, which takes one id or `--unused`
- **THEN** the usage is printed, nothing is removed, and the exit code is 1

## ADDED Requirements

### Requirement: hub devices lists who is signed in
`mctl hub devices` SHALL print one line for each device of the running hub: the first eight characters of its id, what
it is, the day it was added, the day it was last here or that it never was, and how many pages it has open now. It
SHALL mark the command line as the one that cannot be removed, and each device that counts as unused. It SHALL print
no credential. With `--demo` it SHALL list the devices of the demo hub.

#### Scenario: Two browsers
- **WHEN** two browsers are signed in, one of them with a page open, and the user runs `mctl hub devices`
- **THEN** the output has three lines of devices, one says that a page is open, one is the command line, and the exit
  code is 0

#### Scenario: A removal that is not written
- **WHEN** the hub could not write its file after a removal, and the user runs `mctl hub devices`
- **THEN** the output says that one removal is not on the disk yet

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub devices`
- **THEN** the output says so and how to start one, and the exit code is 1

#### Scenario: An older hub
- **WHEN** the hub that runs is from before this command
- **THEN** the output says that the hub is older and how to replace it, and the exit code is 1

### Requirement: hub devices remove signs one device out
`mctl hub devices remove <id>` SHALL remove the one device whose id begins with what was given, and SHALL say which
one it was and how many of its pages were closed. Fewer than four characters, a beginning that no device has, and one
that several devices have SHALL remove nothing. The command line SHALL be refused with its reason. The exit code SHALL
be 0 only when the device is removed and that is on the disk. Only a hub that has proven itself SHALL be asked.

#### Scenario: Removed
- **WHEN** the user runs `mctl hub devices remove 3f9a`, and one browser has an id that begins so
- **THEN** that browser is signed out, the output names its whole short id, and the exit code is 0

#### Scenario: Two that begin alike
- **WHEN** two devices have an id that begins with what was given
- **THEN** both are named, nothing is removed, and the exit code is 1

#### Scenario: The command line
- **WHEN** the user gives the id of the command line
- **THEN** nothing is removed, the output says that it cannot be, and the exit code is 1

#### Scenario: The file was not written
- **WHEN** the hub answers that the device is out and its file is not written
- **THEN** the output says that it is signed out for now and would be known again after a stop of the hub, and the
  exit code is 1

#### Scenario: No answer
- **WHEN** the hub does not answer the removal
- **THEN** the output says that it is not known whether the device was removed, and how to look

### Requirement: hub devices remove --unused removes what the list has marked
`mctl hub devices remove --unused` SHALL remove every device that the hub counts as unused at that moment, and no
other, and SHALL name each one that it removed. With nothing to remove it SHALL say so and exit with 0.

#### Scenario: One of three
- **WHEN** the list marks one of three browsers as unused, and the user runs `mctl hub devices remove --unused`
- **THEN** that one is removed, the two others stay signed in, and the exit code is 0

#### Scenario: A browser that is closed for the night
- **WHEN** a browser was here yesterday and has no page open
- **THEN** `--unused` does not remove it
