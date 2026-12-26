# Spec Delta

## MODIFIED Requirements

### Requirement: A root that does not exist is empty
`mctl` SHALL treat a root that does not exist as one without tools. It SHALL skip a root that is not a directory
in the same way, but with a warning on standard error that names it. Neither SHALL end the command.

#### Scenario: One of two roots is gone
- **WHEN** two roots are set and the first does not exist
- **THEN** the tools of the second are found

#### Scenario: A root is a file
- **WHEN** two roots are set and the first is the path of a file
- **THEN** the tools of the second can be listed and run
- **AND** a warning on standard error names the first

#### Scenario: The only root is a file
- **WHEN** the user runs `mctl list` and the only root is the path of a file
- **THEN** the warning names it, no tool is listed, and the exit code is 0
