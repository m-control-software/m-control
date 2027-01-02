# agent-sessions Specification

## Purpose

What m-control concludes about a session of an AI agent from what can be read about it: which status it shows and how
far that can be trusted, who the session is, when it has ended, and what a source that fails does to it. The shape that a
client gets is in `hub-api`. What is read of Claude Code is in
`claude-sessions`.

## Requirements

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
by itself, and SHALL know how many are open.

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

### Requirement: A dialog is a wait only when it stopped a turn
When a source reports that something is open in a session which can be a menu of the user, the session SHALL wait,
marked as not verified, when a turn was running by the last reading that could say. Otherwise, and when the session is seen for the
first time, it SHALL be `idle`, marked as not verified, and SHALL NOT count as waiting or as having an unread result.

#### Scenario: A dialog during a turn
- **WHEN** a session was `working` and its next reading reports an open dialog
- **THEN** its status is `awaiting-input`, marked as not verified

#### Scenario: A menu in an idle session
- **WHEN** a session was `idle` and its next reading reports an open dialog
- **THEN** its status is `idle`, marked as not verified

### Requirement: A source that cannot see requests never looks calm
A session whose source cannot see requests SHALL be `unknown` while a turn runs and while none runs. It SHALL NOT be
`working` or `idle`.

#### Scenario: A source that sees work and no waits
- **WHEN** a source reports a running turn and cannot see requests
- **THEN** the status is `unknown`

#### Scenario: The same source, no turn
- **WHEN** that source reports that no turn runs
- **THEN** the status is `unknown`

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

### Requirement: Only a process that is gone, or the word of its source, ends a session
A session SHALL be `ended` when its process is gone, when its PID belongs to a process with another start time, or
when its source says that it is over. None of its requests SHALL count then, whatever its source still says. Nothing
else SHALL end a session: not a process list that could not be read, not a session that is missing from the list of
its source, and not an agent whose folder is not there. An ended session SHALL stay ended.

#### Scenario: Killed
- **WHEN** the file of a session still says that it works and its process is gone
- **THEN** its status is `ended`

#### Scenario: A reused PID
- **WHEN** the file of a session says that it waits, and its PID now belongs to a process with another start time
- **THEN** its status is `ended`, and no request of it is open

#### Scenario: Missing for one read
- **WHEN** a waiting session is not in the list of its source for one read, its process runs, and it is back in the next
- **THEN** it waits all the time, and its reading has the time of the last good one in between

#### Scenario: Missing, and the process is gone
- **WHEN** a session is not in the list any more and its process is gone
- **THEN** its status is `ended`

#### Scenario: A session without a process
- **WHEN** a source that knows no process says that a session is over
- **THEN** its status is `ended`

#### Scenario: The process list fails
- **WHEN** the processes cannot be listed
- **THEN** no session is `ended` because of that

### Requirement: What is over before it was seen is not shown
A session whose process is gone or replaced when m-control first sees it SHALL NOT be shown. An ended session that
the hub has stopped showing SHALL NOT come back while its source still lists it, also when it is missing from the list
for a few reads.

#### Scenario: Files that killed sessions left behind
- **WHEN** the hub starts and finds three files of sessions whose processes are gone
- **THEN** it shows none of them

#### Scenario: Dismissed, and the file is still there
- **WHEN** the hub stops showing an ended session and the next read still finds its file
- **THEN** the session is not shown again

#### Scenario: Dismissed, and the file is missing for one read
- **WHEN** its file is not in the list for one read and is back in the next
- **THEN** the session is not shown again

### Requirement: A session is named by what tells it from every other one
m-control SHALL take two readings for the same session when they name the same agent, the same profile, the same PID
and the same start time of that process, and, for a source in which one process can hold several sessions, the same
id that the agent gives the session. A later session with the PID of an earlier one SHALL be another session.

#### Scenario: A new session with an old PID
- **WHEN** a later session runs with the PID of a session that has ended
- **THEN** it is another session, with another id

