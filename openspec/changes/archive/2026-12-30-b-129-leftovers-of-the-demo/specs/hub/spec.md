# Spec Delta

## MODIFIED Requirements

### Requirement: The command line cannot be removed
The hub SHALL refuse to remove the device of the command line, and SHALL say that this is the reason. The command line is the
entry that says so and has no digest, because its credential is in no file. An entry that says so and has a digest
SHALL be a device like any other: listed as one that can be removed, and removed on request. The command line SHALL have
an entry of its own next to it.

#### Scenario: The id of the command line
- **WHEN** the removal names the device of the command line
- **THEN** it is refused, the file is as it was, and `mctl` gets its credential as before

#### Scenario: An entry that calls itself the command line
- **WHEN** the file has an entry that calls itself the command line and has a digest, and that one is removed
- **THEN** the credential of that entry is refused from then on, and the command line is in the list and works as before

### Requirement: The hub notes when a device was last here
The hub SHALL keep for each device when it last had a stream, in `devices.json`, to the hour and with the right day of
this machine. It SHALL write that when a stream of the device begins or ends and while one is open, but for one device not
more often than once an hour, and once more when a new day has begun. A
time that cannot be written SHALL change nothing else, and a stop SHALL NOT wait for it.

#### Scenario: A browser that stays connected
- **WHEN** a browser has had one stream open for a day
- **THEN** the list says that it was last here within the last two hours

#### Scenario: Around midnight
- **WHEN** a browser had a stream at 23:30 and has one again at ten past midnight, or still has it then, and it ends
- **THEN** the list says that it was last here on the new day

#### Scenario: Browsers that connect again all day
- **WHEN** five browsers lose their stream and open it again, each of them a hundred times within one hour of
  the same day
- **THEN** the file is written five times at most for that

## ADDED Requirements

### Requirement: A removal takes every entry with its id
When several entries of `devices.json` have the id that is removed, the hub SHALL remove all of them but the command line, and
no entry with another id.

#### Scenario: Two browsers with one id
- **WHEN** two browsers in the file have the same id, and that id is removed
- **THEN** the credentials of both are refused, and every other device is in the file as before

#### Scenario: A browser with the id of the command line
- **WHEN** a browser in the file has the id of the command line, and that id is removed
- **THEN** the credential of the browser is refused, and the command line is still in the list and works
