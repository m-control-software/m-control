# Spec Delta

## ADDED Requirements

### Requirement: A profile is one config folder of an agent
m-control SHALL read each profile of an agent as a source of its own, and the sessions of two profiles SHALL be
separate sessions. Without profiles in the config, an agent SHALL have one profile, whose folder the spec of its
reader names.

#### Scenario: Two profiles of one agent
- **WHEN** a session runs in each of two profiles of one agent
- **THEN** there are two sessions, each with the label of its profile

#### Scenario: One profile fails
- **WHEN** the folder of one profile cannot be read for a minute
- **THEN** the sessions of the other profile are read as before, and those of the first get old

### Requirement: A profile is named by its folder, and never by its label
What names a profile in the id of a session SHALL follow from its folder alone. So a label that is changed, given or
taken away SHALL change no id, and neither SHALL another profile that is added or removed. The usual folder of an
agent, and the one folder of a config without profiles, SHALL be named as before profiles existed. A folder that is named by another path SHALL be another
profile. No path SHALL be readable from an id.

#### Scenario: A new label
- **WHEN** the label of a profile is changed and the hub is started again while a session with a known start time runs
- **THEN** the session has the id that it had before, and the new label

#### Scenario: A profile more
- **WHEN** a second profile is added to the config and the hub is started again
- **THEN** every session of the first profile has the id that it had before

#### Scenario: The usual folder, before and after
- **WHEN** a session of the usual folder runs, and the user writes the first list of profiles and starts the hub again
- **THEN** the session has the id that it had before

#### Scenario: A folder that moved
- **WHEN** the path of a profile is changed in the config
- **THEN** its sessions have other ids than before

### Requirement: A session carries the label of its profile
A session SHALL have the label of its profile as the config gives it, and none when the profile has none. The label
SHALL be passed on and never read: no status, no id and no order SHALL depend on it.

#### Scenario: No label
- **WHEN** a profile has no label
- **THEN** its sessions have none, and are read as every other session