#### Scenario: Two chats in one process
- **WHEN** a source in which a process can hold several sessions reports two of them with one PID, and one waits
- **THEN** there are two sessions, and one of them waits

### Requirement: A reading that lacks a part still belongs to its session
A reading that lacks a part which is known for a session of the same source and PID SHALL be a reading of that
session, marked as not verified. A reading that contradicts a part SHALL be another session.

#### Scenario: The start time is missing in one read
- **WHEN** a waiting session is read once without its start time
- **THEN** it is the same session, it still waits, and that reading is marked as not verified

### Requirement: A session without a start time or without a process still has an identity
A session whose start time is not known SHALL be named by its agent, its profile, its PID and the agent's own id of the
session when there is one, and every status of it SHALL be marked as not verified. A session without a process SHALL
be named by its agent, its profile and the agent's own id.

#### Scenario: No process
- **WHEN** a source reports a session without a PID
- **THEN** the session is never `ended` because a process is missing

### Requirement: One entry that cannot be read costs only itself
When a source lists a session and cannot read or name it, the other sessions of that read SHALL count as read. A
session that was read before SHALL keep what it showed and get no new reading. One that was never read SHALL be
`unknown` when the source has its PID, and SHALL NOT be shown otherwise. The fault SHALL be reported.

#### Scenario: A broken file next to a waiting session
- **WHEN** one session waits and the file of another one cannot be read
- **THEN** the first still waits with a new reading, and the second is `unknown`

#### Scenario: A file breaks later
- **WHEN** the file of a working session cannot be read in one read
- **THEN** it is still `working`, with the time of its last good reading

### Requirement: The id of a session survives a restart of the hub
The id that clients get for a session SHALL be the same for as long as that session lives, and SHALL NOT be given to
another session, also when the first one has ended. It SHALL be a UUID from which no PID, time, path or name can be read. It SHALL be the same after a
restart of the hub when the hub knows the same about the session as at its first look, and the hub SHALL NOT need
stored data for it.

#### Scenario: After a restart
- **WHEN** the hub is started again while a session with a known start time runs
- **THEN** the session has the id that it had before

#### Scenario: Nothing told two sessions apart at first
- **WHEN** a session was first seen with a PID alone and has ended, and the next one with that PID is read without a start
  time after an entry that had it
- **THEN** there are two sessions with two ids, and the second one has the id of its start time

#### Scenario: Two hubs
- **WHEN** two hubs with different `hubId` see the same process
- **THEN** each gives it another id

### Requirement: A helper of an agent is part of its session
Work that an agent hands to a helper inside one session SHALL NOT be a session of its own. While a helper works, the
session SHALL count as having a running turn, and a request of a helper SHALL count as a request of the session.

#### Scenario: A subagent works
- **WHEN** a session waits for a helper that works
- **THEN** there is one session, with the status `working`

### Requirement: A result is unread only when a source says that the turn finished
A session SHALL have the status `done` when no turn runs, no request is open, and its source says that the last turn
came to its end by itself, from the reading in which that became so. The result SHALL count as read when the next turn
starts and when the session ends. A turn that was over when the session was first seen SHALL leave nothing unread. A
source that never said how the turn ended SHALL give `idle`.

#### Scenario: A turn finishes while the hub looks
- **WHEN** a session was `working`, and its next reading says that no turn runs and that the agent finished
- **THEN** its status is `done`

#### Scenario: The source cannot say how it ended
- **WHEN** a session was `working`, and its next reading says only that no turn runs
- **THEN** its status is `idle`

#### Scenario: The source cannot say it any more
- **WHEN** a session is `done`, and its next reading says that no turn runs and not how the last one ended
- **THEN** its status is still `done`

#### Scenario: The turn was stopped
- **WHEN** the source says that the last turn did not come to its end by itself
- **THEN** its status is `idle`

#### Scenario: A permission is given and the turn ends before the next read
- **WHEN** a session waited, and its next reading says that no turn runs and that the agent finished
- **THEN** its status is `done`

