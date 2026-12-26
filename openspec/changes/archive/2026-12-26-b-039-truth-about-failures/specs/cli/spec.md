# Spec Delta

## MODIFIED Requirements

### Requirement: list shows the tools
`mctl list` SHALL print the id, version, runtime and description of every tool, sorted by id, and exit with
0, also when it finds no tool. It SHALL work without a user config. Tools that are skipped SHALL be reported
on standard error. With a config that is not valid, it SHALL go on without it and say on standard error what is
wrong with it and that the tools roots from the config are not included.

#### Scenario: Without a config
- **WHEN** there is no user config and `M_CONTROL_TOOLS_ROOT` names a root with two tools
- **THEN** both are listed in the order of their ids

#### Scenario: No tools
- **WHEN** no root has a tool
- **THEN** `mctl` says so, names the roots it searched, and exits with 0

#### Scenario: The config is not valid
- **WHEN** the config is not valid JSON and the user runs `mctl list`
- **THEN** the tools that belong to `mctl` are listed, and the exit code is 0
- **AND** standard error names the config and says that its tools roots are not included

### Requirement: doctor checks the setup
`mctl doctor` SHALL check the config, the tools roots, every manifest, the command of each runtime that a
tool uses, and the required config keys of every tool, without running a tool. An id that two tools have is a
failure too, and so is a root that is not a directory. It SHALL exit with 1 when a check fails and with 0
otherwise. A missing user config, a root that does not exist, and finding no tool are warnings, not failures.

#### Scenario: A manifest that is not valid
- **WHEN** a root has a valid tool and one with an invalid manifest
- **THEN** the invalid one is reported as a failure, and the exit code is 1

#### Scenario: Two tools with one id
- **WHEN** two roots each have a tool with the id `dup`
- **THEN** the manifest in the second root is reported as a failure, and the exit code is 1

#### Scenario: An interpreter that is missing
- **WHEN** a tool uses a runtime whose command does not exist, and there is no fault in the config
- **THEN** it is reported as a failure, and the exit code is 1

#### Scenario: Only warnings
- **WHEN** the config is valid and `M_CONTROL_TOOLS_ROOT` names only a root that does not exist
- **THEN** warnings are shown, and the exit code is 0

#### Scenario: A root that is a file
- **WHEN** one root is the path of a file and another one has a tool
- **THEN** the first is reported as a failure and the tool is checked, and the exit code is 1

## ADDED Requirements

### Requirement: doctor says what a broken config kept it from checking
When the config is not valid, `mctl doctor` SHALL report that as a failure and go on with the other checks. It
SHALL say that the tools roots from the config are not included and that the required config keys were not
checked. It SHALL NOT report a key as missing. A runtime whose default command does not exist SHALL be a warning
then, not a failure, which says that the commands from the config were not used.

#### Scenario: A comma too many
- **WHEN** the config is not valid JSON, and a tool requires a key that is set in it
- **THEN** the config is reported as a failure, and the exit code is 1
- **AND** `mctl doctor` says that the required keys were not checked, and names no key as missing
- **AND** it says that the tools roots from the config are not included

#### Scenario: The config names the command of a runtime
- **WHEN** the config is not valid JSON, a tool uses Python, and the default command for Python does not exist
- **THEN** a warning says so, and that the commands from the config were not used
- **AND** the config is the only failure
