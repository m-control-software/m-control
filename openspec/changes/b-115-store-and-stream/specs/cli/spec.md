# Spec Delta

## ADDED Requirements

### Requirement: hub status says when the store was replaced
When the hub that runs has started with an empty store because the one it found was damaged, `mctl hub status`
SHALL say so and where the old file is, until that hub stops. When the hub runs on a store of a newer layout, it SHALL
say that too.

#### Scenario: A damaged store
- **WHEN** the hub was started on a damaged store, and the user runs `mctl hub status`
- **THEN** the output says that the store was replaced and names the file that was kept, and the exit code is 0
