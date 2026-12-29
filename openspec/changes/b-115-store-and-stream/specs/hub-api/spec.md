# Spec Delta

## ADDED Requirements

### Requirement: The stream is a WebSocket that names no credential in its address
The event stream SHALL be a WebSocket at `/api/stream`. The request that opens it SHALL pass the same checks of
`Host` and of the origin as every other request, and one that fails them SHALL get a status and no connection. The
credential SHALL NOT be in the address, in a cookie or in a header of that request: the hub SHALL read it only from the
first message of the client.

#### Scenario: A page of another origin
- **WHEN** a page of another origin, or of another port of this machine, opens a WebSocket to the hub
- **THEN** the answer is 403, and no connection is made

#### Scenario: A name that leads to this machine
- **WHEN** a WebSocket is opened with a `Host` that is not the address of the hub
- **THEN** the answer is 403, and no connection is made

#### Scenario: A credential in the address
- **WHEN** a client opens the stream with a valid credential in the query, and sends no first message
- **THEN** it gets no message, and the stream is closed

### Requirement: A client says who it is in its first message
The first message of a client SHALL be `hello` with its `credential` and its `cursor`, which is `null` when it has
none. The hub SHALL send nothing before it. The hub SHALL close the stream with the code 4400 for a `hello` that the
contract does not allow and for any further message, with 4401 for a credential that it does not know and when no
`hello` comes within 2 seconds, and with 4403 for a device that has the scope of no topic.

#### Scenario: A valid hello
- **WHEN** a client sends `hello` with the credential of a device that has `status`
- **THEN** the next message is `start`

#### Scenario: Silence
- **WHEN** a client opens the stream and sends nothing
- **THEN** it gets no message, and the stream is closed with 4401 after 2 seconds

#### Scenario: A credential that the hub does not know
- **WHEN** a client sends `hello` with a credential that was never issued
- **THEN** the stream is closed with 4401, and no message was sent

#### Scenario: A hook
- **WHEN** a device with only the scope `ingest` sends a valid `hello`
- **THEN** the stream is closed with 4403

#### Scenario: A field too many
- **WHEN** a `hello` has a field that the contract does not have
- **THEN** the stream is closed with 4400

#### Scenario: A second message
- **WHEN** a client sends another message after its `hello`
- **THEN** the stream is closed with 4400

### Requirement: The code of a closed stream says what to do
The contract SHALL list the codes with which the hub closes a stream: 4400 for a fault of the client, 4401 when the
client needs a new credential, 4403 when the device may not use the stream, 1001 when the hub stops, 1009 for a message
that is too large, and 1013 for "come back later". A client SHALL connect again with its cursor after 1001, 1013 and a
connection that was lost without a code, and SHALL NOT try again by itself after 4400, 4403 and 1009.

#### Scenario: The hub stops
- **WHEN** the hub is stopped while a client has a stream
- **THEN** the stream is closed with 1001

#### Scenario: A new credential
- **WHEN** a stream is closed with 4401
- **THEN** the client gets a new credential in the way it got its first one, as after `NOT_SIGNED_IN` for a request

### Requirement: After hello comes a snapshot or what was missed
The hub SHALL answer a valid `hello` with `start`. When it can go on from the cursor of the client, `start`
SHALL say `resumed` true, and every change after that cursor that this device may see SHALL follow, one message for
each, in order. Otherwise `start` SHALL say `resumed` false and a `snapshot` SHALL follow, which is complete at its
cursor. In both cases nothing that happens afterwards SHALL be missing or come twice.

#### Scenario: A lost connection
- **WHEN** a client loses its connection, three sessions change, and it connects again with its last cursor
- **THEN** `start` says `resumed` true, and it gets those three changes and no snapshot

#### Scenario: Nothing was missed
- **WHEN** a client connects again with its last cursor and nothing has changed
- **THEN** `start` says `resumed` true, and no other message follows until something changes

