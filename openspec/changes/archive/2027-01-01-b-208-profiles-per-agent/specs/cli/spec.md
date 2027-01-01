# Spec Delta

## ADDED Requirements

### Requirement: doctor checks the profiles of agents
`mctl doctor` SHALL list the profiles that the user config names, and without profiles it SHALL say which one folder is
read. A list that cannot be used SHALL be a failure, with the agent, the number of the entry and the field. The other
checks SHALL still run, and the profiles SHALL be checked also when another section of the config is wrong.

#### Scenario: A list that cannot be used
- **WHEN** the second entry of Claude Code has a relative path
- **THEN** that is a failure which names Claude Code, entry 2 and `dir`, the exit code is 1, and the other checks
  still run

#### Scenario: No profiles
- **WHEN** the config names no profile
- **THEN** `mctl doctor` says whether a hub started in this terminal would read the folder of `CLAUDE_CONFIG_DIR` or
  the one in the home folder

### Requirement: doctor shows no label and no path of a profile
What `mctl doctor` says gets pasted into reports and into the chat of an agent. So it SHALL name a profile by its agent
and the number of its entry in the config, and SHALL show neither its label nor its path.

#### Scenario: A report
- **WHEN** the config names a folder with the label `work`, and the user runs `mctl doctor`
- **THEN** the profile is listed by its number, and neither its label nor its path is in the output

### Requirement: doctor warns of a profile that shows nothing or too much
These SHALL be warnings of `mctl doctor`, and no failures: a folder that does not exist; two entries whose paths lead
to the same folder; a name in the section `agents` that this version does not know, which is ignored, with the place
where it stands and not the name; and, once the config names profiles, a `CLAUDE_CONFIG_DIR` in this terminal that
names none of them, because the sessions of that folder are not shown.

#### Scenario: A folder with a typing mistake
- **WHEN** an entry names a folder that does not exist
- **THEN** a warning names the entry and says that nothing is read there until the folder exists, and the exit code
  is 0

#### Scenario: A field with a typing mistake
- **WHEN** entry 2 has a label and `path` instead of `dir`
- **THEN** a warning says that entry 2 has a field that is not known, and that it stands for the usual folder

#### Scenario: Two paths to one folder
- **WHEN** one entry names a folder and another one a link to it
- **THEN** a warning says that the sessions of that folder would be shown twice

#### Scenario: The folder of this terminal is not in the list
- **WHEN** the config names one profile, and `CLAUDE_CONFIG_DIR` names a third folder
- **THEN** a warning says that the sessions of that folder are not shown, and that an entry would change it

### Requirement: hub start and hub status say that the config was not used
When the hub that `mctl hub start` has started or found running, or that `mctl hub status` asks, could not use the
user config at its start, the command SHALL say so, with what it means and that `mctl doctor` says what is wrong.
The exit code SHALL stay what it is without that. A hub of a version that cannot tell SHALL NOT be taken for one that
could not use it.

#### Scenario: A broken config at the start
- **WHEN** the user config is no valid JSON, and the user runs `mctl hub start`
- **THEN** the address is printed, then that the config was not used and only one folder of each agent is read, and
  the exit code is 0
