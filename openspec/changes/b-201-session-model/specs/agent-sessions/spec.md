# Spec Delta

## ADDED Requirements

### Requirement: The status of a session follows from separate facts
m-control SHALL keep these facts about a session apart: whether its process runs, whether a turn runs, which requests
are open, whether a result is unread, and when it was last read. The shown status SHALL follow from them alone, and
the same facts SHALL always give the same status. Each fact SHALL be able to be "not known", and "not known" SHALL
NOT be treated as "no".

#### Scenario: Working
- **WHEN** the process of a session runs, a turn runs and no request is open
- **THEN** its status is `working`

#### Scenario: Idle
- **WHEN** the process runs, no turn runs, no request is open and no result is unread
- **THEN** its status is `idle`

#### Scenario: Nothing is known about the turn
- **WHEN** the process runs and the source cannot say whether a turn runs
- **THEN** its status is `unknown`

### Requirement: An open request decides the status
A session with at least one open request SHALL have the status `awaiting-permission` when one of them asks for a
permission, and `awaiting-input` otherwise, whatever is known about its turn. A session SHALL hold every open request
by itself, and SHALL say how many are open.

#### Scenario: Waiting for a permission
- **WHEN** a session has one open request for a permission
- **THEN** its status is `awaiting-permission`, since that request is open

#### Scenario: Two requests at once
- **WHEN** a request for a permission and a question are open in one session
- **THEN** its status is `awaiting-permission` and it counts 2 open requests

#### Scenario: One of two is answered
- **WHEN** the permission of that session is answered and the question is still open
- **THEN** its status is `awaiting-input`, it counts 1, and the wait is counted since the question was asked

#### Scenario: A source says that the turn is over and that a request is open
- **WHEN** a reading has both
- **THEN** the session waits: a request is never hidden

#### Scenario: A request of a kind that is not known
- **WHEN** a source says that a session waits, and not for what
- **THEN** its status is `awaiting-input`, marked as not verified

### Requirement: What a source cannot see is not taken for nothing
A source that cannot see requests SHALL NOT make a session `working`. While a turn runs, such a session SHALL be
`unknown`. While none runs, it SHALL be `idle` and marked as not verified.

#### Scenario: A source that sees work and no waits
- **WHEN** a source reports a running turn and cannot see requests
- **THEN** the status is `unknown`

#### Scenario: The same source, no turn
- **WHEN** that source reports that no turn runs
- **THEN** the status is `idle`, marked as not verified

### Requirement: A status says whether it was read or inferred
A status SHALL be marked as not verified when its source infers what it says, and when the process of the session
could not be told from another one with the same PID. The statuses `unknown` and `ended` SHALL NOT be marked so: they
claim nothing that could be inferred.

#### Scenario: The start time could not be compared
- **WHEN** the PID of a session is there and nobody could compare its start time
- **THEN** the session keeps the status of its facts, marked as not verified

#### Scenario: Read from a registry, with the start time
- **WHEN** a source reads the status and the start time matches
- **THEN** the status is marked as verified

### Requirement: A session is a process, by PID and start time
m-control SHALL take two readings for the same session when they name the same agent, the same profile, the same PID
and the same start time of that process. A session whose process is gone, or whose PID belongs to a process with
another start time, SHALL be `ended`, whatever its source still says about it, and none of its requests SHALL count.
A process list that could not be read SHALL NOT end a session.

#### Scenario: Killed
- **WHEN** the file of a session still says that it works and its process is gone
- **THEN** its status is `ended`

#### Scenario: A reused PID
- **WHEN** the file of a session says that it waits, and its PID now belongs to a process with another start time
- **THEN** its status is `ended`, and no request of it is open

#### Scenario: A new session with an old PID
- **WHEN** a later session runs with the PID of a session that has ended
- **THEN** it is another session, with another id

#### Scenario: An ended session is read again
- **WHEN** a source still lists a session whose process was reported as gone
- **THEN** it stays `ended`

#### Scenario: The process list fails
- **WHEN** the processes cannot be listed
- **THEN** no session is `ended` because of that

### Requirement: A session without a start time or without a process still has an identity
A session whose start time is not known SHALL be named by its agent, its profile, its PID and the agent's own id of the
session, and every status of it SHALL be marked as not verified. A session without a process SHALL be named by its
agent, its profile and the agent's own id. What has none of these SHALL NOT become a session, and its source SHALL
count as failed for that read.

#### Scenario: No process
- **WHEN** a source reports a session without a PID
- **THEN** the session is never `ended` because a process is missing: it ends when its source says so

#### Scenario: Nothing to name it by
- **WHEN** a reading has no PID and no id of the agent
- **THEN** no session comes of it, and the read counts as failed

### Requirement: The id of a session survives a restart of the hub
The id that clients get for a session SHALL be the same for as long as that session lives, also after a restart of the
hub, and SHALL NOT be given to another session. It SHALL be a UUID from which no PID, time, path or name can be read.
The hub SHALL NOT need stored data for it.

