## ADDED Requirements

### Requirement: A switch leaves alone what is not the user's hub
When another program has the place of the hub and cannot prove to be the hub of the user, an install and a rollback
SHALL end nothing and start nothing, SHALL say so with what to do, and SHALL count as done. The same SHALL hold for a hub
from before the proof: it is not replaced, and the message says how to end it by hand. A program on Windows that says
nothing can count as a hub that hangs, with the consequences that `cli` names in "A silent program on Windows".

#### Scenario: Another program has the names
- **WHEN** no hub of the user runs, another program has the names of the hub and answers as a hub would, and the user
  installs an update or runs `mctl rollback`
- **THEN** the new version is the current one, no process is ended and none is started, and the output says that
  another program has the place of the hub

#### Scenario: A hub from before the proof
- **WHEN** a hub of a version from before the proof runs, and the user installs a version with it
- **THEN** the new version is the current one, the old hub goes on, and the output says that it can be a hub from before
  this version and how to end it
