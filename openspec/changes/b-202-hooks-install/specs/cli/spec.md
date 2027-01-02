# Spec Delta

## ADDED Requirements

### Requirement: hub hooks installs, removes and shows the hooks of an agent
`mctl hub hooks install`, `remove` and `status` SHALL work for Claude Code, on every profile that the user config
names, or on the usual config folder when it names none, and with `--profile=<label>` on that one alone. They SHALL
work with a hub running and with none, and SHALL talk to no hub. The exit code SHALL be 0 when every profile is as the
command leaves it, and 1 otherwise; for `status` it SHALL be 0 whenever the settings of every profile could be read and
understood.

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub hooks install`
- **THEN** the hooks are installed

#### Scenario: A label that the config does not have
- **WHEN** the user runs `mctl hub hooks status --profile=home`, and no profile has that label
- **THEN** nothing is read, the usage names the option, and the exit code is 1

#### Scenario: A folder that is not there
- **WHEN** the config names a folder that is not there, and the user runs `install`
- **THEN** it is not made, the message says so, and the exit code is 1

#### Scenario: The usual folder is not there
- **WHEN** the config names only other folders, the usual one is not there, and the user runs `install`
- **THEN** it is not made and left out, and the exit code says nothing about it

#### Scenario: A config that cannot be used
- **WHEN** the user config is damaged, or its list of profiles breaks a rule, and the user runs one of the three
- **THEN** no settings file is read or changed, the message names `mctl doctor`, and the exit code is 1

#### Scenario: A checkout
- **WHEN** `install` is run from a checkout, and no installed m-control is on the machine
- **THEN** nothing changes, and the message says that the hooks run the installed m-control, and how to install it
