# Spec Delta

## MODIFIED Requirements

### Requirement: A crash becomes an error event
`mctl` SHALL add an `error` event with the code `TOOL_CRASH` and `recoverable` false when a tool that it did
not stop exits with 2 or more, is killed by a signal, or exits with another code than 0 without an `error`
event of its own. It SHALL do so also when the tool has already sent its outcome. The one case where `recoverable` is
true is a Python that is too old, see "Python tools need Python 3.11".

#### Scenario: An exception that nobody caught
- **WHEN** a tool exits with 1 and has sent no `error`
- **THEN** an `error` with the code `TOOL_CRASH` follows

#### Scenario: A crash after the result
- **WHEN** a tool sends a `result` and then exits with 3
- **THEN** the `result` is passed on and an `error` with the code `TOOL_CRASH` follows

#### Scenario: An expected failure
- **WHEN** a tool sends an `error` and exits with 1
- **THEN** nothing is added

## ADDED Requirements

### Requirement: Python tools need Python 3.11
A tool with the runtime `python` can count on Python 3.11 or newer. When such a tool exits with a code that makes `mctl`
add an `error` with the code `TOOL_CRASH`, and the command that started it is an older Python, that `error` SHALL have
`recoverable` true and name the command, its version, the oldest version that works and what to do. When `mctl` cannot
tell the version, the `error` SHALL be the one of any other crash. `mctl` SHALL NOT look at the version before or during
a run.

#### Scenario: Too old
- **WHEN** a Python tool cannot be loaded by Python 3.10 and exits with 1 without an `error`
- **THEN** an `error` with the code `TOOL_CRASH` and `recoverable` true follows, which names 3.10 and 3.11
- **AND** `mctl run` does not call it a bug, and exits with 2

#### Scenario: Another command in the config
- **WHEN** `runtimes.python` names a Python that is too old, the default command is new enough, and a Python tool
  crashes
- **THEN** the `error` names the command from the config

#### Scenario: A real bug
- **WHEN** a Python tool crashes on Python 3.11 or newer
- **THEN** the `error` has `recoverable` false and says nothing about the version

#### Scenario: It works all the same
- **WHEN** a Python tool runs to its `result` on Python 3.10
- **THEN** the run succeeds and nothing is added
