# Spec Delta

## MODIFIED Requirements

### Requirement: An installed version is a copy of one commit
The installer SHALL build the commit that is checked out and install the command line, the hub and all tools of that
commit as one version, named after the release and the commit. What happens in the checkout afterwards SHALL NOT
change what the installed `mctl` does: another branch, an edited file, or a checkout that is deleted.

#### Scenario: Another branch
- **WHEN** a version is installed and then another branch is checked out
- **THEN** `mctl --version`, `mctl list` and `mctl run` answer as before

#### Scenario: The checkout is gone
- **WHEN** the checkout is deleted after the install
- **THEN** the installed tools still run
- **AND** `mctl hub start` starts the hub

### Requirement: An install that does not finish changes nothing in use
Until the new version is complete, and its `mctl` and its hub have been tried once, the version in use SHALL stay the
current one. This SHALL hold when the installer fails, when the disk is full, and when the installer is killed at any
moment. Trying the new hub SHALL leave a hub that runs alone. Running the installer again SHALL finish the job. A tool that runs during one update SHALL be able to finish with the files of
its version. After a second update those files can be gone.

#### Scenario: Killed during the copy
- **WHEN** the installer is killed while it copies files
- **THEN** `mctl` runs the version from before, and the next run of the installer succeeds

#### Scenario: The new version does not start
- **WHEN** the new `mctl` fails or gives no answer when the installer tries it
- **THEN** the installer exits with 1 and says why, and `mctl` runs the version from before

#### Scenario: The new hub does not start
- **WHEN** a hub runs, and the one of the new version fails or gives no answer when the installer tries it
- **THEN** the installer exits with 1 and says why, and `mctl` runs the version from before
- **AND** the hub that ran goes on as the same process

#### Scenario: A download during an update
- **WHEN** a tool runs for an hour and the user installs an update meanwhile
- **THEN** the tool ends as it would have without the update, and the next `mctl run` uses the new version

## ADDED Requirements

### Requirement: A running hub follows the version
When an installed hub runs while an install or a rollback makes a version with a hub the current one, the hub of that
version SHALL run afterwards and the other one SHALL have ended, also when it hung. A hub of that same version that
answers SHALL go on as the same process.

#### Scenario: An update and a rollback
- **WHEN** the hub of version A runs, and the user installs version B and later runs `mctl rollback`
- **THEN** only the hub of B runs after the first, and only the one of A after the second

#### Scenario: A hub that hangs
- **WHEN** the hub of version A does not answer any more, and the user installs version B
- **THEN** the user is told what is waited for, the hub of A is ended by force, and the hub of B runs

#### Scenario: A hub that hangs and ends by itself
- **WHEN** the hub of version A does not answer, and its process ends while the installation of version B waits for it
- **THEN** the user is told, and the hub of B runs

#### Scenario: The same version again
- **WHEN** the hub of the current version runs, and the user runs the installer again for the same commit
- **THEN** that hub goes on as the same process

#### Scenario: Killed after the switch
- **WHEN** the installer is killed when the new version is current and the hub of the old one still runs
- **THEN** `mctl hub status` says that the hub is not the one of this version
- **AND** running the installer again replaces it

### Requirement: A switch starts no hub when none runs
When no hub runs during an install or a rollback, or it is just being stopped, none SHALL be started, whatever ran at an
earlier time. Only when a hub hangs and the install or the rollback already waits for it, the hub of the new version
SHALL be started also if the user runs `mctl hub stop` meanwhile.

#### Scenario: Stopped by the user
- **WHEN** the user has stopped the hub and then installs an update or rolls back
- **THEN** no hub runs

#### Scenario: The hub is not used
- **WHEN** no hub runs, and the user installs an update
- **THEN** no hub is started, and the installer says nothing about one that runs or was stopped

### Requirement: A switch ends only the hub it is about
An install and a rollback SHALL NOT end a hub of a checkout that answers, and SHALL NOT end a process that is not
certain to be the hub. In the second case the user SHALL be told, and no second hub is started.

#### Scenario: A development hub next to it
- **WHEN** an installed hub and the hub of a checkout run, and the user installs an update
- **THEN** the hub of the checkout goes on as the same process

#### Scenario: The process cannot be told for sure
- **WHEN** the hub does not answer, nothing says for sure which process it is, and the user installs an update
- **THEN** no process is ended, the message says so, and the new version is the current one

### Requirement: A hub that does not start after a switch is reported
When the hub of the new current version does not start in the place of the one that ran, the installer or `mctl rollback`
SHALL say so and why, and how to try again. It SHALL say how to go back when there is a version to go back to, and
SHALL name no step that this version does not have.

#### Scenario: The new hub fails only when it runs
- **WHEN** a hub ran, the new one passed the trial of the installer, and it fails when it is started after the switch
- **THEN** the message has the reason and the two ways on, no hub runs, and the new version is the current one

### Requirement: No hub is left behind by a rollback to a version without one
When a rollback makes a version the current one that has no hub, an installed hub that runs SHALL be stopped, also when
it hangs. After the next rollback, forward again, the user starts it by hand.

#### Scenario: Back to a version without a hub
- **WHEN** a hub runs, and the user rolls back to v0.4.0, which has none
- **THEN** no hub runs when the command has ended, and `mctl` is the one of v0.4.0

#### Scenario: And forward again
- **WHEN** the user then runs `mctl rollback` again
- **THEN** no hub runs, and `mctl hub start` starts the one of the newer version
