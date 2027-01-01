# Spec Delta

## ADDED Requirements

### Requirement: The user config names the profiles of an agent
The user config MAY have a section `agents`. For each agent it MAY have a list `profiles`, and each entry of that
list is one config folder of that agent: `dir` is its absolute path, and `label` is the word that the user gives it.
Both MAY be left out. An entry without `dir` SHALL stand for the usual folder of that agent, and one without `label`
SHALL have no label. `configVersion` SHALL stay 1.

#### Scenario: A second folder
- **WHEN** the user config has one entry for Claude Code with a `dir` and the label `work`
- **THEN** that folder is a profile of Claude Code with the label `work`

#### Scenario: A label for the usual folder
- **WHEN** an entry has the label `private` and no `dir`
- **THEN** the usual folder of that agent has the label `private`

#### Scenario: No section
- **WHEN** the config has no `agents`
- **THEN** nothing is different from a version that does not know the section

### Requirement: An empty part of the section counts as not set
A section, a list or a field that is `null`, an empty list, and a `label` that is empty or only spaces SHALL count as
not set.

#### Scenario: A label of spaces
- **WHEN** the `label` of an entry is three spaces
- **THEN** the entry counts, and has no label

### Requirement: Only the hub and doctor read the profiles, and only from the user config
The section `agents` SHALL count only in the user config. In a project config it SHALL be ignored. `mctl run` and
`mctl list` SHALL NOT look at it: whatever it holds SHALL NOT keep a tool from running. And a mistake in `paths`,
`runtimes` or any other section SHALL NOT keep the profiles from counting.

#### Scenario: A project config with profiles
- **WHEN** a project config has a section `agents`
- **THEN** no folder is read because of it

#### Scenario: A list that cannot be used, and a tool
- **WHEN** the list of profiles is wrong, and the user runs a tool
- **THEN** the tool runs as before

#### Scenario: A mistake in the part of the tools
- **WHEN** `paths.toolsRoots` is a string, and the config names two profiles
- **THEN** both profiles count, and only `mctl` refuses the config

### Requirement: What a version does not know does not hurt the rest
A version SHALL NOT judge the list of an agent that it does not read. A field of an entry that it does not know SHALL
be ignored, and the entry SHALL count without it.

#### Scenario: A list for an agent that is not read
- **WHEN** the config has a wrong list for an agent that this version does not read, and a right one for Claude Code
- **THEN** the profiles of Claude Code count

#### Scenario: A config of a newer version
- **WHEN** an entry has a field that this version does not know
- **THEN** the entry counts, without that field

### Requirement: What a list of profiles has to keep to
`profiles` SHALL be a list of objects. Each `dir` SHALL be a text with an absolute path, which on Windows begins with
the letter of a drive, a colon and a separator. Each `label` SHALL be a text. No two entries of one agent SHALL be the
same folder, where an entry without `dir` is the usual folder; a separator at the end, `/` for `\` on Windows, and the
case of the letters on Windows SHALL make no other folder.

#### Scenario: A path of a shell on Windows
- **WHEN** a `dir` on Windows is `/d/agents/work` or `\agents\work`
- **THEN** the list does not keep to the rules: such a path means another folder on each drive

#### Scenario: A path on another computer
- **WHEN** a `dir` on Windows is `\\server\agents\work`
- **THEN** the list does not keep to the rules, and nobody looks at that folder

#### Scenario: The usual folder twice
- **WHEN** one entry has no `dir`, and another one names `.claude` in the home folder
- **THEN** the list does not keep to the rules

### Requirement: The list of an agent is usable as a whole or not at all
When the list of an agent breaks a rule, no entry of it SHALL count. A message about that SHALL name the agent, the
number of the entry and the field, and SHALL NOT contain a value of the config.

#### Scenario: A relative path
- **WHEN** the second entry of Claude Code has `dir` set to `claude-work`
- **THEN** no entry counts, and the message names Claude Code, entry 2 and `dir`, and not the text `claude-work`
