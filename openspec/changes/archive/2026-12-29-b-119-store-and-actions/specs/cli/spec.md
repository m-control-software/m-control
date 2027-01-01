# Spec Delta

## ADDED Requirements

### Requirement: hub start says what was wrong at the start
When the hub that `mctl hub start` has started, or found running, replaced a damaged store or a damaged file of devices
at its start, or could not open the file of devices, the command SHALL say so after the address, with what it means and
what to do. The exit code SHALL stay 0: the hub runs. This SHALL hold for a hub that an install or a rollback starts
too.

#### Scenario: A damaged store
- **WHEN** `hub.db` is damaged, and the user runs `mctl hub start`
- **THEN** the address is printed, then that the store was replaced, what was lost and where the old file is, and the
  exit code is 0

#### Scenario: A damaged file of devices
- **WHEN** `devices.json` is cut off, and the user runs `mctl hub start`
- **THEN** the output says that every browser has to sign in again, and the exit code is 0

#### Scenario: A good start
- **WHEN** nothing was wrong
- **THEN** the output is as before

### Requirement: hub status says what happened to the store
When the hub that runs has started with an empty store because the one it found was damaged, `mctl hub status` SHALL
say so and where the old file is, until that hub stops. When the hub runs on a store of a newer layout, it SHALL say
that too.

#### Scenario: A damaged store
- **WHEN** the hub was started on a damaged store, and the user runs `mctl hub status`
- **THEN** the output says that the store was replaced and names the file that was kept, and the exit code is 0
