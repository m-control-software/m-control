# hub-api Specification

## Purpose

What the author of a client of the hub can rely on: the form and the meaning of everything that the hub and its
clients send each other. A client is the dashboard, `mctl`, an agent hook or an app with a build of its own. There is
no hub yet: B-104, B-114 and B-115 build it and add what it does.

## Requirements

### Requirement: One published description of the contract
The repository SHALL hold one JSON Schema file (draft 2020-12) with every shape of this contract under its name, and
with the routes, the topics, the HTTP status of each error code and the fields that count as content. The file and the
code of m-control SHALL accept and refuse the same data.

#### Scenario: Valid data
- **WHEN** a client checks a complete session against `AgentSession` in the file
- **THEN** it is valid there, and m-control accepts it too

#### Scenario: What a route needs and answers
- **WHEN** a client looks up the health route in the file
- **THEN** it finds its method, its path, that it is public, and the name of the shape of its answer

#### Scenario: Invalid data
- **WHEN** a session has a status that does not exist, or a time without a time zone
- **THEN** the file and m-control both refuse it

### Requirement: The contract has one version number
The contract SHALL have one version, a whole number, that covers everything in that file. The answer of the health route and the
first message of the event stream SHALL carry it as `contractVersion`. These two SHALL keep that field in every later
version, so that a client can read it when it understands nothing else.

#### Scenario: Health
- **WHEN** a client reads the health of the hub
- **THEN** it finds `status` "ok" and `contractVersion`, and nothing else

#### Scenario: A hub of another version
- **WHEN** the first message of a stream has a `contractVersion` that the client was not built with
- **THEN** the client can tell from that field alone, before it reads anything else

### Requirement: A client ignores fields that it does not know
What the hub sends SHALL be valid also when it has a field that is not in the contract, and a client SHALL ignore that
field. A value outside of a closed list, such as a new status, SHALL NOT be valid.

#### Scenario: An extra field
- **WHEN** a session arrives with one field more than the contract has
- **THEN** it is valid, and m-control's own clients do not see that field

#### Scenario: An unknown value
- **WHEN** a session arrives with the status "sleeping"
- **THEN** it is not valid, and the client does not show it as another status

### Requirement: A session has everything that its tile shows
A session SHALL have `agent`, `surface` (where it runs), `project`, `title`, `branch`, `status`, `statusSince`,
`statusSource`, `verified`, `readAt`, `lastStatus` and `sensitivity`, next to `hubId` and `id`. All of them SHALL be
present. What is not known SHALL be `null`, and only `surface`, `project`, `title`, `branch`, `statusSince` and
`lastStatus` can be. Only in `title` and `branch`, `null` SHALL also stand for "not shown to this client".

#### Scenario: A session without a title
- **WHEN** the agent has not given its session a title
- **THEN** the session has `title` with `null`

#### Scenario: A project without a name
- **WHEN** a session comes with `null` in `project`
- **THEN** the hub does not know the project. It is never hidden: whoever sees the status sees the project

#### Scenario: A field is missing
- **WHEN** a session comes without `branch`
- **THEN** it is not valid

### Requirement: A status says how far it can be trusted
A session SHALL have one of the statuses `starting`, `working`, `awaiting-permission`, `awaiting-input`, `idle`,
`done`, `failed`, `stale`, `ended` and `unknown`. `statusSource` SHALL say what it was read from (`registry`, `hooks`
or `log`), `readAt` when it was last read, and `verified` SHALL be false when it was inferred and not read. No status
SHALL be assumed when it is missing.

#### Scenario: Inferred from a log
- **WHEN** the hub concludes from a log that an agent is working
- **THEN** the session has `status` "working", `statusSource` "log" and `verified` false

#### Scenario: Not said whether it is verified
- **WHEN** a session comes without `verified`
- **THEN** it is not valid

### Requirement: A lost reading keeps the last status
A session that cannot be read any more SHALL have the status `stale`, and `lastStatus` SHALL hold the status of the
last good reading, or `null` when none was known. `lastStatus` SHALL NOT be `stale`, `unknown` or `ended`.

