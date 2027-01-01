# Spec Delta

## ADDED Requirements

### Requirement: The user config names the profiles of an agent
The user config MAY have a section `agents`. For each agent it MAY have a list `profiles`, and each entry of that
list is one config folder of that agent: `dir` is its absolute path, and `label` is the word that the user gives it.
Both MAY be left out. An entry without `dir` SHALL stand for the usual folder of that agent, and one without `label`
SHALL have no label. A section, a list or a field that is left out or `null` SHALL count as not set. `configVersion`
SHALL stay 1.

#### Scenario: A second folder
- **WHEN** the user config has one entry for Claude Code with a `dir` and the label `work`
- **THEN** that folder is a profile of Claude Code with the label `work`

#### Scenario: A label for the usual folder
- **WHEN** an entry has the label `private` and no `dir`
- **THEN** the usual folder of that agent has the label `private`

#### Scenario: No section
- **WHEN** the config has no `agents`
- **THEN** nothing is different from a version that does not know the section

### Requirement: Only the hub and doctor read the profiles, and only from the user config
The section `agents` SHALL count only in the user config. In a project config it SHALL be ignored. `mctl run` and
`mctl list` SHALL NOT look at it: whatever it holds SHALL NOT keep a tool from running. An agent and a field of an
entry that a version does not know SHALL be ignored by that version.

#### Scenario: A project config with profiles
- **WHEN** a project config has a section `agents`
- **THEN** no folder is read because of it

#### Scenario: A list that cannot be used, and a tool
- **WHEN** the list of profiles is wrong, and the user runs a tool
- **THEN** the tool runs as before

#### Scenario: A config of a newer version
- **WHEN** an entry has a field that this version does not know
- **THEN** the entry counts, without that field

### Requirement: What a list of profiles has to keep to
`profiles` SHALL be a list of at most 8 objects. Each `dir` SHALL be an absolute path, at most one entry SHALL have
none, and no two entries SHALL name the same folder, on Windows whatever the case of the letters. Each `label` SHALL
be one line of 1 to 24 characters without a control character, after the spaces around it are taken away, and no two
entries of one agent SHALL have the same label, whatever the case of the letters.

#### Scenario: The same label for two agents
- **WHEN** Claude Code and Codex each have a profile with the label `work`
- **THEN** both count

#### Scenario: A label of spaces
- **WHEN** a `label` is three spaces
- **THEN** the list does not keep to the rules

### Requirement: The profiles are usable as a whole or not at all
When the list of one agent breaks a rule, no entry of any agent SHALL count. A message about that SHALL name the
agent, the number of the entry and the field, and SHALL NOT contain a value of the config.

#### Scenario: A relative path
- **WHEN** the second entry of Claude Code has `dir` set to `claude-work`
- **THEN** no entry counts, and the message names Claude Code, entry 2 and `dir`, and not the text `claude-work`

#### Scenario: The same folder twice
- **WHEN** two entries name one folder, one of them with a separator at its end
- **THEN** no entry counts

#### Scenario: Two labels that differ only in their case
- **WHEN** one agent has the labels `Work` and `work`
- **THEN** no entry counts
