# Spec Delta

## ADDED Requirements

### Requirement: doctor checks the profiles of agents
`mctl doctor` SHALL list the profiles that the user config names, each with its agent, its label and its folder, and
without profiles it SHALL say which one folder is read. A list that cannot be used SHALL be a failure, with the agent,
the number of the entry and the field, and no value of the config. The other checks SHALL still run.

#### Scenario: A list that cannot be used
- **WHEN** two entries have the same label
- **THEN** that is a failure which names both entries, the exit code is 1, and the other checks still run

#### Scenario: No profiles
- **WHEN** the config names no profile
- **THEN** `mctl doctor` names the one folder of Claude Code that a hub started in this terminal would read

### Requirement: doctor warns of a profile that shows nothing or too much
These SHALL be warnings of `mctl doctor`, and no failures: a folder that does not exist; a folder that is named as a
path on another computer, which is not read; two entries whose paths lead to the same folder; an agent that this
version does not read; and a section `agents` in the project config, which is ignored.

#### Scenario: A folder with a typing mistake
- **WHEN** an entry names a folder that does not exist
- **THEN** a warning names the entry and says that nothing is read there until the folder exists, and the exit code
  is 0

#### Scenario: Two paths to one folder
- **WHEN** one entry names a folder and another one a link to it
- **THEN** a warning says that the sessions of that folder would be shown twice

### Requirement: hub start and hub status say that the config was not used
When the hub that `mctl hub start` has started or found running, or that `mctl hub status` asks, could not use the
user config at its start, the command SHALL say so, with what it means and that `mctl doctor` says what is wrong.
The exit code SHALL stay what it is without that.

#### Scenario: A broken config at the start
- **WHEN** the user config is no valid JSON, and the user runs `mctl hub start`
- **THEN** the address is printed, then that the config was not used and only the usual folders are read, and the
  exit code is 0
