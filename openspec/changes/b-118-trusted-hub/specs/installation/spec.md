## ADDED Requirements

### Requirement: A switch leaves alone what is not the user's hub
When another program has the place of the hub and cannot prove to be the hub of the user, an install and a rollback
SHALL end nothing and start nothing, SHALL say so with what to do, and SHALL count as done without a warning about a
hub: no hub of the user ran. A hub from before the proof SHALL be replaced as any hub of another version.

#### Scenario: Another program has the names
- **WHEN** no hub of the user runs, another program has the names of the hub and answers as a hub would, and the user
  installs an update or runs `mctl rollback`
- **THEN** the new version is the current one, no process is ended and none is started, and the output says that
  another program has the place of the hub

#### Scenario: The install that brings the proof
- **WHEN** a hub of a version from before the proof runs, and the user installs a version with it
- **THEN** the old hub has ended, the hub of the new version runs, and its record has a proof
