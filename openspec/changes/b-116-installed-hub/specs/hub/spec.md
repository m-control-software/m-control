# Spec Delta

## MODIFIED Requirements

### Requirement: The hub of a checkout has a place of its own
The hub of a checkout SHALL use the state folder `~/.m-control/state-dev` and the port 29641. The hub of an installed
version SHALL use `~/.m-control/state` and the port 29640, the same for every version. `mctl` and the hub of a checkout
SHALL NOT use those. All checkouts share one state folder, so one development hub runs at a time.

#### Scenario: The folder of the installed version
- **WHEN** the hub of a checkout is started and stopped
- **THEN** nothing in `~/.m-control/state` has changed

#### Scenario: A second checkout
- **WHEN** the hub of one checkout runs and the user runs `mctl hub start` in another one
- **THEN** no second hub starts, the message names the folder that the running one belongs to, and the exit code is 1

#### Scenario: Installed and development side by side
- **WHEN** the installed hub runs, and the hub of a checkout is started and stopped
- **THEN** both run at the same time, and the installed one goes on as the same process
