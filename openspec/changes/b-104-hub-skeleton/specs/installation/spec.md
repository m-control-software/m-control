# Spec Delta

## MODIFIED Requirements

### Requirement: An installed version is a copy of one commit
The installer SHALL build the commit that is checked out and install the command line, the hub and all tools of that
commit as one version, named after the release and the commit. What happens in the checkout afterwards SHALL NOT change
what the installed `mctl` does: another branch, an edited file, or a checkout that is deleted.

#### Scenario: Another branch
- **WHEN** a version is installed and then another branch is checked out
- **THEN** `mctl --version`, `mctl list` and `mctl run` answer as before

#### Scenario: The checkout is gone
- **WHEN** the checkout is deleted after the install
- **THEN** the installed tools still run
- **AND** `mctl hub start` starts the hub

### Requirement: An install that does not finish changes nothing in use
Until the new version is complete, and its `mctl` and its hub have started once, the version in use SHALL stay the
current one. This SHALL hold when the installer fails, when the disk is full, and when the installer is killed at any
moment. Trying the new hub SHALL NOT disturb the one that runs. Running the installer again SHALL finish the job. A tool
that runs during one update SHALL be able to finish with the files of its version. After a second update those files can
be gone.

#### Scenario: Killed during the copy
- **WHEN** the installer is killed while it copies files
- **THEN** `mctl` runs the version from before, and the next run of the installer succeeds

#### Scenario: The new version does not start
- **WHEN** the new `mctl` fails when the installer tries it
- **THEN** the installer exits with 1, and `mctl` runs the version from before

#### Scenario: The new hub does not load
- **WHEN** the new hub fails when the installer tries it, and the hub of the version in use runs
- **THEN** the installer exits with 1, and that hub goes on as the same process

#### Scenario: A download during an update
- **WHEN** a tool runs for an hour and the user installs an update meanwhile
- **THEN** the tool ends as it would have without the update, and the next `mctl run` uses the new version

## ADDED Requirements

### Requirement: A running hub follows the version
When a hub of an installed version runs during an install or a rollback to a version that has a hub, the hub of that
version SHALL run afterwards, and the other one SHALL have ended, also when it hangs. When none runs, none SHALL be
started. When the hub of the new version does not start, the installer or `mctl rollback` SHALL say so and why; the
switch stays.

#### Scenario: An update
- **WHEN** the hub of version A runs and the user installs version B
- **THEN** the hub of B runs when the installer has ended, and none of A

#### Scenario: Stopped by the user
- **WHEN** the user has stopped the hub and then installs an update or rolls back
- **THEN** no hub runs

#### Scenario: A hub that hangs
- **WHEN** the hub of version A does not answer any more and the user installs version B
- **THEN** the hub of A is ended by force, the installer says so, and the hub of B runs

#### Scenario: The new hub does not start, and back
- **WHEN** the hub of A ran, the one of B does not start after the update, and the user runs `mctl rollback`
- **THEN** the hub of A runs again

### Requirement: A hub ends when its version is not current any more
The hub of an installed version SHALL end within 15 seconds when another version is the current one, also when nothing
else has told it to. When that version has a hub, it SHALL run then. When it has none, the hub SHALL run again after the
next switch to a version that has one, unless the user has stopped it.

#### Scenario: Back to a version without a hub
- **WHEN** a hub runs, and the user rolls back to v0.4.0, which has none
- **THEN** no hub runs 15 seconds later, and its port is free

#### Scenario: And forward again
- **WHEN** the user then runs `mctl rollback` again
- **THEN** the hub of the newer version runs

#### Scenario: The installer of an older commit
- **WHEN** a hub runs, and the user installs v0.4.0 with its own installer, which knows no hub
- **THEN** no hub runs 15 seconds later

#### Scenario: The installer is killed after the switch
- **WHEN** the installer is killed after the new version became current and before the hub was restarted
- **THEN** the hub of the new version runs 15 seconds later
