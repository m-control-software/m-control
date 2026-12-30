# Spec Delta

## ADDED Requirements

### Requirement: hub start --demo starts the demo hub of this copy
`mctl hub start --demo` SHALL start a hub with made-up sessions in the place of the demo, wait for it as for any hub,
and say that its sessions are made up. `--demo=<scene>` SHALL show that scene, also when the demo hub runs already.
The usage text SHALL name the option. A scene on any other command SHALL be refused as a way to call it that does not
exist.

#### Scenario: Started
- **WHEN** the user runs `mctl hub start --demo` and no demo hub runs
- **THEN** one runs, the output has its address and the words "made up", and the exit code is 0

#### Scenario: Another scene for a demo that runs
- **WHEN** a demo hub shows `day` and the user runs `mctl hub start --demo=twenty`
- **THEN** the same process goes on, and its board has the twenty sessions

#### Scenario: A hub that is no demo has the place
- **WHEN** a hub without `--demo` runs in the folder that `mctl hub start --demo` uses
- **THEN** nothing is started, the message says that the hub there is no demo, and the exit code is 1

### Requirement: stop, status and open mean the real hub unless --demo is given
`mctl hub stop`, `status` and `open` SHALL act on the demo hub with `--demo`, and on the hub of this copy without it.
`stop --demo` and `open --demo` SHALL leave a hub alone that is no demo, and say so. With `--demo`, every command of
`mctl hub` that a message names SHALL have `--demo` too. `--after-switch` SHALL never act on a demo hub.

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

### Requirement: hub status says when a hub is a demo
For a hub that says it is a demo, `mctl hub status` SHALL begin with a line that says so and that its sessions are made
up, however that hub was found. Without `--demo`, it SHALL add one line with the address of a demo hub of this copy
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
