# Spec Delta

## ADDED Requirements

### Requirement: The hub keeps what must survive a restart in one store
The hub SHALL keep its lasting data in the file `hub.db` in its state folder, and SHALL find it again after a restart,
after a crash and after the computer was turned off. The installed hub and the hub of a checkout SHALL each have their
own. The store SHALL NOT hold a title or a branch of a session, the body of a request, a credential or a one-time code.
After a clean stop the state folder SHALL be free to be moved or deleted.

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
When a hub finds a store with an older layout, it SHALL first make a copy of it in `backups/` in the state folder, and
then change the layout so that either the whole change happens or none of it. When the change fails, the store SHALL be
as it was, the hub SHALL NOT start, and it SHALL say why, that nothing was changed, and how to go back to the version
from before. The hub SHALL keep the two newest copies.

#### Scenario: A migration
- **WHEN** a hub with a newer layout is started on a store with records of an older one
- **THEN** it runs, the records are there, and a copy from before is in `backups/`

#### Scenario: A migration that fails
- **WHEN** a change of the layout fails in its middle
- **THEN** the hub does not start and says so, and the hub of the older version starts on that store as before

### Requirement: An older hub uses a newer store when it can
A store SHALL say whether a hub of an older layout can still use it. When it can, an older hub SHALL run on it and SHALL
keep what the newer hub wrote. When it cannot, the older hub SHALL NOT start and SHALL change nothing. Its message SHALL
say in plain words what happened, name the version that changed the store, and give every way on that exists: back to
that version, and the copy from before the change.

#### Scenario: A rollback after the newer version added a table
- **WHEN** a newer hub has added to the layout and written records, and the older hub is started on that store
- **THEN** it runs, and the newer hub finds its records again later

#### Scenario: A rollback after the newer version took something away
- **WHEN** the store says that older hubs cannot use it, and an older hub is started
- **THEN** it does not start, and the store is unchanged
- **AND** the message names the newer version and both ways on

#### Scenario: No copy is left
- **WHEN** an older hub cannot use the store, and `backups/` has no copy from before the change
- **THEN** the message names only the way back to the newer version

### Requirement: A damaged store does not stop the hub
When the file `hub.db` is damaged, is no store, or lacks something that belongs to its layout, the hub SHALL keep that
file under another name and start with an empty store. The hub SHALL check the file at every start, also for damage that
reading alone does not show.

#### Scenario: A file that is no store
- **WHEN** `hub.db` holds something else, and the hub is started
- **THEN** the hub runs with an empty store, and the old file is next to it under another name

#### Scenario: A damaged page
- **WHEN** a part of `hub.db` was overwritten, in a way that reading a record does not show, and the hub is started
- **THEN** the hub runs with an empty store, and the old file is kept

#### Scenario: Damage next to the store
- **WHEN** the hub was killed, and the file next to `hub.db` that has the latest changes is damaged
- **THEN** the hub goes on with what came before the damage, and cannot notice that something is missing

### Requirement: A store that can be a good one is left alone
Damage SHALL count only when it is found for as long as the hub waits for a lock, and the file can be read in full and
does not change meanwhile. When the store cannot be opened for another reason, the hub SHALL NOT start and SHALL leave the
file as it is. The message SHALL say what is wrong and what to do.

#### Scenario: A file that another program holds
- **WHEN** another program keeps the store locked, and the hub is started
- **THEN** the hub does not start and says why, and the store is unchanged

#### Scenario: A full disk
- **WHEN** the disk is full, and the hub is started
- **THEN** the hub does not start and says that the disk is full, and the store is unchanged

#### Scenario: A file that is still being written
- **WHEN** another program copies a good store into the state folder, and the hub is started before the copy is complete
- **THEN** the hub waits for the end of the copy and runs with that store, or it does not start; the file is not set aside

#### Scenario: A folder with that name
- **WHEN** `hub.db` is a folder, and the hub is started
- **THEN** the hub does not start, the message says that it is a folder and to move it away, and nothing in it is changed

### Requirement: The hub tells what was wrong at its start without being asked
When a hub replaced a damaged store at its start, replaced a damaged file of devices, or could not open the file of
devices, it SHALL say so in its log, in its answer to a question for its status, and in the first message of every
event stream of a device with `admin`, for as long as it runs. When a hub has replaced one of the two and then did not
start after all, the next hub that runs SHALL say it. No such notice SHALL hold a path.

#### Scenario: A dashboard connects
- **WHEN** the hub has started on a damaged store, and a dashboard opens its stream an hour later
- **THEN** the first message says that the store was replaced

#### Scenario: A good start
- **WHEN** nothing was wrong at the start of the hub
- **THEN** the first message of a stream has an empty list of notices

#### Scenario: The hub that replaced it did not start
- **WHEN** a hub has replaced a damaged file of devices and then finds its port in use, and the next hub runs
- **THEN** that one says that every browser has to sign in again

#### Scenario: After the next start
- **WHEN** the hub is stopped and started again, and finds nothing wrong
- **THEN** no notice is told any more

### Requirement: The trial of a version tries the store without a file
The trial of a hub before a switch (`--check`) SHALL make a store in memory with every change of the layout from the
first one, and SHALL write and read through every part of the hub that uses the store. It SHALL fail when that fails.
It SHALL NOT open, read or change the store of the state folder or any other file.

#### Scenario: A version whose layout cannot be built
- **WHEN** a version has a change of the layout that fails on an empty store, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

#### Scenario: Next to a hub that runs
- **WHEN** the trial runs while a hub of another version uses the store
- **THEN** no file in the state folder was opened or changed by the trial

### Requirement: The hub records which device was added
The hub SHALL keep an audit in its store. For every device that is added it SHALL write one record, with the time, the
id of the device, its kind, its place and its scopes. A record SHALL NOT hold a credential, a one-time code or anything
made from one. The hub SHALL keep a record for one year. A record that cannot be written SHALL NOT undo the sign-in.

#### Scenario: A sign-in
- **WHEN** a browser trades a one-time code for a credential
- **THEN** the audit has one record for the new device, and neither the code nor the credential is in the store

### Requirement: Every action that ran is in the audit once
For every action that the hub runs it SHALL write one record to the audit: the time, the device that sent it, the name
of the action, its idempotency key and its outcome. A request that is sent again SHALL add no record, and a request
that was refused before it ran SHALL add none. The outcome of an action that did not finish SHALL stay open. A record
SHALL NOT hold the body of the request, a title, a branch or any other content.

#### Scenario: The same action twice
- **WHEN** the same action is sent twice with the same key
- **THEN** the audit has one record for it, with the id of the device

#### Scenario: A body with content
- **WHEN** an action whose body holds a text has run
- **THEN** that text is in no file of the state folder
