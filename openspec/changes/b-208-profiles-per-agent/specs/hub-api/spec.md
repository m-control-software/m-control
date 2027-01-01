# Spec Delta

## MODIFIED Requirements

### Requirement: A session has everything that its tile shows
A session SHALL have `agent`, `profile`, `surface` (where it runs), `project`, `title`, `branch`, `status`,
`statusSince`, `statusSource`, `verified`, `readAt`, `lastStatus` and `sensitivity`, next to `hubId` and `id`. All of
them SHALL be present. What is not known SHALL be `null`, and only `profile`, `surface`, `project`, `title`, `branch`,
`statusSince` and `lastStatus` can be. Only in `profile`, `title` and `branch`, `null` SHALL also stand for "not shown
to this client".

#### Scenario: A session without a title
- **WHEN** the agent has not given its session a title
- **THEN** the session has `title` with `null`

#### Scenario: A project without a name
- **WHEN** a session comes with `null` in `project`
- **THEN** the hub does not know the project. It is never hidden: whoever sees the status sees the project

#### Scenario: A field is missing
- **WHEN** a session comes without `branch`
- **THEN** it is not valid

#### Scenario: A profile without a label
- **WHEN** the user gave the profile of a session no label
- **THEN** the session has `profile` with `null`

#### Scenario: A profile with a label
- **WHEN** the user gave the profile of a session the label `work`, and a browser of this machine gets the session
- **THEN** the session has `profile` with `work`

### Requirement: The hub decides what a device sees of a session
A device SHALL get a session only when it has the scope `status`, and when it is on this machine or the session is not
`local-only`. `profile`, `title` and `branch` SHALL be `null` unless the device has the scope `content` and is on this
machine or the session is `full`. `project` SHALL go with the status. A session whose sensitivity nobody set SHALL be
`local-only`. This SHALL hold for a snapshot and for every message.

#### Scenario: A device elsewhere and a local-only session
- **WHEN** a device elsewhere with `status` and `content` gets a snapshot while a `local-only` session runs
- **THEN** that session is not in the snapshot

#### Scenario: Without content
- **WHEN** a device on this machine with `status` and without `content` gets a session
- **THEN** it has the status and the project, and `profile`, `title` and `branch` are `null`

#### Scenario: Status-only
- **WHEN** a device elsewhere with `status` and `content` gets a session that is `status-only`
- **THEN** `profile`, `title` and `branch` are `null`

#### Scenario: Nobody set the sensitivity
- **WHEN** the hub shows a session for which no sensitivity was set
- **THEN** a device on this machine gets it as `local-only`, and a device elsewhere gets nothing

### Requirement: The first message of the stream carries the notices of the hub
`start` SHALL have a list `notices`. Each notice SHALL have a `kind` out of a closed list: `store-replaced`,
`devices-lost`, `devices-not-opened` and `config-not-used`. The list SHALL be empty when nothing was wrong at the start of the hub, and for
a device without the scope `admin`. A client that does not know the field SHALL ignore it, as every field that it does
not know.

#### Scenario: A replaced store
- **WHEN** the hub replaced a damaged store at its start, and a device with `admin` sends `hello`
- **THEN** `start` has one notice of the kind `store-replaced`

#### Scenario: Without admin
- **WHEN** a device with `status` and without `admin` sends `hello` to that hub
- **THEN** its list of notices is empty

#### Scenario: A kind that is not in the list
- **WHEN** a `start` has a notice of the kind "disk-full"
- **THEN** it is not valid

#### Scenario: A config that was not used
- **WHEN** the hub could not use the user config at its start, and a device with `admin` sends `hello`
- **THEN** `start` has one notice of the kind `config-not-used`
