# Spec Delta

## MODIFIED Requirements

### Requirement: hub start starts the hub of this copy
`mctl hub start` SHALL start the hub that belongs to this `mctl` as a process of its own, and never one of another copy.
It SHALL return when that hub answers, and print its address. When the hub does not start within 15 seconds, or ends
before it answers, the command SHALL print the reason on standard error and exit with 1. The exit code SHALL be 0 only
when the hub of this copy runs.

#### Scenario: Started
- **WHEN** no hub runs and the user runs `mctl hub start`
- **THEN** the address is printed, the exit code is 0, and the health of the hub can be read at once

#### Scenario: It runs already
- **WHEN** the hub of this copy runs and the user runs `mctl hub start`
- **THEN** the message says so, the same hub goes on, and the exit code is 0

#### Scenario: One of another copy runs
- **WHEN** a hub of another copy runs in the same state folder
- **THEN** it goes on, the message names its version, its folder and how to stop it, and the exit code is 1

#### Scenario: It crashes at once
- **WHEN** the hub ends 100 ms after its process has started, before it answers
- **THEN** the reason is printed, and the exit code is 1

#### Scenario: The state folder cannot be used
- **WHEN** the path of the state folder is a file, or the folder cannot be written
- **THEN** the message names the path, and the exit code is 1

#### Scenario: An installed version
- **WHEN** the user runs the installed `mctl hub start`, and the hub is missing in its version
- **THEN** nothing is started, the message says that this version is damaged and points to the installer, and the exit
  code is 1

#### Scenario: A checkout that was not built
- **WHEN** the hub of a checkout was not built yet and the user runs `mctl hub start` there
- **THEN** the message names the command that builds it, and the exit code is 1

### Requirement: hub refuses what it does not know
`mctl hub` without one of its three commands, with another word or with a further argument SHALL change nothing, print
how to use it on standard error and exit with 1. The one exception is an option of `start` and `stop` that an install and
a rollback use. It is not in the help, and people and scripts SHALL NOT rely on it.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the three commands are named, and the exit code is 1
