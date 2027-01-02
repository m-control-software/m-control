# Spec Delta

## ADDED Requirements

### Requirement: hub hooks try says whether a hook reaches the hub
`mctl hub hooks try` SHALL run the program for hooks five times as an agent runs it, with a made-up event that
changes no session, and SHALL say whether the hub took it and how long the program took: the middle value and the
slowest, in milliseconds. It SHALL exit with 0 when every run reached the hub, and with 1 otherwise. It SHALL change
no file.

#### Scenario: A hub runs
- **WHEN** a hub runs and the user runs `mctl hub hooks try`
- **THEN** it says that the hub took the event, names two times, and exits with 0

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub hooks try`
- **THEN** it says that no hub runs and how long the program took to give up, and exits with 1

#### Scenario: A hub from before hook events
- **WHEN** the hub that runs is older than this command
- **THEN** it says that this hub takes no hook events and how to replace it, and exits with 1

#### Scenario: An installed copy
- **WHEN** the installed `mctl` runs the command
- **THEN** the program was started through the launcher, as the command in the settings of an agent starts it

### Requirement: hub hooks has no demo
`mctl hub hooks` with `--demo` SHALL change nothing, say that a demo takes no hooks, and exit with 1.

#### Scenario: try with --demo
- **WHEN** the user runs `mctl hub hooks try --demo`
- **THEN** nothing is started, and the exit code is 1

## MODIFIED Requirements

### Requirement: hub refuses what it does not know
`mctl hub` without one of its six commands, `start`, `stop`, `status`, `open`, `devices` and `hooks`, with another word,
with a further argument or with an option that the command does not have SHALL change nothing, print how to use it on
standard error and exit with 1. `open` has the options `--at=<address>` and `--no-browser`. The one exception is an
option of `start` and `stop` that an install and a rollback use. It is not in the help, and people and scripts SHALL NOT
rely on it.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the six commands are named, and the exit code is 1

#### Scenario: An option that open does not have
- **WHEN** the user runs `mctl hub open --print`
- **THEN** the usage is printed, no code is asked for, and the exit code is 1

#### Scenario: remove without an id
- **WHEN** the user runs `mctl hub devices remove`, which takes one id or several
- **THEN** the usage is printed, nothing is removed, and the exit code is 1

#### Scenario: hooks without a word
- **WHEN** the user runs `mctl hub hooks`
- **THEN** the usage is printed, nothing is started, and the exit code is 1