#### Scenario: The hub starts
- **WHEN** the hub first sees a session in which the agent finished a turn
- **THEN** its status is `idle`

#### Scenario: The next message
- **WHEN** a turn starts in a session that is `done`
- **THEN** its status is `working`

### Requirement: A failed turn is told apart from a finished one
A session whose source says that its last turn ended in a failure, with no turn running and no request open, SHALL
have the status `failed`.

#### Scenario: A turn fails
- **WHEN** a source reports that the turn of a session failed
- **THEN** its status is `failed`, and not `done` or `idle`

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

### Requirement: A clock that is changed does not keep a reading fresh
How old a reading is SHALL NOT depend on the clock of the day alone. A reading SHALL count as old when the clock of
the day or the time that has really passed says so, and when its time lies in the future.

#### Scenario: The clock is set back
- **WHEN** the clock is set back by half an hour and the source then stops answering
- **THEN** its sessions are `stale` after the time that the source allows, and not half an hour later

#### Scenario: The machine slept
- **WHEN** the machine sleeps for an hour and no read has worked since
- **THEN** the sessions are `stale` when it wakes

### Requirement: Each source has its own time limit, and one does not stop another
Every source SHALL be read by itself, with a time limit of its own that it declares. A read that throws, cannot read
its list, or does not answer within its limit SHALL count as failed, for that source alone. The other sources SHALL be
read as before. An answer that comes after the limit SHALL be dropped. No second read of a source SHALL start while one
is still open. The fault SHALL be reported to the hub, and SHALL NOT be hidden.

#### Scenario: One source hangs
- **WHEN** one of two sources never answers
- **THEN** it counts as failed after its limit, and the sessions of the other one change as before

#### Scenario: A late answer
- **WHEN** a source answers after its limit, with sessions
- **THEN** nothing of that answer is used

#### Scenario: One source throws
- **WHEN** a source throws on every read
- **THEN** the other source is still read, and the fault is reported each time it changes the state of the source

### Requirement: What goes wrong with an answer stays with its source
An error while an answer is taken, or while a fault is reported, SHALL count as a failure of that source and SHALL NOT
reach the hub. An answer with more than 1000 sessions and requests SHALL count as failed, and nothing of it SHALL be
used.

#### Scenario: A huge answer
- **WHEN** a source gives 200,000 sessions
- **THEN** it counts as failed, its sessions keep what they showed, and the other source is read as before

#### Scenario: A fault cannot be reported
- **WHEN** the function that takes the faults throws
- **THEN** the source of the fault counts as failed, and every source is still read

### Requirement: A source does not hold what the others need
The time limit protects the other sources only from a source that waits. So a source SHALL NOT have more than one file
read open at a time, and SHALL read what can block, such as a foreign database or a path that is not on a local disk,
in a process of its own, which SHALL be ended at the limit.

#### Scenario: A folder on a share that hangs
- **WHEN** the folder of one agent is on a share that does not answer
- **THEN** the files of the other sources are still read, and that source counts as failed after its limit

### Requirement: A source has a state that can be told
m-control SHALL know for every source whether it works, has nothing set up, or has failed, and since when. A source
whose agent is not set up on the machine SHALL NOT count as failed. The state SHALL give a reason as one of a fixed
list of words, and never the text of an error. There SHALL be one source for one agent and profile.

#### Scenario: Not set up
- **WHEN** the folder of an agent does not exist
- **THEN** its source is "not set up", and not "failed"

#### Scenario: Failed since
- **WHEN** a source fails three times in a row
- **THEN** its state is "failed" since the first of the three

#### Scenario: A second source for the same agent and profile
- **WHEN** two sources are given for one agent and one profile
- **THEN** the second is refused, with an error that says so

### Requirement: A source declares its times
A source SHALL be refused when it does not say how often it is read, its time limit and for how long a reading is
fresh, and when the last is not longer than the other two together.

