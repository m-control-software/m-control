## ADDED Requirements

### Requirement: hub start and hub status say that the folder of the variable is not read
When the hub that `mctl hub start` has started or found running, or that `mctl hub status` asks, was started with
`CLAUDE_CONFIG_DIR` naming a folder that is none of the profiles that its config names, the command SHALL say that the
sessions of that folder are not shown, and what changes it. It SHALL NOT show the path. Two paths that lead to one
folder SHALL count as one. The exit code SHALL stay what it is without that. When the hub cannot tell, nothing SHALL be
said.

#### Scenario: A folder that is not in the list
- **WHEN** the config names one profile, and the user runs `mctl hub start` where `CLAUDE_CONFIG_DIR` names a third folder
- **THEN** the address is printed, then that the sessions of that folder are not shown, without its path, and the exit
  code is 0
- **AND** `mctl hub status` says it from every terminal, for as long as that hub runs

#### Scenario: A folder that is in the list
- **WHEN** `CLAUDE_CONFIG_DIR` is a link to the folder of an entry
- **THEN** nothing is said about it

#### Scenario: No list
- **WHEN** the config names no profile
- **THEN** the folder of `CLAUDE_CONFIG_DIR` is the one that is read, and nothing is said about it
