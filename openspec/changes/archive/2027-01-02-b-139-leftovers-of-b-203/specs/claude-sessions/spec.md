## ADDED Requirements

### Requirement: A file that hangs leaves the other sessions readable
m-control SHALL wait at most one second for one session file or log. One that has not answered by then SHALL count as
one that cannot be read, and SHALL NOT be asked again before it has answered. It SHALL NOT count as open for the rule
that one file is open at a time. While two files hang, whichever profiles they belong to, no other one SHALL be opened.

#### Scenario: A session file that hangs
- **WHEN** the file of one session never answers, and another session begins to wait for a permission
- **THEN** the second session is `awaiting-permission` with a new reading, and only the first one gets old

#### Scenario: A log that hangs
- **WHEN** the log of one session never answers
- **THEN** that session is shown as its session file says, and the other sessions with what their logs say

#### Scenario: A file that answers again
- **WHEN** a file that hung for a minute answers
- **THEN** its session is read again within two seconds

#### Scenario: Many files that hang
- **WHEN** no file of a config folder answers
- **THEN** two reads of a file are open at the most, and its sessions get old

## MODIFIED Requirements

### Requirement: Of two logs with one name, the one that changed last counts
Of two logs with the name of one session, m-control SHALL take the one that changed last. When a session did something
and its log did not change, it SHALL look for a newer one for five seconds. It SHALL look through the folders for that at
most 12 times in a minute for one session. Only in the second after a dialog has opened SHALL it look whatever that
number is.

#### Scenario: Two logs with one name
- **WHEN** a copy of a log lies in another folder and is newer than the log itself, and the session then finishes a turn
- **THEN** the session is `done`, from the log that Claude Code goes on with

#### Scenario: A session that changes all the time
- **WHEN** the status of a session changes every second for a minute, and nothing is written to its log
- **THEN** the folders are looked through 12 times in that minute

#### Scenario: A dialog after many changes
- **WHEN** the folders were looked through 12 times in this minute, and a dialog opens whose turn is in another log
- **THEN** that log is found in the read that finds the dialog
