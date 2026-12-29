# Spec Delta

## ADDED Requirements

### Requirement: hub status says when the devices were lost
When the running hub found its file of devices damaged at its start, `mctl hub status` SHALL say so, with the name under
which the old file was kept and that every browser has to sign in again. When the hub could not open the file, the
command SHALL name the file, say that it was not changed and that nobody can sign in, and how to start the hub again.
The exit code SHALL stay what it is without these lines.

#### Scenario: A damaged file
- **WHEN** the hub was started with a `devices.json` that was cut off, and the user runs `mctl hub status`
- **THEN** the output says that the devices were lost and where the old file is, and the exit code is 0

#### Scenario: A file that another program kept
- **WHEN** the hub could not open `devices.json` at its start, and the user runs `mctl hub status`
- **THEN** the output says that the file is as it was and that the hub has to be started again, and the exit code is 0
