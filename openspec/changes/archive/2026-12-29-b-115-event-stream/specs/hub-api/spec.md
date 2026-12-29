# Spec Delta

## ADDED Requirements

### Requirement: The stream is a WebSocket that names no credential in its address
The event stream SHALL be a WebSocket at `/api/stream`. The request that opens it SHALL pass the same checks of the
address and of the origin as every other request, and one that fails them SHALL get a status and no connection. A
request for that path that is for no WebSocket SHALL get `INVALID_REQUEST`. The hub SHALL NOT read a credential from the
address, a cookie or a header of that request.

#### Scenario: A page of another origin
- **WHEN** a page of another origin, or of another port of this machine, opens a WebSocket to the hub
- **THEN** the answer is 403, and no connection is made

#### Scenario: A name that leads to this machine
- **WHEN** a WebSocket is opened with a `Host` that is not the address of the hub, or with another address as its target
- **THEN** the answer is 403, and no connection is made

#### Scenario: A credential in the address
- **WHEN** a client opens the stream with a valid credential in the query, and sends no first message
- **THEN** it gets no message, and the stream is closed

#### Scenario: A plain request
- **WHEN** a client asks for `/api/stream` with a plain `GET`
- **THEN** the answer is 400 with `INVALID_REQUEST`

#### Scenario: Refused, and the client stays
- **WHEN** the hub refuses a request for a WebSocket, and the client does not hang up
- **THEN** the client has its answer, and the hub has closed the connection

### Requirement: Only the stream is a WebSocket
A client SHALL offer no subprotocol: the hub takes up none, and browsers break the connection then. A request for a
WebSocket at any other path SHALL go through the same checks as a plain one, and one that passes them SHALL get 400, and
nothing SHALL be done. Whoever is refused a WebSocket SHALL go by the status: there may be no body, or one that is no
error of the contract.

#### Scenario: A WebSocket at another path
- **WHEN** a device asks for a WebSocket at the path of a route that it may use
- **THEN** the answer is 400, and the route has done nothing

#### Scenario: A subprotocol
- **WHEN** a browser offers a subprotocol when it opens the stream
- **THEN** the hub takes up none, and the browser breaks the connection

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
The hub SHALL answer a valid `hello` with `start`. When it can go on from the cursor of the client, `start` SHALL say
`resumed` true, and every change after that cursor that this device may see SHALL follow, one message for each, in
order. Otherwise `start` SHALL say `resumed` false and a `snapshot` SHALL follow, which is complete at its cursor. In
both cases nothing that happens afterwards SHALL be missing or come twice.

#### Scenario: A lost connection
- **WHEN** a client loses its connection, three sessions change, and it connects again with its last cursor
- **THEN** `start` says `resumed` true, and it gets those three changes and no snapshot

#### Scenario: Nothing was missed
- **WHEN** a client connects again with its last cursor and nothing has changed
- **THEN** `start` says `resumed` true, and no other message follows until something changes

#### Scenario: A change during the snapshot
- **WHEN** a session changes at the moment in which a client gets its snapshot
- **THEN** the change is in the snapshot or in a message after it, and the client ends with the state of the hub

### Requirement: What was pulled back is not told again
The hub SHALL NOT go on from a cursor when a message after it would show the device more of a session than the device
may see at that moment, because the session was pulled back since or is not shown any more. It SHALL send a snapshot
then.

#### Scenario: Pulled back while the client was away
- **WHEN** the title of a `full` session changes and the session then becomes `local-only` or `status-only`, while a
  device elsewhere with `content` is not connected, and that device connects again with its cursor
- **THEN** `start` says `resumed` false, and the snapshot does not have that title

### Requirement: A cursor is good for one device in one run of the hub
A cursor SHALL be valid only for the run of the hub that made it, and only for the device that got it. For a cursor of
another run or of another device, one that is older than what the hub still keeps, and one that it cannot read, the hub
SHALL send a snapshot. It SHALL NOT refuse a client for a cursor with which its `hello` is valid. A client SHALL NOT be
able to read a number or a count from a cursor.

#### Scenario: After a restart of the hub
- **WHEN** the hub is stopped and started, and a client connects with a cursor from before
- **THEN** `start` says `resumed` false, and a snapshot follows

