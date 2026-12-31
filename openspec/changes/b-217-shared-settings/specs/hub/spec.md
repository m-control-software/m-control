# Spec Delta

## ADDED Requirements

### Requirement: The shared settings survive a restart
The hub SHALL keep every setting that somebody changed in its store, and SHALL have it again after a restart, after a
crash and after the computer was turned off. A change SHALL be in the store before any client is told of it. A setting
that nobody changed SHALL have its default, and a start SHALL write nothing for it.

#### Scenario: After a restart
- **WHEN** a browser sets the takeover limit to 45, and the hub is stopped and started
- **THEN** the snapshot of every device has the takeover limit 45

#### Scenario: Killed right after a change
- **WHEN** a client got the message that the alert limit is 15, the process of the hub is killed, and the hub is started
- **THEN** the alert limit is 15

### Requirement: A change of the settings is kept in full or not at all
With every change the hub SHALL keep both limits as they are after it, also the one that the request does not name, and
in full or not at all. So after a restart the limits SHALL be the ones that the screens showed. When a change cannot be written, the hub SHALL
answer with a fault, the settings SHALL stay as they were, and no client SHALL be told of a change.

#### Scenario: Two limits in one request
- **WHEN** the hub is killed while it writes a change of both limits, and is started again
- **THEN** it has both new limits or both old ones

#### Scenario: Another program holds the store
- **WHEN** another program holds the store for longer than the hub waits, and a browser sends a change
- **THEN** the answer is 500 with `INTERNAL` and says that nothing was done, no stream gets a message, and the same
  request works when the store is free again

#### Scenario: The settings cannot be written
- **WHEN** the action has begun and the settings cannot be written
- **THEN** the answer is 500 with `INTERNAL`, no stream gets a message, and the settings are as before, also after a
  restart

#### Scenario: The alert limit after two values that crossed
- **WHEN** the store has an alert limit of 40 and a takeover limit of 20, so that the hub says 10 and 30, a browser sets
  the alert limit to 15, and the hub is started again
- **THEN** it says 15 and 30

#### Scenario: The takeover limit after two values that crossed
- **WHEN** the store has an alert limit of 40 and a takeover limit of 20, so that the hub says 10 and 30, a browser sets
  the takeover limit to 60, and the hub is started again
- **THEN** it says 10 and 60

#### Scenario: Another default in a later version
- **WHEN** a browser sets the alert limit to 15 while the takeover limit is the default of 30, and a version with
  another default for the takeover limit is started
- **THEN** it says 15 and 30

### Requirement: The audit says what an action was about
The record of an action SHALL say what the action was about: the names of the fields that the request has, as the
contract knows them, without the key and never with a value. For a change of the settings these are the names of the
settings that the request names. It SHALL be written before the action runs.

#### Scenario: A changed limit
- **WHEN** a browser sets the alert limit to 15
- **THEN** the audit has one record with the id of that browser and the name of the alert limit, and not the value

#### Scenario: Killed while it ran
- **WHEN** the hub is killed while a change of the takeover limit runs
- **THEN** the record names the takeover limit, and its outcome is open

### Requirement: Settings of another version do no harm
The hub SHALL leave alone a setting in its store that it does not know, and SHALL still find its own. For a value that
it cannot use, because it is not what the contract allows or because the two limits would cross, it SHALL use the
default, SHALL NOT write anything back before somebody changes a limit, and SHALL name the setting, without its value,
in its log. The change of the
layout that brings the settings SHALL only add, so that an older hub goes on with the store.

#### Scenario: A rollback
- **WHEN** a hub with the settings has changed the store, a limit was changed, and an older hub without them is started
- **THEN** it runs, and after going forward again the limit is as it was changed

#### Scenario: A setting of a newer version
- **WHEN** the store has a setting that this hub does not know, next to a takeover limit of 45
- **THEN** the hub says 45, and the other setting is still in the store after a change of a limit

#### Scenario: A value that this hub cannot use
- **WHEN** the store has a takeover limit of 5000
- **THEN** the hub says 30, the store still has 5000, and the log names the takeover limit and no number

#### Scenario: Two values that cross
- **WHEN** the store has an alert limit of 40 and a takeover limit of 20
- **THEN** the hub says 10 and 30

#### Scenario: A replaced store
- **WHEN** the hub replaced a damaged store at its start
- **THEN** it says 10 and 30, and the notice of the replaced store is told as before

### Requirement: The trial of a version tries a change of a setting
The trial of a hub before a switch (`--check`) SHALL write and read a setting in its store in memory, and SHALL try, in
memory, that a browser can change a limit, that the command line is refused, and that another browser hears of the
change. It SHALL fail when one of them fails.

#### Scenario: A version whose route is missing
- **WHEN** a version does not answer the change of a setting, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

### Requirement: A demo hub has settings of its own
A demo hub SHALL keep its settings in the store of its own state folder, by the same rules as a real hub. A change in
a demo SHALL NOT change the settings of the real hub, and the other way round.

#### Scenario: Changed in a demo
- **WHEN** the takeover limit is set to 60 in a demo hub, and the real hub of the same account is asked
- **THEN** the real hub says what it said before

## MODIFIED Requirements

### Requirement: Every action that ran is in the audit once
For every action that the hub runs it SHALL write one record to the audit: the time, the device that sent it, the name
of the action, its idempotency key and its outcome. A request that is sent again SHALL add no record, and a request
that was refused before it ran SHALL add none. The outcome of an action that did not finish SHALL stay open. A record
SHALL NOT hold the body of the request, a value of a setting, a title, a branch or any other content.

#### Scenario: The same action twice
- **WHEN** the same action is sent twice with the same key
- **THEN** the audit has one record for it, with the id of the device

#### Scenario: A body with content
- **WHEN** an action whose body holds a text has run
- **THEN** that text is in no file of the state folder

#### Scenario: Refused by the gate
- **WHEN** the command line, which has no `admin`, sends a change of a setting
- **THEN** the audit has no record for it
