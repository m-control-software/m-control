# Spec Delta

## MODIFIED Requirements

### Requirement: The trial of a version tries the reading of sessions
`--check` SHALL run two reads of made-up session files and of one made-up log that exist only in memory through
everything that a real hub runs for a session, and SHALL fail when a session does not reach a client of this machine
as `hub-api` says, when the session with the log is not `done` after the second read, or when the reader is refused. It
SHALL read no session file, no log and no folder of an agent, look at no process, and start no program.

#### Scenario: A version whose reader is broken
- **WHEN** a version is tried whose reader gives nothing that the contract accepts
- **THEN** `--check` exits with 1, and the installer does not switch to that version

#### Scenario: A version that cannot read the end of a log
- **WHEN** a version is tried whose reader finds no end of a turn in the made-up log
- **THEN** `--check` exits with 1, and the installer does not switch to that version

#### Scenario: A trial next to real sessions
- **WHEN** a version is tried while sessions of Claude Code run on the machine
- **THEN** the trial reads none of them and starts no PowerShell