#### Scenario: Of another device
- **WHEN** a client signs in again, as a new device, and sends the cursor that it got before
- **THEN** `start` says `resumed` false, and a snapshot follows

#### Scenario: Too old
- **WHEN** more has changed since the cursor of a client than the hub keeps
- **THEN** `start` says `resumed` false, and a snapshot follows

#### Scenario: A text that cannot be a cursor
- **WHEN** the cursor in a `hello` is an empty text, or so long that the message is larger than 4 kB
- **THEN** the stream is closed as for any such `hello`, with 4400 or with 1009

#### Scenario: A cursor that somebody made up
- **WHEN** a client sends a text as its cursor that no hub made
- **THEN** `start` says `resumed` false, and a snapshot follows

### Requirement: The hub decides what a device sees of a session
A device SHALL get a session only when it has the scope `status`, and when it is on this machine or the session is not
`local-only`. `title` and `branch` SHALL be `null` unless the device has the scope `content` and is on this machine or
the session is `full`. `project` SHALL go with the status. A session whose sensitivity nobody set SHALL be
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
For a change of something that a device may not see, before and after, the hub SHALL send that device no message. For a
change that leaves what the device sees as it was, it SHALL send none either. When a device may not see something any
more that it could see, it SHALL get `gone`, and when it may see it now, `changed`. A device SHALL NOT be able to count
the changes that it did not get. A place in the stream without a message SHALL be normal for a client.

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
- **THEN** it gets `gone` for that session, or a snapshot without it, and nothing that the session had in between

### Requirement: A device that signs in shows up on every screen
The stream SHALL have a topic `devices` with the scope `admin`. Its entity SHALL say of a device its `hubId`, `id`, kind
of client, `place`, `scopes` and when it was added (`null` when that is not known), and SHALL NOT hold a credential or
anything made from one. When a device is added, every stream of a device with `admin` SHALL get `changed` for it. A
snapshot SHALL hold every device for a device with `admin`, and none for any other.

#### Scenario: A browser signs in
- **WHEN** a dashboard has a stream, and another browser signs in
- **THEN** the dashboard gets `changed` on `devices` with the new device, and no credential is in it

#### Scenario: A screen that was off
- **WHEN** a browser signs in while a dashboard is not connected, and the dashboard connects again
- **THEN** it gets the new device, with the time at which it was added

#### Scenario: Without admin
- **WHEN** a device with `status` and without `admin` gets a snapshot
- **THEN** its list of devices is empty, and it gets no message when a device signs in

### Requirement: A stream has limits
The hub SHALL close a stream whose first message is larger than 4 kB, with the code 1009. It SHALL accept a limited
number of connections to the stream, and SHALL close one more with 1013. It SHALL cut a connection whose client reads so
slowly that more than a megabyte waits for it. None of these SHALL keep another client from getting its messages.

#### Scenario: A client that does not read
- **WHEN** one client stops reading while sessions change, and another client reads
- **THEN** the first one is cut off, and the other one gets every change

#### Scenario: Too many
- **WHEN** a client opens a stream while as many are open as the hub accepts
- **THEN** its stream is closed with 1013, and the others go on

## MODIFIED Requirements

### Requirement: The stream says the whole state or that it is gone
A message of the event stream SHALL be one of four: `start`, `snapshot` with every session and every device that the
client may see, `changed` with the whole new state of one entity, or `gone` with the `hubId` and `id` of one. `changed`
and `gone` SHALL name their `topic`. No message SHALL carry only the fields that changed. The hub SHALL send one message
for each change, and SHALL NOT put several changes of one entity into one.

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

### Requirement: A credential travels in the Authorization header
A client SHALL send the credential of its device as `Authorization: Bearer <credential>`, exactly once, with every
request. On the event stream it SHALL send it in its first message instead, and nowhere else. The hub SHALL accept a
credential in no other place: not in the path, the query, the body of a request or a cookie. The hub SHALL set no
cookie. A credential is a text that only the hub understands: a client SHALL send it back unchanged and read nothing
from it.

#### Scenario: In the query
- **WHEN** a request has a valid credential in its query and none in `Authorization`
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: Two credentials
- **WHEN** a request has two `Authorization` headers
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: A header on the stream
- **WHEN** a client opens the stream with a valid `Authorization` header and sends no first message
- **THEN** it gets no message, and the stream is closed with 4401
