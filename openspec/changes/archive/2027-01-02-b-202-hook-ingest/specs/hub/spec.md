# Spec Delta

## ADDED Requirements

### Requirement: The local channel hands out the credential of the hooks
Over the channel that only the user's own account can use, a running hub SHALL hand out one credential for hooks,
with its port, and SHALL hand it out in no other way. That credential SHALL have the scope `ingest` alone and the place
`this-machine`, SHALL be valid until that hub stops, and SHALL be in no file. A hub that starts or stops SHALL hand out
none. A hub that does not know the command SHALL answer as for any unknown command.

#### Scenario: A hook asks
- **WHEN** a program asks a running hub for the credential of the hooks, and sends a hook event with it
- **THEN** the event is taken

#### Scenario: After a restart
- **WHEN** the hub is stopped and started, and an event carries the credential from before
- **THEN** the answer is 401

#### Scenario: Another user
- **WHEN** another user of the machine, who is no administrator, asks the channel for the credential of the hooks
- **THEN** that user gets none

#### Scenario: The state folder
- **WHEN** hooks have sent events for a day
- **THEN** no file of the state folder holds that credential or a digest of it

### Requirement: The hub counts the trials of the program for hooks
The answer to `status` on the local channel SHALL have the number of events with the harness `test` that this hub got.
Such an event SHALL do nothing else. A demo hub SHALL NOT have that number.

#### Scenario: A trial
- **WHEN** the program for hooks reports an event with the harness `test`
- **THEN** the number is one more, and no session changes

### Requirement: A hook event leaves nothing on disk
The hub SHALL keep what a hook event says in memory only, and SHALL forget it when it stops. The log SHALL say of hook
events only how many it could not use, with a word from a list, and at most once a minute. It SHALL NOT hold the name
of an event, an id of a session or any other word that was sent.

#### Scenario: An event with an unknown name
- **WHEN** a thousand events with a name that the hub does not know arrive in a minute
- **THEN** the log has one line about them, with a number, and not the name

#### Scenario: A restart
- **WHEN** a session waits only by the word of a hook, and the hub is stopped and started
- **THEN** the session is shown as its files say

### Requirement: A flood of hook events does not stop the hub
The hub SHALL hold at most 100 events that no session belongs to yet, and each for at most 5 seconds. An event beyond
that SHALL be dropped and counted. Events that arrive right after each other SHALL be one change for the clients of
the hub.

#### Scenario: Ten thousand events for sessions that do not exist
- **WHEN** a program with the credential of the hooks sends ten thousand events for ids that no session has
- **THEN** the hub goes on answering its other clients, and a minute later it holds none of them

### Requirement: A demo hub takes no hook event
A demo hub SHALL hand out no credential for hooks, and SHALL answer the command as one that it does not know. No
session of a demo SHALL change by a hook event.

#### Scenario: A hook event for a demo hub
- **WHEN** a program sends a hook event to the port of a demo hub
- **THEN** the answer is 401, and the board of the demo is unchanged

### Requirement: The trial of a version tries a hook event
The trial that the installer runs before it switches to a version SHALL check one made-up hook event against one
made-up session, in memory: without a port, without the channel and without a file.

#### Scenario: A version whose hook events are broken
- **WHEN** the installer tries a version in which a hook event is not taken
- **THEN** the trial fails, and the installed version stays
