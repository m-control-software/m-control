# Spec Delta

## MODIFIED Requirements

### Requirement: doctor says what a broken config kept it from checking
When the config is not valid, `mctl doctor` SHALL report that as a failure and go on with the other checks. It
SHALL say that the tools roots from the config are not included and that the required config keys were not
checked. It SHALL NOT report a key as missing. A runtime whose default command does not exist, or is a Python
that is too old, SHALL be a warning then, not a failure, which says that the commands from the config were not used.

#### Scenario: A comma too many
- **WHEN** the config is not valid JSON, and a tool requires a key that is set in it
- **THEN** the config is reported as a failure, and the exit code is 1
- **AND** `mctl doctor` says that the required keys were not checked, and names no key as missing
- **AND** it says that the tools roots from the config are not included

#### Scenario: The config names the command of a runtime
- **WHEN** the config is not valid JSON, a tool uses Python, and the default command for Python does not exist
- **THEN** a warning says so, and that the commands from the config were not used
- **AND** the config is the only failure

## ADDED Requirements

### Requirement: doctor checks the version of Python
When a tool uses Python, `mctl doctor` SHALL show the version of the command that starts it. One that is too old for the
tools (`tool-protocol`) SHALL be a failure that says what to do. A command that exists but does not say its version SHALL
be a warning.

#### Scenario: A Python that is too old
- **WHEN** a tool uses Python, and its command, the default or the one in `runtimes.python`, is Python 3.10
- **THEN** a failure names the command, its version and the oldest one that works, and the exit code is 1

#### Scenario: A Python that is new enough
- **WHEN** a tool uses Python, and its command is Python 3.11 or newer
- **THEN** the command is shown with its version, and this is not a failure

#### Scenario: A command that does not say its version
- **WHEN** a tool uses Python, and its command exists and does not answer with the version of a Python
- **THEN** a warning says so, and this is not a failure
