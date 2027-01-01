# Spec Delta

## ADDED Requirements

### Requirement: A byte order mark is allowed
`mctl` SHALL read a manifest that starts with a UTF-8 byte order mark like the same manifest without one.

#### Scenario: Saved with a byte order mark
- **WHEN** Windows PowerShell 5.1 or an editor has saved a valid manifest as UTF-8 with a byte order mark
- **THEN** the manifest is accepted, and the tool can be listed and run

#### Scenario: Another fault in a file with the mark
- **WHEN** a manifest starts with a byte order mark and has no `description`
- **THEN** it is not accepted, and the reason names the field, not the mark
