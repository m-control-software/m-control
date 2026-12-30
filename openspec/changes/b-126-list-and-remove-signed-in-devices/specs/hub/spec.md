# Spec Delta

## ADDED Requirements

### Requirement: The local channel lists the devices
Over the channel that only the user's own account can use, a running hub SHALL list the devices in its file: for each
its id, its kind, when it was added, when it was last here, how many streams it has open, whether it can be removed
and whether it counts as unused. The list SHALL hold also an entry that this hub does not trust. It SHALL hold no
credential and nothing made from one. A hub that starts or stops SHALL give no list.

#### Scenario: Two browsers, one of them open
- **WHEN** two browsers have signed in, one has two streams open, and the list is asked for
- **THEN** it has three entries, the command line among them, and the one browser has two streams and the other none

#### Scenario: Reading the answer
- **WHEN** somebody reads the answer
- **THEN** neither a credential nor a digest is in it

### Requirement: A removed device is signed out at once
Over the same channel, a running hub SHALL remove one device by its id. In that moment it SHALL end every stream of
the device, and SHALL refuse its credential from then on, also for a stream that says who it is at that moment. It
SHALL NOT end the stream of another device, and SHALL leave an open one-time code as it is. The answer SHALL say how
many streams were ended. A device that the hub does not have SHALL be refused.

#### Scenario: Streams that are open
- **WHEN** a browser with two open streams is removed
- **THEN** both are closed, and a new stream with the same credential is refused

#### Scenario: Streams that begin at that moment
- **WHEN** forty connections say who they are with the credential of one browser while that browser is removed
- **THEN** after the answer to the removal none of them is open

#### Scenario: A sign-in at the same moment
- **WHEN** a browser is removed while the sign-in of another one is being saved
- **THEN** both have happened: the first is not in the file and is refused, and the second is signed in

#### Scenario: Another browser
- **WHEN** one of two browsers is removed
- **THEN** the stream of the other one goes on

### Requirement: The command line cannot be removed
The hub SHALL refuse to remove the device of the command line, whatever its entry in the file says, and SHALL say that
this is the reason.

#### Scenario: The id of the command line
- **WHEN** the removal names the device of the command line
- **THEN** it is refused, the file is as it was, and `mctl` gets its credential as before

### Requirement: A removal lasts
A device that was removed SHALL NOT be in `devices.json`, so that its credential is refused after a restart, after an
update, and by an older version that reads the same file. When the file cannot be written, the device SHALL be signed
out all the same for as long as this hub runs, the answer SHALL say that the file was not written and why, and the hub
SHALL try again until it is written, and say in its list that it is not.

#### Scenario: After a restart
- **WHEN** a browser is removed, and the hub is stopped and started
- **THEN** the credential of that browser is refused

#### Scenario: An older hub
- **WHEN** a browser is removed, and a hub of an older version is started on the same state folder
- **THEN** the credential of that browser is refused, and the other browsers are known

#### Scenario: The file cannot be written
- **WHEN** a browser is removed while `devices.json` cannot be replaced
- **THEN** its streams are closed and its credential is refused, the answer says that the file was not written, and
  the file still has the device

#### Scenario: The file can be written again
- **WHEN** the file can be replaced again, and a minute has gone by
- **THEN** the device is not in the file, and the list does not say any more that a removal is not written

### Requirement: The hub notes when a device was last here
The hub SHALL keep for each device when it last had a stream, in `devices.json`, to the hour: it SHALL write it when a
stream of the device begins and once an hour while one is open, and not more often than once an hour for one device. A
device that never had a stream SHALL be told apart from one whose entry is from before this was noted, and the file
SHALL say since when it is noted. An older hub SHALL keep these fields. A time that cannot be written SHALL change
nothing else.

#### Scenario: A browser that stays connected
- **WHEN** a browser has had one stream open for a day
- **THEN** the list says that it was last here within the last two hours

#### Scenario: A tab that was closed during its sign-in
- **WHEN** a code was traded for a credential, and no stream was ever opened with it
- **THEN** the list says that this device was never here

#### Scenario: An entry from before
- **WHEN** the file has a device from a version that noted nothing
- **THEN** the list says that it was not here since the day from which it is noted, and not that it never was

### Requirement: The hub says which devices nobody uses
A device SHALL count as unused when it has no stream open, is not the command line, and was last here more than 30
days ago; or was never here and was added more than an hour ago; or is from before this was noted, and that is more
than 30 days ago. A removal that asks for unused devices only SHALL refuse a device that is not unused at that moment.

#### Scenario: Never here
- **WHEN** a device was added two hours ago and never had a stream
- **THEN** it counts as unused

#### Scenario: It came back meanwhile
- **WHEN** a device was listed as unused, opens a stream, and is then removed as an unused one
- **THEN** the removal is refused, and the stream goes on

### Requirement: The hub records which device was removed
For every device that is removed the hub SHALL write one record to the audit, with the time, the id of the device, its
kind, its place and its scopes, and one line to its log with the id. A record that cannot be written SHALL NOT undo
the removal.

#### Scenario: A removal
- **WHEN** a browser is removed
- **THEN** the audit has one record of a removal for that device, next to the one of its sign-in
