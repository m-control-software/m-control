# Spec Delta

## ADDED Requirements

### Requirement: An update that fails because of the store leaves the store alone
When a hub ran, and the hub of the new version does not start after the switch because it cannot use or change the
store, the store SHALL be as it was before, and the new version SHALL stay the current one. The installer SHALL undo
nothing. It SHALL say why the hub does not run, that nothing in the store was changed, and how to go back. The hub of
the version from before SHALL start on that store after `mctl rollback`.

#### Scenario: A change of the layout fails
- **WHEN** a hub runs, and the hub of the new version fails while it changes the layout of the store
- **THEN** the message has the reason and the two ways on, no hub runs, and the new version is the current one
- **AND** after `mctl rollback` and `mctl hub start`, the hub from before runs with everything it had

### Requirement: A rollback keeps what the newer hub recorded
After `mctl rollback`, the hub of the older version SHALL run on the store that the newer one used, as long as that
store says that it can. Nothing that the newer hub recorded SHALL be removed by a rollback, and a second rollback,
forward again, SHALL find it. When the older hub cannot use the store, `mctl rollback` SHALL show what that hub says,
and the older version SHALL stay the current one.

#### Scenario: Back and forward
- **WHEN** version B has added to the layout of the store, and the user runs `mctl rollback` twice, with a hub running
- **THEN** the hub of A runs after the first one and the hub of B after the second, and no record is missing

#### Scenario: Back to a version that cannot use the store
- **WHEN** version B changed the store so that older hubs cannot use it, a hub runs, and the user runs `mctl rollback`
- **THEN** no hub runs, the message says what happened and names the ways on, and the store is unchanged
