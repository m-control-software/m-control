# Spec Delta

## ADDED Requirements

### Requirement: A hook event belongs to the session with the same id of the agent
m-control SHALL take a hook event for the session of the same agent whose own id, as its source read it, is the one in
the event, in whatever profile. When two processes have one chat, it SHALL count for both. An event that no session belongs to SHALL wait for one for at most 5 seconds and SHALL
then be dropped. A hook event SHALL NOT make a session, and SHALL NOT change one that has ended.

#### Scenario: The files are a moment behind
- **WHEN** an event arrives for a session that its source reads for the first time a second later
- **THEN** the event counts for that session, from the moment in which it arrived

#### Scenario: Nobody has that session
- **WHEN** an event names an id that no source reads within 5 seconds
- **THEN** no tile appears, and the event is gone

#### Scenario: A new chat in the same terminal
- **WHEN** a session has got a new id of the agent, and an event with the old id arrives
- **THEN** the session does not change

### Requirement: A hook names the kind of a wait that the files show
When the source of a session reports an open request whose kind it does not know, or something open that can be a menu
of the user, and a hook event since then says that the agent asks for a permission or for an answer, the session SHALL
wait with that kind, also when the dialog would count as a menu without the event.

#### Scenario: A dialog in an idle session is a question
- **WHEN** a session was `idle`, its next reading reports an open dialog, and a hook says that the agent asks for an
  answer
- **THEN** its status is `awaiting-input`, and not `idle`

#### Scenario: A wait of an unknown kind is a permission
- **WHEN** the source says that a session waits and not for what, and a hook says that the agent asks for a permission
- **THEN** its status is `awaiting-permission`

#### Scenario: The event came first
- **WHEN** a hook says that the agent asks for a permission, and the next reading reports a dialog that opened within 2
  seconds of the event
- **THEN** its status is `awaiting-permission`, since the earlier of the two

#### Scenario: The name stays
- **WHEN** a hook has named an open dialog, and the same dialog is there in the next readings
- **THEN** the session keeps waiting with that kind until the dialog is closed

### Requirement: A hook adds a wait that the files do not show
When a hook event says that somebody is waited for, for a permission or for an answer, and the source of the session
reports no open request, the session SHALL wait with that kind, marked as not verified, since the event arrived. An
event that says only that the agent asks, and that can also come when nobody is there to answer, SHALL make no wait.

#### Scenario: A turn that the files call busy
- **WHEN** the files of a session say that a turn runs and that nothing is open, and a hook says that a permission is
  waited for
- **THEN** its status is `awaiting-permission`, marked as not verified

#### Scenario: The agent asks, and nobody can answer
- **WHEN** the files of a session say that a turn runs and that nothing is open, and a hook says that the agent asks for
  a permission, and not that somebody is waited for
- **THEN** the session is `working`

### Requirement: A hook never takes a wait away
No hook event SHALL close or change a request that the source of a session reports, apart from naming its kind. No
hook event SHALL end a session, say that a turn runs, is over or has failed, or make a result unread.

#### Scenario: The files show a permission, and a hook says that the turn stopped
- **WHEN** the source reports an open request for a permission, and a hook event says that the turn has ended
- **THEN** the session still waits for the permission

#### Scenario: A hook says that the agent has finished
- **WHEN** the files of a session say that a turn runs, and a hook event says that the turn has ended
- **THEN** the session is `working` until its files say otherwise

#### Scenario: A made-up event
- **WHEN** a program with the credential of the hooks sends every event that there is, for a session that waits by its
  files
- **THEN** the session waits, with the kind that the files gave it or the one that an event named

### Requirement: A wait that only a hook reported ends with the next news of its session
A wait that a session has by the word of a hook alone SHALL end when a request that its files showed is closed, when a
reading is about a moment after the event arrived or differs from an earlier one that had begun after it, in its turn, its
requests or its time, and when the session ends. Without a time, the first reading that differs SHALL count.

#### Scenario: The permission is given and the files move
- **WHEN** a session waits by a hook alone, and a later reading says that its status has changed since
- **THEN** the wait is over, and the status is what the files give

#### Scenario: A wait that nobody has read
- **WHEN** an event makes a session wait by its word alone, and the hub has never read the request that it is about, such
  as when every read failed for as long as that was open, or when a program of the user made the event up
- **THEN** the session waits, marked as not verified, until its source says something new, which can be at the next prompt

#### Scenario: Answered in the moment of the event
- **WHEN** the files show an open request, an event about it arrives, and the next reading says that the request was
  closed a moment before the event arrived
- **THEN** the session does not wait

#### Scenario: The clock of the day is set back
- **WHEN** a session waits by a hook alone, the clock is set back by an hour, and two later readings differ
- **THEN** the wait is over

#### Scenario: A turn began and asked between two readings
- **WHEN** an event arrives for a session that was idle in the last reading, and the next reading says that a turn has
  run since a moment before the event
- **THEN** the session waits, because that is no news after the event

#### Scenario: The files showed the same wait a moment later
- **WHEN** a hook reports a request, and half a second later the files report an open request too
- **THEN** the session waits without a gap, and the request is the one of the files

### Requirement: An event about a closed request makes no wait
For 5 seconds after the hub has read that a wait of a session is closed, a hook event SHALL NOT add a wait to that
session. That is the time limit of a hook of m-control, after which its agent ends it, so later no event about the closed
request can come. A menu of the user SHALL NOT count as such a wait. A request that the files show SHALL be shown.

#### Scenario: The notification comes after the answer was read
- **WHEN** the files showed a request, the hub reads that it is closed, and within 5 seconds a hook event says that
  somebody is waited for
- **THEN** the session is shown as its files say, also when its turn is over

#### Scenario: Two requests are open at once
- **WHEN** the first of two requests is answered, its files show the second one 109 ms later, and the event about the
  first one arrives
- **THEN** the session waits without a gap, until the second one is closed

#### Scenario: A prompt right behind the first one
- **WHEN** a second request begins as soon as the first one is closed, the files miss it, and its event comes 6 seconds
  later
- **THEN** the session waits, marked as not verified

### Requirement: The time of a hook event is that of its arrival
The hub SHALL count the time of an event from when it arrived, and SHALL NOT take a time from the event.

#### Scenario: The time of a wait
- **WHEN** a session waits by a hook alone
- **THEN** it waits since the moment in which the hub got the event

### Requirement: No hook event ends a wait
No hook event SHALL end a wait, also none that only a hook reported: what it is about can be another request of the same
session, such as one of a helper.

#### Scenario: A call is denied while a helper asks
- **WHEN** a session waits by a hook alone, and then a hook event says that a call was denied
- **THEN** the session still waits

#### Scenario: The chat stops after its helper has asked
- **WHEN** a session waits by a hook alone, and then a hook event says that the turn of the chat has ended
- **THEN** the session still waits

### Requirement: A status that a hook decided says so
A session whose kind of wait, or whose wait, comes from a hook event SHALL have the status source `hooks`. A kind that
a hook named for a request of the files SHALL be as verified as that request is. A wait by a hook alone SHALL be marked
as not verified.

#### Scenario: On the tile
- **WHEN** a session waits by the word of a hook alone
- **THEN** its tile says that it probably waits

### Requirement: The rules for hook events are the same for every source
What a hook event may do to a session SHALL depend on no agent: each agent gives only the lists of its events that say
"asks for a permission" or "asks for an answer", and those of them that say that somebody is waited for. An event that is
on no list SHALL change nothing.

#### Scenario: An event that no list has
- **WHEN** an event of a known harness has a name that is on none of its lists
- **THEN** no session changes, and the event is counted as not used
