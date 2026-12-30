# Spec Delta

## MODIFIED Requirements

### Requirement: hub refuses what it does not know
`mctl hub` without one of its five commands, `start`, `stop`, `status`, `open` and `devices`, with another word, with a
further argument or with an option that the command does not have SHALL change nothing, print how to use it on standard
error and exit with 1. `open` has the options `--at=<address>` and `--no-browser`. The one exception is an option of
`start` and `stop` that an install and a rollback use. It is not in the help, and people and scripts SHALL NOT rely on it.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the five commands are named, and the exit code is 1

#### Scenario: An option that open does not have
- **WHEN** the user runs `mctl hub open --print`
- **THEN** the usage is printed, no code is asked for, and the exit code is 1

#### Scenario: remove without an id
- **WHEN** the user runs `mctl hub devices remove`, which takes one id or several
- **THEN** the usage is printed, nothing is removed, and the exit code is 1

### Requirement: stop, status and open mean the real hub unless --demo is given
`mctl hub stop`, `status`, `open` and `devices` SHALL act on the demo hub with `--demo`, and on the hub of this copy
without it. `stop --demo`, `open --demo` and `devices --demo` SHALL leave a hub alone that is no demo, and say so. With
`--demo`, every command of `mctl hub` that a message names SHALL have `--demo` too. `--after-switch` SHALL never act on a
demo hub.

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

## ADDED Requirements

### Requirement: hub devices lists who is signed in
`mctl hub devices` SHALL print one line for each device of the running hub: the first eight characters of its id, what
it is, the day it was added, the day it was last here, or that it never was or that this is not known, and how many
pages it has open now. It SHALL mark the command line as the one that cannot be removed. It SHALL print no credential.

#### Scenario: Two browsers
- **WHEN** two browsers are signed in, one of them with a page open, and the user runs `mctl hub devices`
- **THEN** the output has three lines of devices, one says that a page is open, one is the command line, and the exit
  code is 0

#### Scenario: A browser from before
- **WHEN** a browser was signed in by a version that did not note when it was here, and has no page open since
- **THEN** its line says that this is not known, and not that it was never here

#### Scenario: A removal that is not written
- **WHEN** the hub could not write its file after a removal, and the user runs `mctl hub devices`
- **THEN** the output says that one removal is not on the disk yet

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub devices`
- **THEN** the output says so and how to start one, and the exit code is 1

#### Scenario: An older hub
- **WHEN** the hub that runs is from before this command
- **THEN** the output says that the hub is older and how to replace it, and the exit code is 1

### Requirement: hub devices remove signs devices out
`mctl hub devices remove` SHALL take one id or several, each by its first characters. It SHALL remove each of these
devices once, and say for each which one it was and how many pages it had open. The exit code SHALL be 0 only when every
one of them is removed and that is on the disk. Only a hub that has proven itself SHALL be asked.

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

### Requirement: hub devices remove removes nothing when an id is wrong
Before it removes anything, `mctl hub devices remove` SHALL look up every id that it was given. Fewer than four
characters, a beginning that no device has, one that several devices have, and the command line SHALL each be named with
the reason. When there is one of them, nothing SHALL be removed.

#### Scenario: One of several is wrong
- **WHEN** the user gives the ids of two browsers and one that no device has
- **THEN** the wrong one is named, both browsers stay signed in, and the exit code is 1

#### Scenario: Two that begin alike
- **WHEN** two devices have an id that begins with what was given
- **THEN** both are named, nothing is removed, and the exit code is 1

#### Scenario: The command line
- **WHEN** the user gives the id of the command line
- **THEN** nothing is removed, the output says that it cannot be, and the exit code is 1