#### Scenario: Readings that get old between two reads
- **WHEN** a source is read every 2 s with a limit of 5 s, and calls a reading fresh for 7 s
- **THEN** it is refused, with an error that says so

### Requirement: Whoever runs the sources hears when a read has ended
m-control SHALL tell whoever runs the sources after every read of a source that has ended: one that was taken, one
that failed, and one that passed its limit. It SHALL tell nothing else with it: what the sessions are then is asked for
as before. When the one who is told throws, that SHALL count as a failure of that source, and every source SHALL
still be read. The sources SHALL still be read by their timers alone, and no second read of a source SHALL start
while one is open.

#### Scenario: A status changes
- **WHEN** a read finds that a working session waits
- **THEN** whoever runs the sources is told once, right after that read, and finds the session waiting when it asks

#### Scenario: A read fails
- **WHEN** a read of a source throws
- **THEN** whoever runs the sources is told once, and the sessions are as they were

#### Scenario: The one who is told throws
- **WHEN** the function that is told throws
- **THEN** that source counts as failed, the hub does not end, and the next read is started by the timer as before

### Requirement: A profile is one config folder of an agent
m-control SHALL read each profile of an agent as a source of its own, and the sessions of two profiles SHALL be
separate sessions. Without profiles in the config, an agent SHALL have one profile, whose folder the spec of its
reader names.

#### Scenario: Two profiles of one agent
- **WHEN** a session runs in each of two profiles of one agent
- **THEN** there are two sessions, each with the label of its profile

#### Scenario: One profile fails
- **WHEN** the folder of one profile cannot be read for a minute
- **THEN** the sessions of the other profile are read as before, and those of the first get old

### Requirement: A profile is named by its folder, and never by its label
What names a profile in the id of a session SHALL follow from its folder alone. So a label that is changed, given or
taken away SHALL change no id, and neither SHALL another profile that is added or removed. The usual folder of an
agent, and the one folder of a config without profiles, SHALL be named as before profiles existed. A folder that is named by another path SHALL be another
profile. No path SHALL be readable from an id.

#### Scenario: A new label
- **WHEN** the label of a profile is changed and the hub is started again while a session with a known start time runs
- **THEN** the session has the id that it had before, and the new label

#### Scenario: A profile more
- **WHEN** a second profile is added to the config and the hub is started again
- **THEN** every session of the first profile has the id that it had before

#### Scenario: The usual folder, before and after
- **WHEN** a session of the usual folder runs, and the user writes the first list of profiles and starts the hub again
- **THEN** the session has the id that it had before

#### Scenario: A folder that moved
- **WHEN** the path of a profile is changed in the config
- **THEN** its sessions have other ids than before

### Requirement: A session carries the label of its profile
A session SHALL have the label of its profile as the config gives it, and none when the profile has none. The label
SHALL be passed on and never read: no status, no id and no order SHALL depend on it.

#### Scenario: No label
- **WHEN** a profile has no label
- **THEN** its sessions have none, and are read as every other session

### Requirement: A source can give the conversation of a session
A source MAY be able to give a part of the conversation of a session that it holds. Whoever runs the sources SHALL find
the source of a session by the id that clients have, also for a session that has ended and is still told. A source
SHALL answer with entries of the contract or with one word of a fixed list, and SHALL NOT throw. Asking for a
conversation SHALL change nothing about a session, its status or its readings.

#### Scenario: A source without conversations
- **WHEN** the conversation of a session is asked for whose source cannot give one
- **THEN** the answer is that there is none for this kind of session

#### Scenario: A session that has ended
- **WHEN** the conversation of a session is asked for a minute after its process has gone
- **THEN** its source is found, and the conversation is read

#### Scenario: A reader that throws
- **WHEN** the reader of a source throws while a conversation is read
- **THEN** the answer is that it could not be read this time, and the error is handed to the function for faults and to
  nobody else

#### Scenario: A session that is read while its conversation is asked for
- **WHEN** a conversation is asked for a hundred times while its session goes from working to done
- **THEN** the session has the same statuses, at the same times, as without those requests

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