#### Scenario: A change during the snapshot
- **WHEN** a session changes at the moment in which a client gets its snapshot
- **THEN** the change is in the snapshot or in a message after it, and the client ends with the state of the hub

### Requirement: A cursor is good for one run of the hub
A cursor SHALL be valid only for the run of the hub that made it. For a cursor of another run, one that is
older than what the hub still keeps, and one that it cannot read, the hub SHALL send a snapshot and SHALL NOT refuse the
client. A client SHALL NOT be able to read a number or a count from a cursor.

#### Scenario: After a restart of the hub
- **WHEN** the hub is stopped and started, and a client connects with a cursor from before
- **THEN** `start` says `resumed` false, and a snapshot follows

#### Scenario: Too old
- **WHEN** more has changed since the cursor of a client than the hub keeps
- **THEN** `start` says `resumed` false, and a snapshot follows

#### Scenario: A cursor that somebody made up
- **WHEN** a client sends a text as its cursor that no hub made
- **THEN** `start` says `resumed` false, and a snapshot follows

### Requirement: The hub decides what a device sees of a session
A device SHALL get a session only when it has the scope `status`, and when it is on this machine or the session
is not `local-only`. `title` and `branch` SHALL be `null` unless the device has the scope `content` and is on this
machine or the session is `full`. `project` SHALL go with the status. A session whose sensitivity nobody set SHALL be
`local-only`. This SHALL hold for a snapshot and for every message.

#### Scenario: A device elsewhere and a local-only session
- **WHEN** a device elsewhere with `status` and `content` gets a snapshot while a `local-only` session runs
- **THEN** that session is not in the snapshot

#### Scenario: Without content
- **WHEN** a device on this machine with `status` and without `content` gets a session
- **THEN** it has the status and the project, and `title` and `branch` are `null`

#### Scenario: Status-only
- **WHEN** a device elsewhere with `status` and `content` gets a session that is `status-only`
- **THEN** `title` and `branch` are `null`

#### Scenario: Nobody set the sensitivity
- **WHEN** the hub shows a session for which no sensitivity was set
- **THEN** a device on this machine gets it as `local-only`, and a device elsewhere gets nothing

### Requirement: A device gets no sign of what it may not see
For a change of something that a device may not see, before and after, the hub SHALL send that device no
message. For a change that leaves what the device sees as it was, it SHALL send none either. When a device may not see
something any more that it could see, it SHALL get `gone`, and when it may see it now, `changed`. A device SHALL NOT be
able to count the changes that it did not get. A place in the stream without a message SHALL be normal for a client.

#### Scenario: A hidden session changes
- **WHEN** a `local-only` session changes its status ten times while a device elsewhere has a stream
- **THEN** that device gets no message, and its next cursor tells it nothing about the ten

#### Scenario: Only the title changes
- **WHEN** the title of a session changes and a device without `content` has a stream
- **THEN** that device gets no message

#### Scenario: A session becomes local-only
- **WHEN** a session that a device elsewhere has becomes `local-only`
- **THEN** that device gets `gone` for it, and a device on this machine gets `changed`

#### Scenario: It became local-only while the client was away
- **WHEN** a session becomes `local-only` while a device elsewhere is not connected, and that device connects again with
  its cursor
- **THEN** it gets `gone` for that session, or a snapshot without it

### Requirement: A device that signs in shows up on every screen
The stream SHALL have a topic `devices` with the scope `admin`. Its entity SHALL say of a device its `hubId`,
`id`, kind of client, `place`, `scopes` and when it was added, and SHALL NOT hold a credential or anything made from
one. When a device is added, every stream of a device with `admin` SHALL get `changed` for it, and `gone` when it is
removed. A snapshot SHALL hold every device for a device with `admin`, and none for any other.

#### Scenario: A browser signs in
- **WHEN** a dashboard has a stream, and another browser signs in
- **THEN** the dashboard gets `changed` on `devices` with the new device, and no credential is in it

