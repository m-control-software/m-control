# Spec Delta

## ADDED Requirements

### Requirement: hub status says when the devices were lost
When the running hub could not read its file of devices at its start, `mctl hub status` SHALL say so, with the name
under which the old file was kept and that every browser has to sign in again. The exit code SHALL stay what it is
without that line.

#### Scenario: A damaged file
- **WHEN** the hub was started with a `devices.json` that cannot be read, and the user runs `mctl hub status`
- **THEN** the output says that the devices were lost and where the old file is, and the exit code is 0
