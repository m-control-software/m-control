# Spec Delta

## ADDED Requirements

### Requirement: The hooks that mctl installs survive an update
The hooks that `mctl hub hooks install` has written SHALL run the current version after every update and rollback,
without being installed again. With a version that does not have the program for hooks, as after a rollback to an
older one, a hook SHALL print nothing and exit with 0.

#### Scenario: A rollback to a version from before the hooks
- **WHEN** the hooks are installed, and the user rolls back to a version that has no program for hooks
- **THEN** the agent runs as without a hook, and nothing is printed
