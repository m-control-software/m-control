# Spec Delta

## ADDED Requirements

### Requirement: The hub has settings that all screens share
The contract SHALL have the shape of the settings that all screens share. It SHALL carry the `hubId`, the alert limit
`alertMin` and the takeover limit `takeoverMin`, both in whole minutes: the alert limit from 1 to 1439, the takeover
limit from 2 to 1440. Every field SHALL always be present. In every state that the hub sends, the alert limit SHALL be
below the takeover limit. A hub in which nobody has changed a limit SHALL say 10 and 30, and the contract SHALL publish
these two numbers.

#### Scenario: Nobody has changed anything
- **WHEN** a client reads the settings of a hub that was started for the first time
- **THEN** the alert limit is 10 and the takeover limit is 30

#### Scenario: A limit that is no whole minute
- **WHEN** settings have an alert limit of 7.5, of 0 or of 1440
- **THEN** they are not valid

### Requirement: The stream carries the settings
A snapshot SHALL have the settings, or `null` for a device without the scope `status`. The stream SHALL have the topic
`settings`, with that scope. After every change the hub SHALL send one `changed` of that topic to every stream that
may read it, also to the one that made the change. A change that changes nothing SHALL send nothing. A client that
comes back with its cursor SHALL get what it missed, as for every topic.

#### Scenario: A new device
- **WHEN** a browser signs in after the takeover limit was set to 45, and opens its stream
- **THEN** its snapshot has the takeover limit 45

#### Scenario: Two screens
- **WHEN** two browsers have a stream open and one of them changes the alert limit to 15
- **THEN** both get one message `changed` with the topic `settings`, the alert limit 15 and the takeover limit as it was

#### Scenario: Away for a moment
- **WHEN** a client loses its connection, a limit changes, and the client connects again with its last cursor
- **THEN** `start` says `resumed` true, and the change follows

#### Scenario: Without the scope
- **WHEN** a device without `status` gets a snapshot
- **THEN** its `settings` are `null`, and it gets no message of the topic `settings`

### Requirement: An action changes the settings field by field
The contract SHALL have the route `POST /api/settings`, an action with the scope `admin`. Its body SHALL name, besides
the key, only the settings that it changes; a setting that it leaves out SHALL stay as it is. The answer SHALL be the
settings after the change. For each setting the latest request SHALL win. A body that names no setting SHALL be valid
and SHALL change nothing.

#### Scenario: One field
- **WHEN** the settings are 10 and 30, and a device with `admin` sends the alert limit 20
- **THEN** the answer is 200 with 20 and 30

#### Scenario: Two devices, two fields
- **WHEN** one device sends the alert limit 15, and another one sends the takeover limit 60 right after it
- **THEN** the settings are 15 and 60

#### Scenario: Two devices, one field
- **WHEN** one device sends the alert limit 15, and another one sends the alert limit 20 right after it
- **THEN** the alert limit is 20, and every stream got 15 and then 20

#### Scenario: Out of range
- **WHEN** a request sends the takeover limit 1441, or a setting that the contract does not have
- **THEN** the answer is 400 with `INVALID_REQUEST`, and its key is not used up

#### Scenario: No field
- **WHEN** a request names no setting
- **THEN** the answer is 200 with the settings as they are, and no stream gets a message

#### Scenario: Without admin
- **WHEN** the command line, which has `status` and not `admin`, sends a change
- **THEN** the answer is 403 with `NOT_ALLOWED`, and the settings are as they were

#### Scenario: The same request twice
- **WHEN** a device sends the alert limit 15 twice with one key, and another device has set it to 20 in between
- **THEN** the second answer is the first one again, and the alert limit stays 20

### Requirement: The alert limit stays below the takeover limit
The hub SHALL refuse with `INVALID_REQUEST` a change after which the alert limit would not be below the takeover limit,
judged against the settings of that moment, and nothing SHALL change then. It SHALL NOT move the other limit. The
message SHALL NOT quote a value.

#### Scenario: The limits would cross
- **WHEN** the settings are 10 and 30, and a request sends the alert limit 30
- **THEN** the answer is 400 with `INVALID_REQUEST`, the settings are 10 and 30, and no stream gets a message

#### Scenario: Crossed by another screen
- **WHEN** the settings are 10 and 30, one device sends the takeover limit 20, and another one, which does not know
  that yet, sends the alert limit 25
- **THEN** the second request is refused, and the settings are 10 and 20

## MODIFIED Requirements

### Requirement: An entity is named by its hub and its id
Every entity SHALL carry `hubId` and `id`, both UUIDs. An `id` SHALL be unique only together with its `hubId`. A
client SHALL compare ids and read nothing from them. The settings that all screens share SHALL carry the `hubId` and no
`id`: a hub has one of them.

#### Scenario: Two hubs
- **WHEN** a client shows sessions of two hubs and both have a session with the same `id`
- **THEN** their `hubId` tells them apart

#### Scenario: An id with a meaning
- **WHEN** an `id` is a path, a process id or a name
- **THEN** it is not valid

#### Scenario: The settings of a hub
- **WHEN** a client reads the settings in a snapshot
- **THEN** they name their hub, and have no `id`

### Requirement: The stream says the whole state or that it is gone
A message of the event stream SHALL be one of four: `start`, `snapshot` with all that the client may see, `changed`
with the whole new state of one entity, or `gone` with the `hubId` and `id` of one. `changed` and `gone` SHALL name
their `topic`. `sessions` and `devices` SHALL have both, and `settings`, which are never gone, only `changed`. No
message SHALL carry only the fields that changed. The hub SHALL send one message for each change, never several in one.

#### Scenario: A status changes
- **WHEN** a session goes from working to waiting
- **THEN** the message `changed` has the complete session

#### Scenario: Only the new status
- **WHEN** a message `changed` has only the `id` and the `status` of a session
- **THEN** it is not valid

#### Scenario: A session ends
- **WHEN** a session that the client can see ends
- **THEN** the message is `changed`, with the complete session and the status `ended`

#### Scenario: Gone
- **WHEN** the hub does not show a session any more, or this client may not see it any more
- **THEN** the message `gone` names it and does not say which of the two it was

#### Scenario: A device is gone
- **WHEN** a message is `gone` with the topic `devices`, a `hubId` and an `id`
- **THEN** it is valid

#### Scenario: A snapshot has both lists
- **WHEN** a client gets a snapshot
- **THEN** it has `sessions` and `devices`, and each is a list, also when it is empty

#### Scenario: Only one limit
- **WHEN** a message `changed` of the topic `settings` has the alert limit and no takeover limit
- **THEN** it is not valid

#### Scenario: Settings that are gone
- **WHEN** a message is `gone` with the topic `settings`
- **THEN** it is not valid
