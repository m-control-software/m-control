# Spec Delta

## ADDED Requirements

### Requirement: A hook names how a turn ended that the files show as over
When the source of a session reports that no turn runs and that no request is open, and cannot say how the last turn
ended, a hook event of that turn which says so SHALL decide it: finished by itself, stopped, or failed. The event
SHALL count only when it arrived after the last reading in which a turn ran, or at most 5 seconds before the first
reading in which none runs. A hook event SHALL NOT end a turn that the source reports as running, and SHALL NOT close
a request.

#### Scenario: The event comes first
- **WHEN** a hook says that a turn finished by itself, and the source still reports a running turn
- **THEN** the session is `working` until its source says otherwise, and `done` from that reading on

#### Scenario: A request is open
- **WHEN** a hook says that a turn finished, and the source reports an open request
- **THEN** the session waits

#### Scenario: An old event
- **WHEN** a hook said that a turn finished, a new turn has run since, and the source now reports that no turn runs
- **THEN** the old event decides nothing, and the session is `idle`

#### Scenario: No hook
- **WHEN** no hook event arrives
- **THEN** the session has the status that its source alone gives