#### Scenario: After a restart
- **WHEN** the hub is started again while a session runs
- **THEN** the session has the id that it had before

#### Scenario: Two hubs
- **WHEN** two hubs with different `hubId` see the same process
- **THEN** each gives it another id

### Requirement: A helper of an agent is part of its session
Work that an agent hands to a helper inside one session SHALL NOT be a session of its own. While a helper works, the
session SHALL count as having a running turn, and a request of a helper SHALL count as a request of the session.

#### Scenario: A subagent works
- **WHEN** a session waits for a helper that works
- **THEN** there is one session, with the status `working`

### Requirement: A result is unread only when the turn was seen to end
A session SHALL have the status `done` when m-control saw its turn run and then saw it over, with no request open and
without a failure. It SHALL be marked as not verified unless the source says that the turn came to its end by itself.
The result SHALL count as read when the next turn starts, when the session ends, or when the hub is told that it was
read. A turn that was over when the session was first seen SHALL leave nothing unread.

#### Scenario: A turn finishes while the hub looks
- **WHEN** a session was `working` and its next reading says that no turn runs
- **THEN** its status is `done`

#### Scenario: The hub starts
- **WHEN** the hub first sees a session and no turn runs in it
- **THEN** its status is `idle`

#### Scenario: The next message
- **WHEN** a turn starts in a session that is `done`
- **THEN** its status is `working`, and after that turn it is `done` again

#### Scenario: A wait that was answered with a no
- **WHEN** a session waited for a permission and its next reading says that no turn runs
- **THEN** its status is `idle`

### Requirement: A failed turn is told apart from a finished one
A session whose source says that its last turn ended in a failure, with no turn running and no request open, SHALL
have the status `failed`.

#### Scenario: A turn fails
- **WHEN** a source reports that the turn of a session failed
- **THEN** its status is `failed`, and not `done` or `idle`

### Requirement: One reading decides the status of a session
When several sources report the same session, the status SHALL come from one of their readings: a verified one before
an inferred one, and among those the one that was read last. The session SHALL name that source. A reading that is too
old SHALL NOT decide, and one that cannot tell the status SHALL decide only when no other one can. A process that
any current reading reports as gone or replaced SHALL end the session.

#### Scenario: A log and a registry disagree
- **WHEN** a log lets a session look idle and a registry says that it waits
- **THEN** the session waits, and names the registry as its source

#### Scenario: One source sees nothing and another one sees a wait
- **WHEN** a verified reading cannot say whether a turn runs, and a log shows an open request
- **THEN** the session waits, marked as not verified, and names the log as its source

#### Scenario: Only the inferred one is current
- **WHEN** the reading of the registry is too old and the one from the log is not
- **THEN** the status comes from the log, marked as not verified

### Requirement: A failed read keeps the last status and marks it old
A read that fails SHALL NOT change the status of a session, its open requests or the time of its last reading. When the
last good reading of a session is older than its source allows, the session SHALL be `stale`, with the status of that
reading as its last status and the time of that reading. The next good reading SHALL bring it back. A failed read
SHALL NOT end a session and SHALL NOT make it idle.

#### Scenario: One failed read
- **WHEN** a session waits and the next read of its source fails
- **THEN** it still waits, and its reading has the time of the last good one

#### Scenario: No good reading for too long
- **WHEN** no read of that source works for longer than the source allows
- **THEN** the session is `stale`, and its last status is `awaiting-permission`

#### Scenario: The source works again
- **WHEN** a read works again and the session is working
- **THEN** its status is `working`

### Requirement: Each source has its own time limit, and one does not stop another
Every source SHALL be read by itself, with a time limit of its own that it declares. A read that throws, gives
something that is no reading, or does not answer within its limit SHALL count as failed, for that source alone. The
other sources SHALL be read as before. An answer that comes after the limit SHALL be dropped. No second read of a
source SHALL start while one is still open. The fault SHALL be reported to the hub, and SHALL NOT be hidden.

#### Scenario: One source hangs
- **WHEN** one of two sources never answers
- **THEN** it counts as failed after its limit, and the sessions of the other one change as before

#### Scenario: A late answer
- **WHEN** a source answers after its limit, with sessions
- **THEN** nothing of that answer is used

#### Scenario: One source throws
- **WHEN** a source throws on every read
- **THEN** the other source is still read, and the fault is reported each time it changes the state of the source

### Requirement: A source has a state that can be told
m-control SHALL know for every source whether it works, has nothing set up, or has failed, and since when. A source
whose agent is not set up on the machine SHALL NOT count as failed. The state SHALL give a reason as one of a fixed
list of words, and never the text of an error.

#### Scenario: Not set up
- **WHEN** the folder of an agent does not exist
- **THEN** its source is "not set up", and not "failed"

#### Scenario: Failed since
- **WHEN** a source fails three times in a row
- **THEN** its state is "failed" since the first of the three

#### Scenario: A session disappears from a complete list
- **WHEN** a source that lists every running session works and does not list a session any more
- **THEN** that session is `ended`
