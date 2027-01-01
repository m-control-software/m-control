# Spec Delta

## MODIFIED Requirements

### Requirement: A session file says since when, and never how a turn ended
The time of a status SHALL be the one that the file gives for it, and "not known" when that is no time between the
years 2000 and 2100. A session SHALL NOT be `done` from its session file alone: the file does not say how a turn
ended. A new chat in the same process SHALL be the same session when the file names the start time of the
process; without one, the session before SHALL end and a new one SHALL be shown.

#### Scenario: A turn ends
- **WHEN** the file of a working session says `idle`, and the log of the session cannot be read
- **THEN** the session is `idle`, and not `done`

#### Scenario: A new chat in the same terminal
- **WHEN** the file of a session gets another session id and keeps its process and the time of its status
- **THEN** it is the same session with the same id for the clients, and its status has the time that it had

#### Scenario: A new chat, and the file names no start time
- **WHEN** the file of a session without a start time gets another session id
- **THEN** the session before is `ended`, and one new session is shown: never two that live

#### Scenario: A time that is none
- **WHEN** the time of the status in a file is a number far outside of any date
- **THEN** the session is shown without a time, and the other sessions of that read are shown too