#### Scenario: Last seen working
- **WHEN** a working session cannot be read any more
- **THEN** it has `status` "stale", `lastStatus` "working", and `readAt` with the time of the last good reading

#### Scenario: Nothing was known before
- **WHEN** a session is stale and its status was never known
- **THEN** `lastStatus` is `null`

### Requirement: A session says what may leave the machine
A session SHALL have a `sensitivity`: `local-only`, `status-only` or `full`. A session without one, or with `null`,
SHALL NOT be valid. There SHALL be no default that could hide that nobody set it.

#### Scenario: Nobody set it
- **WHEN** a session has no `sensitivity`
- **THEN** it is not valid, so the hub cannot send it

### Requirement: An entity is named by its hub and its id
Every entity SHALL carry `hubId` and `id`, both UUIDs. An `id` SHALL be unique only together with its `hubId`. A
client SHALL compare ids and read nothing from them.

#### Scenario: Two hubs
- **WHEN** a client shows sessions of two hubs and both have a session with the same `id`
- **THEN** their `hubId` tells them apart

#### Scenario: An id with a meaning
- **WHEN** an `id` is a path, a process id or a name
- **THEN** it is not valid

### Requirement: The stream says the whole state or that it is gone
A message of the event stream SHALL be one of four: `start`, `snapshot` with every session that the client may see,
`changed` with the whole new state of one entity, or `gone` with the `hubId` and `id` of one. `changed` and `gone`
SHALL name their `topic`. No message SHALL carry only the fields that changed.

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

### Requirement: A cursor marks a place in the stream
`snapshot`, `changed` and `gone` SHALL carry a `cursor`: a text that stands for everything up to and including that
message. A client SHALL send it back unchanged to go on from there, and SHALL read nothing from it. `start` SHALL say
in `resumed` whether the hub goes on from the cursor of the client.

#### Scenario: Going on
- **WHEN** the hub can go on from the cursor
- **THEN** `start` has `resumed` true, and what the client has is still right

#### Scenario: Not going on
- **WHEN** the hub cannot go on from it, or the client has none
- **THEN** `start` has `resumed` false, and the `snapshot` that follows replaces everything the client has

### Requirement: A device has a place and a list of scopes
A device SHALL have a `place`, `this-machine` or `elsewhere`, and a list of `scopes` out of `status`, `content`,
`approve`, `control`, `admin` and `ingest`. A scope SHALL NOT include another one. A device without a place SHALL NOT
be valid. "public" SHALL NOT be a scope that a device can have.

#### Scenario: Admin without content
- **WHEN** a device has only the scope `admin`
- **THEN** it does not have `content`

#### Scenario: No place
- **WHEN** a device does not say where it is
- **THEN** it is not valid, and nobody takes it for this machine

### Requirement: Every route and every topic declares its scope
Every route SHALL declare either one scope or that it is public, and every topic of the stream SHALL declare one
scope. Health SHALL be the only public route.

#### Scenario: The list of public routes
- **WHEN** somebody lists the routes of the contract that need no scope
- **THEN** the list is the health route alone

### Requirement: An action carries an idempotency key
The body of every action SHALL have an `idempotencyKey`, a UUID that the client makes once per intent and sends again
when it repeats the same request. A body without one, or with a field that the action does not have, SHALL NOT be
valid.

#### Scenario: No key
- **WHEN** an action is sent without `idempotencyKey`
- **THEN** it is not valid

#### Scenario: A misspelled field
- **WHEN** an action has a field that it does not know
- **THEN** it is not valid, and the field is not silently ignored

### Requirement: An error has a code and says what to do next
The answer to a failed request SHALL be an object with a `code` out of a closed list, for programs, and a `message`,
for people. The code SHALL decide the HTTP status. The list is `INVALID_REQUEST` (400), `NOT_SIGNED_IN`
(401), `NOT_ALLOWED` (403), `NOT_FOUND` (404), `IDEMPOTENCY_KEY_REUSED` (409), `OUTCOME_UNKNOWN` (409) and
`INTERNAL` (500).

#### Scenario: A code that is not in the list
- **WHEN** an error has the code "OOPS"
- **THEN** it is not valid

#### Scenario: No message
- **WHEN** an error has an empty `message`
- **THEN** it is not valid