#### Scenario: A screen that was off
- **WHEN** a browser signs in while a dashboard is not connected, and the dashboard connects again
- **THEN** it gets the new device, with the time at which it was added

#### Scenario: Without admin
- **WHEN** a device with `status` and without `admin` gets a snapshot
- **THEN** its list of devices is empty, and it gets no message when a device signs in

### Requirement: A removed device loses its stream
When a device is removed, the hub SHALL close every stream of that device with the code 4401, and SHALL send it
nothing more.

#### Scenario: Removed while connected
- **WHEN** a device has a stream and is removed
- **THEN** its stream is closed with 4401, and a new `hello` with its credential is closed with 4401 too

### Requirement: A stream has limits
The hub SHALL close a stream whose first message is larger than 4 kB, with the code 1009. It SHALL accept a
limited number of connections, and SHALL close one more with 1013. It SHALL cut a connection whose client reads so
slowly that more than a megabyte waits for it, and one that does not answer for 40 seconds. None of these SHALL keep
another client from getting its messages.

#### Scenario: A client that does not read
- **WHEN** one client stops reading while sessions change, and another client reads
- **THEN** the first one is cut off, and the other one gets every change

#### Scenario: A dead connection
- **WHEN** a client disappears without closing its connection
- **THEN** the hub ends that stream within 40 seconds

### Requirement: An action that is sent again gets the first answer
A request for an action with the key and the body of an earlier request of the same device SHALL get the answer
of the first one, also when that was an error, and the action SHALL NOT run again. While the first one still runs, the
second SHALL wait for it and get the same answer. The order of the fields in the body SHALL NOT matter. The hub SHALL
remember a key for at least 24 hours.

#### Scenario: Sent twice
- **WHEN** a client sends the same action with the same key twice, one after the other
- **THEN** both get the same answer, and the action ran once

#### Scenario: Sent again while the first one runs
- **WHEN** an action takes a second, and the same request arrives again meanwhile
- **THEN** both get the same answer when the first one has finished, and the action ran once

#### Scenario: The first answer was an error
- **WHEN** an action fails, and the same request is sent again
- **THEN** it gets the same error, and the action did not run again

### Requirement: A key is for one request of one device
A key that a device has used SHALL be refused with `IDEMPOTENCY_KEY_REUSED` when it comes again with another
action or another body, and nothing SHALL run. A key SHALL belong to the device that sent it: the same key from another
device SHALL be a new request. A request that was refused before it ran, because it was not signed in, not allowed or
not valid, SHALL NOT use its key up.

#### Scenario: Another body
- **WHEN** a key comes again with a body that differs in one value
- **THEN** the answer is 409 with `IDEMPOTENCY_KEY_REUSED`, and nothing ran

#### Scenario: Another device
- **WHEN** two devices send an action with the same key
- **THEN** it runs once for each

#### Scenario: Refused first
- **WHEN** a request is refused because its body is not valid, and is sent again with the same key and a valid body
- **THEN** the action runs

### Requirement: After a stop in the middle the outcome is unknown
When the hub stopped or was killed while an action ran, a request with the same key SHALL be answered with
`OUTCOME_UNKNOWN` from then on. The hub SHALL NOT run that action again by itself.

#### Scenario: Killed while it ran
- **WHEN** the hub is killed while an action runs, is started again, and the same request arrives
- **THEN** the answer is 409 with `OUTCOME_UNKNOWN`, and the action does not run

## MODIFIED Requirements

### Requirement: The stream says the whole state or that it is gone
A message of the event stream SHALL be one of four: `start`, `snapshot` with every session and every device that the
client may see, `changed` with the whole new state of one entity, or `gone` with the `hubId` and `id` of one. `changed`
and `gone` SHALL name their `topic`, which is `sessions` or `devices`. No message SHALL carry only the fields that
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

#### Scenario: A snapshot has both lists
- **WHEN** a client gets a snapshot
- **THEN** it has `sessions` and `devices`, and each is a list, also when it is empty
