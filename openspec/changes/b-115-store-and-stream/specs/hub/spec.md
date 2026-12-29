# Spec Delta

## ADDED Requirements

### Requirement: A stop ends every stream
On a stop, the hub SHALL close every event stream with the code 1001 before it finishes its requests, and SHALL
cut a stream whose client does not answer. Streams SHALL NOT make a stop take longer than its 5 seconds.

#### Scenario: Open dashboards
- **WHEN** three clients have a stream, one of them does not answer any more, and the hub is stopped
- **THEN** the two that answer see the code 1001, and the hub ends within its limit with exit code 0

### Requirement: Every start of the hub begins a new history of changes
The hub SHALL keep the changes that it sends on its streams in memory only. After a restart, no cursor from
before SHALL be good, and every client SHALL get a snapshot.

#### Scenario: A restart
- **WHEN** the hub is stopped and started while a dashboard is open
- **THEN** the dashboard gets a snapshot when it connects again, and no file of the state folder holds a change or a
  cursor

### Requirement: The hub keeps what must survive a restart in one store
The hub SHALL keep its lasting data in the file `hub.db` in its state folder, and SHALL find it again after a
restart, after a crash and after the computer was turned off. The installed hub and the hub of a checkout SHALL each
have their own. The store SHALL NOT hold a title or a branch of a session, the body of a request, a credential or a
one-time code. After a clean stop no program SHALL be needed to make the file whole, and the state folder SHALL be free
to be moved or deleted.

#### Scenario: After a restart
- **WHEN** a browser signs in, and the hub is stopped and started
- **THEN** the record of that sign-in is still in the audit

#### Scenario: Killed while it writes
- **WHEN** the process of the hub is killed while it writes to the store, and the hub is started again
- **THEN** it starts, and every record is either there in full or not at all

#### Scenario: After a stop
- **WHEN** the hub has stopped
- **THEN** the state folder can be deleted, on Windows too

### Requirement: A newer hub changes the store in one step
When a hub finds a store with an older layout, it SHALL first make a copy of it in `backups/` in the state
folder, and then change the layout so that either the whole change happens or none of it. When the change fails, the
store SHALL be as it was, the hub SHALL NOT start, and it SHALL say why and that nothing was changed. The hub SHALL keep
the two newest copies.

#### Scenario: A migration
- **WHEN** a hub with a newer layout is started on a store with records of an older one
- **THEN** it runs, the records are there, and a copy from before is in `backups/`

#### Scenario: A migration that fails
- **WHEN** a change of the layout fails in its middle
- **THEN** the hub does not start and says so, and the hub of the older version starts on that store as before

### Requirement: An older hub uses a newer store when it can
A store SHALL say whether a hub of an older layout can still use it. When it can, an older hub SHALL run on it
and SHALL keep what the newer hub wrote. When it cannot, the older hub SHALL NOT start, SHALL change nothing, and SHALL
name the two ways on: back to the newer version, or the copy from before the change.

#### Scenario: A rollback after the newer version added a table
- **WHEN** a newer hub has added to the layout and written records, and the older hub is started on that store
- **THEN** it runs, and the newer hub finds its records again later

#### Scenario: A rollback after the newer version took something away
- **WHEN** the store says that older hubs cannot use it, and an older hub is started
- **THEN** it does not start, the store is unchanged, and the message names both ways on

### Requirement: A damaged store does not stop the hub
When the store is damaged or is no store at all, the hub SHALL keep that file under another name, start with an
empty store, and say so in its log. The hub SHALL check the store at every start, also for damage that reading alone
does not show. A store that cannot be opened for another reason, such as a file that another program holds or a full
disk, SHALL NOT be treated as damaged: the hub SHALL NOT start then, and SHALL leave the file as it is.

#### Scenario: A file that is no store
- **WHEN** `hub.db` holds something else, and the hub is started
- **THEN** the hub runs with an empty store, and the old file is next to it under another name

#### Scenario: A file that another program holds
- **WHEN** another program keeps the store locked, and the hub is started
- **THEN** the hub does not start and says why, and the store is unchanged

### Requirement: The trial of a version tries the store without a file
The trial of a hub before a switch (`--check`) SHALL make a store in memory with every change of the layout from
the first one, and SHALL write and read through every part of the hub that uses the store. It SHALL fail when that
fails. It SHALL NOT open, read or change the store of the state folder or any other file.

#### Scenario: A version whose layout cannot be built
- **WHEN** a version has a change of the layout that fails on an empty store, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

#### Scenario: Next to a hub that runs
- **WHEN** the trial runs while a hub of another version uses the store
- **THEN** no file in the state folder was opened or changed by the trial

### Requirement: The hub records which device was added and removed
The hub SHALL keep an audit in its store. For every device that is added or removed it SHALL write one record,
with the time, the id of the device, its kind, its place and its scopes. A record SHALL NOT hold a credential, a
one-time code or anything made from one. The hub SHALL keep a record for one year.

#### Scenario: A sign-in
- **WHEN** a browser trades a one-time code for a credential
- **THEN** the audit has one record for the new device, and neither the code nor the credential is in the store

### Requirement: Every action that ran is in the audit once
For every action that the hub runs it SHALL write one record to the audit: the time, the device that sent it,
the name of the action, its idempotency key and its outcome. A request that is sent again SHALL add no record, and a
request that was refused before it ran SHALL add none. The outcome of an action that did not finish SHALL stay open. A
record SHALL NOT hold the body of the request, a title, a branch or any other content.

#### Scenario: The same action twice
- **WHEN** the same action is sent twice with the same key
- **THEN** the audit has one record for it, with the id of the device

#### Scenario: A body with content
- **WHEN** an action whose body holds a text has run
- **THEN** that text is in no file of the state folder
