# Spec Delta

## MODIFIED Requirements

### Requirement: The stream says the whole state or that it is gone
A message of the event stream SHALL be one of four: `start`, `snapshot` with every session and every device that the
client may see, `changed` with the whole new state of one entity, or `gone` with the `hubId` and `id` of one. `changed`
and `gone` SHALL name their `topic`, and each topic SHALL have both. No message SHALL carry only the fields that
changed. The hub SHALL send one message for each change, and SHALL NOT put several changes of one entity into one.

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

## ADDED Requirements

### Requirement: A device that is removed is gone from every screen
When a device is removed, every stream of another device with `admin` SHALL get `gone` on `devices` with its `hubId`
and `id`, and a snapshot from then on SHALL NOT hold it. A client that was not connected at that moment and goes on
from its cursor SHALL get the same message. A device without `admin` SHALL get nothing.

#### Scenario: A browser is removed
- **WHEN** a dashboard has a stream, and another browser is removed
- **THEN** the dashboard gets `gone` on `devices` with the id of that browser

#### Scenario: A screen that was off
- **WHEN** a browser is removed while a dashboard is not connected, and the dashboard connects again with its cursor
- **THEN** it gets `gone` for that browser, or a snapshot without it

### Requirement: A removed device is answered like one that nobody knows
The hub SHALL close every stream of a device that is removed with 4401, and SHALL NOT send it a message about its own
removal. From then on it SHALL answer the credential of that device exactly as a credential that it never knew: 4401
for a stream, and `NOT_SIGNED_IN` for a request.

#### Scenario: A stream that is open
- **WHEN** a browser with an open stream is removed
- **THEN** its stream is closed with 4401, and the last message before that is none about a device that is gone

#### Scenario: The old credential
- **WHEN** a removed browser opens a stream with the credential that it has
- **THEN** the stream is closed with 4401, as for a credential that was made up
