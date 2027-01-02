# hub-api Specification

## Purpose

What the author of a client of the hub can rely on: the form and the meaning of everything that the hub and its
clients send each other, and who gets in. A client is the dashboard, `mctl`, an agent hook or an app with a build of its
own. The hub serves its health, the sign-in of a browser, the event stream and the page of the dashboard with its files so
far. Which sessions the stream has is in `hub`.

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
scope. The public routes SHALL be the health route and the sign-in route, and no other. A hub with a route that
declares neither a scope of the contract nor that it is public SHALL NOT start, and SHALL name that route. Neither SHALL
a hub with two routes of the same method and path; it SHALL name both.

#### Scenario: The list of public routes
- **WHEN** somebody lists the routes of the contract that need no scope
- **THEN** the list is the health route and the sign-in route

#### Scenario: A route without a scope
- **WHEN** a hub is started with a route whose scope is missing or is no scope of the contract
- **THEN** it does not start, and the message names the route

#### Scenario: Two routes for one request
- **WHEN** a hub is started with two routes of the same method and path, one with a scope and one public
- **THEN** it does not start, and the message names both

### Requirement: An action carries an idempotency key
The body of every action SHALL have an `idempotencyKey`, a UUID that the client makes once per intent and sends again
when it repeats the same request. A body without one, or with a field that the action does not have, SHALL NOT be
valid. The sign-in is no action: nobody is signed in yet whom a key could belong to.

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

### Requirement: The hub listens on this machine only
The hub SHALL listen on `127.0.0.1` and on no other address. Its address SHALL be `http://127.0.0.1:<port>`; a client
SHALL NOT use the name `localhost`, which can lead to another program.

#### Scenario: From another machine
- **WHEN** another machine connects to the port of the hub
- **THEN** no connection is made

### Requirement: Health says that the hub works
`GET /api/health` SHALL be answered without a credential, with `status` "ok" and `contractVersion`, and nothing else,
whether the request carries a credential or not. `HEAD` on it, as on every route for `GET`, SHALL be answered in the
same way without the body.

#### Scenario: Health
- **WHEN** a client reads the health of a running hub
- **THEN** the status is 200, and the body has these two fields only

#### Scenario: Only whether it answers
- **WHEN** a client sends `HEAD /api/health`
- **THEN** the status is 200, and there is no body

### Requirement: The hub sends only what the contract has
Every answer of a route SHALL be valid for the shape that the route declares, without any other field. When the hub
cannot make such an answer, it SHALL send the error `INTERNAL`. The page of the dashboard and its files are no routes:
they are sent as they were built.

#### Scenario: A field too many
- **WHEN** the hub has more data for an answer than the shape has fields
- **THEN** the client does not get the other fields

### Requirement: Every failed request gets an error of the contract
A request of a signed-in device for a route that does not exist, also one with another method, SHALL be answered with
`NOT_FOUND`. A fault of the hub SHALL be answered with `INTERNAL`, without its details. No message SHALL quote anything
of the request: it may say what was expected, such as the address of the hub.

#### Scenario: An unknown route
- **WHEN** a signed-in client asks for a path that no route has
- **THEN** the answer is 404 with `NOT_FOUND`, and the message does not repeat the path

#### Scenario: Another method
- **WHEN** a signed-in client sends `POST /api/health`
- **THEN** the answer is 404 with `NOT_FOUND`

### Requirement: What is refused before a route gets a status only
What the hub refuses before it can compare the address of a request SHALL get at most a status, without a body: what is
not valid HTTP, a request without any `Host`, a `Host` or a target that is no address at all, a target with an encoded
way up (`%2e%2e`), `OPTIONS *`, an `Expect` other than `100-continue`, and headers that are too long. `CONNECT` SHALL
get no answer at all: the connection is closed.

#### Scenario: No Host
- **WHEN** a client sends a request without `Host`
- **THEN** the answer is 400, without a body

#### Scenario: A Host that is none
- **WHEN** a client sends a `Host` with a space in it
- **THEN** the answer is 400, without a body

### Requirement: A body is JSON and says so
A route that takes a body SHALL read it only with the content type `application/json`, up to 64 kB. Any other content
type, a missing one, a larger body, a body that is not JSON and one that does not fit its shape SHALL be answered with
`INVALID_REQUEST`, and nothing SHALL be done. The message SHALL name what was expected, and SHALL NOT quote the names or
the values that were sent.

#### Scenario: A form on a website
- **WHEN** a website sends valid JSON with the content type `text/plain`, which a browser allows without asking the hub
- **THEN** the answer is 400 with `INVALID_REQUEST`, and nothing is done

#### Scenario: A field that is not known
- **WHEN** a body has a field that its shape does not have
- **THEN** the message says that there is one, and does not name it

### Requirement: The routes are published as OpenAPI
The repository SHALL hold one OpenAPI 3.1 file with every route of the contract: its method, its path, the scope it
needs or that it is public, its body, its answer and the form of an error. It SHALL say how a credential is sent. It
SHALL be made from the contract, and its version SHALL be that of the contract.

#### Scenario: A client in another language
- **WHEN** somebody generates a client from the file
- **THEN** it has the health route with its answer, sends the credential as the hub expects it, and needs no other file

### Requirement: A request names the hub by its own address
The hub SHALL answer a request only when its `Host` header is there exactly once and is `127.0.0.1:<port>`, with the
port that the hub listens on, and when its target is a path or names that same address. Any other request SHALL be
refused with `NOT_ALLOWED`, whatever route it asks for and whatever credential it carries. The name `localhost` SHALL be
refused too, and so SHALL a target with a user name in it. On port 80 the port is left out, as every HTTP client does.

#### Scenario: A name that leads to this machine
- **WHEN** a page under another name, which leads to `127.0.0.1`, asks the hub for its health
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: Two Host headers
- **WHEN** a request has the right `Host` and a second one, in either order
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: Another address as the target
- **WHEN** the first line of a request names another host than its `Host` header
- **THEN** the answer is 403 with `NOT_ALLOWED`

### Requirement: A page of another origin gets nothing
The hub SHALL refuse with `NOT_ALLOWED` a request whose `Origin` header is not exactly `http://127.0.0.1:<port>` or is
there more than once, or whose `Sec-Fetch-Site` header is neither `same-origin` nor `none`. This SHALL hold for every
route, the public ones too, and for a page on another port of this machine; the one exception is the page of the
dashboard at `/`. A request with neither header SHALL NOT be refused for that. No answer SHALL allow another origin.

#### Scenario: A website reads the health
- **WHEN** a page of another site asks for `GET /api/health`, with or without `Origin`
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A page on another port
- **WHEN** a page that another program serves on `127.0.0.1` sends a request to the hub
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A page asks first
- **WHEN** a page of another origin sends the request with which a browser asks whether it may send a header
- **THEN** the answer is 403, and no header of it allows anything

#### Scenario: A program that is no browser
- **WHEN** a request for the health has neither `Origin` nor `Sec-Fetch-Site`
- **THEN** it is answered

#### Scenario: The page from a link
- **WHEN** a browser follows a link on another site to `/` of the hub
- **THEN** the page is answered, and it has no credential until the user signs that browser in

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

### Requirement: Without a valid credential only the public routes answer
A request without a credential that the hub knows SHALL be answered with `NOT_SIGNED_IN`, unless its route is public or
it asks for the page of the dashboard or one of its files. This SHALL hold for a path that no route and no file of the
page has too, so that only a signed-in device learns which routes exist. The answer SHALL name the scheme `Bearer` in
`WWW-Authenticate`. A client that gets `NOT_SIGNED_IN` SHALL get a new credential in the way it got the first one.

#### Scenario: No credential
- **WHEN** a request for a route with a scope has no `Authorization` header
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, and nothing is done

#### Scenario: A credential that the hub does not know
- **WHEN** a request carries a credential that was never issued, or whose device was removed
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: An unknown route, not signed in
- **WHEN** a request without a credential asks for a path that no route has
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: The page, not signed in
- **WHEN** a browser without a credential asks for `/`
- **THEN** the page is answered

### Requirement: A route answers only a device with its scope
A route that declares a scope SHALL be answered only when the device of the credential has exactly that scope. Any
other device SHALL get `NOT_ALLOWED`, and nothing SHALL be done. No scope SHALL stand in for another one.

#### Scenario: Without the scope
- **WHEN** a device with `status` and `content` sends a request to a route that needs `approve`
- **THEN** the answer is 403 with `NOT_ALLOWED`, and nothing is done

#### Scenario: Admin alone
- **WHEN** a device with only `admin` asks a route that needs `status`
- **THEN** the answer is 403 with `NOT_ALLOWED`

### Requirement: A browser signs in with a one-time code
`POST /api/sign-in` SHALL be public. Its body SHALL be `code` and nothing else, without an idempotency key. For a code
that the hub handed out over its local channel, the answer SHALL be a new `credential` and its `device`, with the place
`this-machine` and the scopes `status`, `content`, `approve`, `control` and `admin`. A code SHALL work once and for at
most 60 seconds, and not after the hub has stopped. Any other code SHALL be answered with `NOT_SIGNED_IN`.

#### Scenario: A fresh code
- **WHEN** a page sends a code that the hub handed out a moment ago
- **THEN** the answer has a credential, and a request with it is answered as that device

#### Scenario: The same code again
- **WHEN** a code that was traded once is sent again
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, and no device is made

#### Scenario: An old code
- **WHEN** a code is sent more than 60 seconds after it was handed out
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: From a page of another origin
- **WHEN** a page of another origin sends a valid code
- **THEN** the answer is 403 with `NOT_ALLOWED`, and the code still works for the page of the hub

### Requirement: A credential is handed out only when it is saved
When the hub cannot save the device of a new credential, it SHALL answer `INTERNAL` and SHALL NOT hand the credential
out. The code SHALL stay good for the rest of its time.

#### Scenario: A full disk
- **WHEN** a page sends a valid code, and there is no room for the new device
- **THEN** the answer is 500 with `INTERNAL` and has no credential, and the same code works when there is room again

### Requirement: At most eight codes are open
At most eight one-time codes SHALL be valid at the same time. A ninth SHALL take the place of the oldest.

#### Scenario: One too many
- **WHEN** the hub hands out nine codes within a minute, and none of them was traded
- **THEN** the first one is answered with `NOT_SIGNED_IN`, and the other eight work

### Requirement: The command line gets no way to approve
The credential that `mctl` gets SHALL have the scopes `status` and `content`, and the place `this-machine`. It SHALL
NOT have `approve` or `control`.

#### Scenario: Approving with the credential of mctl
- **WHEN** a program sends a request with the credential of `mctl` to a route that needs `approve`
- **THEN** the answer is 403 with `NOT_ALLOWED`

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

### Requirement: An action that is sent again gets the first answer
A request for an action with the key and the body of an earlier request of the same device SHALL get the answer of the
first one, also when that was an error, and the action SHALL NOT run again. While the first one still runs, the second
SHALL wait for it and get the same answer. The order of the fields in the body SHALL NOT matter. The hub SHALL remember
a key for at least 24 hours.

#### Scenario: Sent twice
- **WHEN** a client sends the same action with the same key twice, one after the other
- **THEN** both get the same answer, and the action ran once

#### Scenario: Sent again while the first one runs
- **WHEN** an action takes a second, and the same request arrives again meanwhile
- **THEN** both get the same answer when the first one has finished, and the action ran once

#### Scenario: The first answer was an error
- **WHEN** an action fails, and the same request is sent again
- **THEN** it gets the same error, and the action did not run again

#### Scenario: A fault of the hub
- **WHEN** an action ends with `INTERNAL`
- **THEN** the message says that it may have been done and that the same request can be sent again safely, or, when the
  action had not begun, that nothing was done with this request

### Requirement: A key is for one request of one device
A key that a device has used SHALL be refused with `IDEMPOTENCY_KEY_REUSED` when it comes again with another action or
another body, and nothing SHALL run. A key SHALL belong to the device that sent it: the same key from another device
SHALL be a new request. A request that was refused before it ran, because it was not signed in, not allowed or not
valid, SHALL NOT use its key up.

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

### Requirement: The hub serves the page of the dashboard
The hub SHALL answer `GET` and `HEAD` for `/` with the page of the dashboard, and for the path of every file of that
page with that file, each with the content type of its kind: a script, a style, a font, an image as SVG, PNG or icon,
a text, and the manifest of the app as `application/manifest+json`. It SHALL answer nothing else outside of `/api`:
any other path there is treated as a route that does not exist. The page SHALL be the one of the version of the hub.

#### Scenario: The page
- **WHEN** a browser asks the hub for `/`
- **THEN** the answer is 200 with the page as HTML

#### Scenario: A file of the page
- **WHEN** the page asks for a script, a style, a font or an image that it names
- **THEN** the answer is 200 with that file and its content type

#### Scenario: The manifest and its icons
- **WHEN** a browser asks for the manifest that the page names, and for an icon that the manifest names
- **THEN** each answer is 200, the first as `application/manifest+json` and the second as `image/png`

#### Scenario: A path that is no file of the page
- **WHEN** a request without a credential asks for a path outside of `/api` that the page does not have
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, as for a route that does not exist

#### Scenario: Another method
- **WHEN** a request without a credential sends `POST` to `/`
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

### Requirement: The page is reached by a link, and its files only by the page
The hub SHALL answer `/` without a credential, also for a request with `Sec-Fetch-Site` other than `same-origin` or
`none`, because a browser comes to it from a file or a link before it has a credential. The files of the page SHALL be
answered without a credential too, and SHALL be refused with `NOT_ALLOWED` for a request of another origin, as every
public route. Both SHALL be refused with `NOT_ALLOWED` for a request that does not name the hub by its own address.

#### Scenario: From a local file
- **WHEN** a browser is led to `/` by a file on this machine, and marks the request as `cross-site`
- **THEN** the answer is 200 with the page

#### Scenario: A script of the page, asked by another site
- **WHEN** a page of another origin asks for a file of the page
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A name that leads to this machine
- **WHEN** a browser asks for `/` under another name that leads to `127.0.0.1`
- **THEN** the answer is 403 with `NOT_ALLOWED`

### Requirement: The page cannot be framed and runs only what the hub serves
The answer for `/` SHALL carry a content policy that allows scripts, styles, images, fonts and connections of the
origin of the hub only, no inline script, no inline style and no evaluated text, and no page that shows it in a frame.
Every file of the page SHALL be marked so that a browser takes it only as its declared type, and so that a page of
another origin cannot load it.

#### Scenario: In a frame of another page
- **WHEN** a page of another origin shows the dashboard in a frame
- **THEN** the browser shows nothing of it

#### Scenario: The page as it is built
- **WHEN** a browser loads the page from the hub, signs in and opens the stream
- **THEN** the browser reports nothing that the policy refused

### Requirement: A browser never shows a page that is older than its hub
Every answer for the page and its files SHALL tell the browser to ask the hub again before it uses a copy that it
kept, and SHALL carry a mark of its content, so that the answer for an unchanged file has no body. The page SHALL
register no service worker.

#### Scenario: After an update
- **WHEN** a hub is replaced by one of another version, and a browser that has loaded the page before loads it again
- **THEN** it shows the page of the new version

#### Scenario: Nothing has changed
- **WHEN** a browser asks again for a file that it has, with the mark of its copy
- **THEN** the answer is 304 without a body

### Requirement: The page names the version of its hub
The page that the hub serves SHALL carry the version of that hub, in a place that the page can read before it is signed
in. The health SHALL NOT name the version, as before.

#### Scenario: A hub of a checkout
- **WHEN** a browser loads the page from the hub of a checkout
- **THEN** the version in the page ends with `-dev`

### Requirement: The page and its files are no routes of the contract
The page of the dashboard and its files SHALL NOT be routes: they have no scope and no shape, they are not in the
OpenAPI file, and a client is not written against them. What this specification says of a route, of its scope and of
the shape of its answer SHALL NOT apply to them. What it says of a request SHALL apply: the address of the hub, and for
the files the origin. A request for them that the hub refuses SHALL get an error of the contract, as any other.

#### Scenario: The list of public routes
- **WHEN** somebody lists the routes of the contract that need no scope, while the hub serves a page
- **THEN** the list is the health route and the sign-in route, as before

#### Scenario: A file of the page, refused
- **WHEN** a page of another origin asks for a file of the page
- **THEN** the answer is the error `NOT_ALLOWED` of the contract, as JSON

### Requirement: A hub without a page says so in place of the page
A hub that has no page SHALL answer `/` with the status 503 and a text for a person that says how to get a page. This
SHALL be the one answer of the hub that is neither a shape nor an error of the contract.

#### Scenario: No page
- **WHEN** a browser asks a hub without a page for `/`
- **THEN** the status is 503, and the text says how to get a page

### Requirement: The first message of the stream says when the hub was started
`start` SHALL have a time `startedAt`: when this hub was started. It SHALL be the same in every `start` for as long as
that hub runs, and a hub that is started later SHALL have a later one. A client can tell by it whether a notice comes
from the start that it knows.

#### Scenario: Two streams of one hub
- **WHEN** a device opens a stream, loses it and opens another one
- **THEN** both `start` messages have the same `startedAt`

#### Scenario: After a new start
- **WHEN** the hub is stopped and started again, and that device sends `hello`
- **THEN** `startedAt` is later than before

### Requirement: The first message of the stream says whether the hub is a demo
`start` SHALL have the field `demo`: true when the sessions of this hub are made up, and false otherwise. It SHALL be
the same for every device and for as long as the hub runs. A client SHALL NOT show a session of a hub whose `start`
has `demo` true without saying that it is made up.

#### Scenario: A demo hub
- **WHEN** a device sends `hello` to a hub that was started with `--demo`
- **THEN** `start` has `demo` true

#### Scenario: A real hub
- **WHEN** a device sends `hello` to a hub that was started without it
- **THEN** `start` has `demo` false

#### Scenario: A start without the field
- **WHEN** a `start` has no `demo`
- **THEN** it is not valid

### Requirement: The page of a demo hub carries that it is one
The hub SHALL write into the page whether it is a demo, where it writes its version, so that the page knows before it
is signed in. The title of the page and the name of the app in the manifest that it serves SHALL be "m-control demo", and
those of any other hub "m-control".

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in loads `/` of a demo hub
- **THEN** the page that it gets says that its hub is a demo, and the page of a hub without `--demo` says that it is
  not

#### Scenario: The manifest
- **WHEN** a browser asks a demo hub for the manifest that the page names
- **THEN** the name and the short name in it are "m-control demo", and everything else is as from any other hub

#### Scenario: The tab
- **WHEN** the page of a demo hub and that of a real one are open next to each other, signed in or not
- **THEN** the tab of the demo is titled "m-control demo", and the other one "m-control"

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

### Requirement: A route that reads can take a checked query
A `GET` route SHALL be able to declare the parameters of its query, each a text with a shape. The hub SHALL refuse with
`INVALID_REQUEST` a request whose query has a name that the route does not declare, a name twice, or a value that does
not have its shape, and a query for a route that declares none. The message SHALL NOT quote a name or a value that was
sent. The description of the contract SHALL list the parameters of each route.

#### Scenario: A name that the route does not know
- **WHEN** a request for the conversation of a session has a parameter `path` in its query
- **THEN** it is refused with `INVALID_REQUEST`, and neither the message nor the log of the hub has the word `path` from it

#### Scenario: A name twice
- **WHEN** a request names `session` twice
- **THEN** it is refused with `INVALID_REQUEST`

#### Scenario: A route without a query
- **WHEN** a request for the health of the hub has a query
- **THEN** it is refused with `INVALID_REQUEST`

### Requirement: No answer of the API is kept by a browser
Every answer of a route of the contract SHALL say `cache-control: no-store`, also one that refuses.

#### Scenario: A conversation
- **WHEN** a browser gets the conversation of a session
- **THEN** the answer says `no-store`

### Requirement: The conversation of a session is asked for by the id of the session
The contract SHALL have one route that gives a part of the conversation of a session, a `GET` with the scope `content`.
Its query SHALL name the session by its id, and MAY name one cursor: `before`, for what is older, or `after`, for what
is newer. With both, the request SHALL NOT be valid. Without a cursor the answer SHALL be the end of the conversation.
No path, no folder and no name of a file SHALL be a part of a request.

#### Scenario: The first request
- **WHEN** a device asks for a session without a cursor
- **THEN** it gets the latest entries, a cursor for older ones and a cursor for newer ones

#### Scenario: Nothing is new
- **WHEN** a device asks with the cursor `after` of its last answer and nothing was said since
- **THEN** the answer has no entry, and the same place as its cursor for newer ones

#### Scenario: Both cursors
- **WHEN** a request names `before` and `after`
- **THEN** it is refused with `INVALID_REQUEST`

### Requirement: Nothing is skipped when a client asks for what is newer
An answer to `after` SHALL have the entries that follow the cursor, the oldest first. When not all of them fit into
one answer, it SHALL say that there is more, and its cursor for newer ones SHALL be the place where it stopped, so that
the next request goes on there.

#### Scenario: A tab that was hidden for an hour
- **WHEN** a device asks with a cursor `after` behind which 700 entries were said
- **THEN** it gets the first 200 of them and the word that there is more, and after three more requests it has all 700
  once, in order

### Requirement: Only a signed-in browser of this machine gets a conversation
The hub SHALL give the conversation of a session only to a browser that is signed in, has the scope `content`, is on
this machine, and gets that session on the stream. For every other device that has the scope, and for an id that no
session has, the answer SHALL be `NOT_FOUND`, with the same message. The hub SHALL decide this again right before it
answers. The stream SHALL carry no text and no entry of a conversation.

#### Scenario: A device without content
- **WHEN** a device with `status` and without `content` asks for the conversation of a session
- **THEN** it is refused with `NOT_ALLOWED`, as for every route whose scope it does not have

#### Scenario: A device elsewhere and a session that is full
- **WHEN** a device elsewhere with `content` asks for the conversation of a session whose sensitivity is `full`
- **THEN** it gets `NOT_FOUND`

#### Scenario: The command line
- **WHEN** `mctl` asks for the conversation of a session with its own credential
- **THEN** it gets `NOT_FOUND`

#### Scenario: A session that is not there
- **WHEN** a browser on this machine asks for an id that no session has
- **THEN** it gets `NOT_FOUND`, with the message that a hidden session gets

#### Scenario: A device that is removed while its request waits
- **WHEN** a browser is removed while its request waits for another read to end
- **THEN** it gets no entry

### Requirement: A conversation is entries that do not depend on an agent
A part of a conversation SHALL be a list of entries in its order. An entry SHALL have a kind, an id that is the same in
every answer until the conversation is reset, and a time or `null`. The kinds SHALL be `said`, `call`, `result` and
`note`. No field SHALL be named after a word of one agent, and no entry SHALL hold what a tool was given as a whole,
what it gave back, or the thinking of a model.

#### Scenario: An answer and a call
- **WHEN** an agent says something and then calls a tool that answers
- **THEN** the part has a `said`, a `call` and a `result`, in this order, and each has the same id in the next answer

### Requirement: What each kind of entry says
A `said` SHALL say who said it, the text, how many characters its end lacks, and whether it is the error that ended a
turn. A `result` SHALL name its call and say `ok`, `failed`, `refused` or `null`. A `note` SHALL be `interrupted`,
`summarised` or `too-large`.

#### Scenario: A result in a later answer
- **WHEN** a call is in one answer and its result comes a minute later
- **THEN** the later answer has a `result` with the id of that call

### Requirement: A call says what the agent does
A `call` SHALL say what the agent does (`read`, `edit`, `run`, `search`, `fetch`, `ask`, `delegate`, `plan` or
`other`), the name of the tool, and what it is about in one line or `null`. For a command and a plan it SHALL also have
the whole text with its line breaks, and how many characters its end lacks. For `ask` it SHALL have each question with
its heading, and each choice with its label and its description.

#### Scenario: A tool that nobody knows
- **WHEN** an agent calls a tool that m-control has no word for
- **THEN** the entry is a `call` that does `other`, with the name of the tool and `null` for what it is about

#### Scenario: A command of three lines
- **WHEN** the agent runs a command whose first line is a comment and whose second line removes a folder
- **THEN** the entry has the first line as what it is about, and all three lines as its whole text

#### Scenario: A question
- **WHEN** the agent asks the user one question with two choices
- **THEN** the entry is a `call` that does `ask`, with the question, its heading, and the label and the description of
  both choices

### Requirement: An answer says whether the conversation can be read
An answer SHALL say one of: the conversation was read; m-control cannot read one for this kind of session; the session
has none yet; or it could not be read this time. None of the last three SHALL be an error of the contract. An answer
SHALL also say whether it begins the conversation anew, so that the client drops what it has, and SHALL have a cursor
for older entries, or `null` at the beginning of the conversation.

#### Scenario: A session of an agent without a reader of conversations
- **WHEN** a device asks for the conversation of such a session
- **THEN** the answer is valid, has no entry, and says that m-control cannot read one

### Requirement: A cursor is checked as what a stranger sent
A cursor SHALL have one fixed shape, a short digest and a number, and a request with another one SHALL be refused
with `INVALID_REQUEST`. No part of a cursor SHALL become a part of a path, and it SHALL select nothing but a place in
the log of the session that the request names. A cursor of that shape that does not fit this log SHALL give an answer
that begins the conversation anew, and no error.

#### Scenario: A cursor that is a path
- **WHEN** a request has `../../x` as its cursor
- **THEN** it is refused with `INVALID_REQUEST`, and no file is looked at

#### Scenario: A place beyond the end
- **WHEN** a cursor of the right shape names a place that the log does not have
- **THEN** the answer begins the conversation anew

#### Scenario: After a restart of the hub
- **WHEN** a device asks with a cursor that it got before the hub was started again, and the log is the same
- **THEN** the answer goes on from that place

### Requirement: An answer with a conversation has limits
An answer SHALL have at most 200 entries and 1 MB of text. The text of a `said` SHALL have at most 512 kB and the whole
text of a call 64 kB; a longer one SHALL be cut at its end, and the entry SHALL say by how many characters. What a call
is about SHALL have at most 300 characters and one line. When not every entry fits, an answer without `after` SHALL
leave the older ones for the next request, and never the latest.

#### Scenario: A long turn
- **WHEN** the end of a conversation has 500 entries
- **THEN** the answer has the latest 200 and a cursor for older ones

#### Scenario: A text above the limit
- **WHEN** one message has 600 kB of text
- **THEN** its entry has the first 512 kB and says how many characters are missing

### Requirement: A question has limits, and every limit is published
An `ask` SHALL have at most ten questions with ten choices each, and each of their texts SHALL have a limit. The entry
SHALL say how many characters its questions lack. The contract SHALL publish all limits of a conversation as a table.

#### Scenario: Eleven questions
- **WHEN** an agent asks eleven questions at once
- **THEN** the entry has the first ten, and counts the characters of the last one as missing

### Requirement: The text of a conversation cannot draw over the page
In every text of an entry, the hub SHALL replace each control character other than a line break and a tab, and each
character that changes the direction of text, with the replacement character. It SHALL send text as text: no part of
an entry SHALL be markup that a client is meant to run or to load.

#### Scenario: A text that turns itself around
- **WHEN** a message has a character that overrides the direction of text
- **THEN** the entry has the replacement character in its place

### Requirement: Two actions ask the hub to show where a session runs and to open its folder
The hub SHALL have one action that brings the program that a session runs in to the front, and one that opens the
folder of a session in the file manager of the system, in front. Both SHALL need the scope `control`. The body of each SHALL be
the idempotency key and the id of the session, and nothing else: a body with a path, a command, the name of a program
or any other field SHALL be refused with `INVALID_REQUEST`, and nothing SHALL be started.

#### Scenario: A body with a path
- **WHEN** a browser sends the action for the folder with one more field that holds a path
- **THEN** it gets `INVALID_REQUEST`, and no program is started

#### Scenario: The two are told apart
- **WHEN** a browser has sent each action once
- **THEN** the audit has two records with two names of an action

### Requirement: Only a signed-in browser of this machine may send them
The hub SHALL run these actions only for a browser that is signed in, has the scope `control`, is on this machine,
and gets all of that session on the stream. For every other device that has the scope, and for an id that no session
has, the answer SHALL be `NOT_FOUND`, with the same message. The hub SHALL decide this again right before it starts
anything.

#### Scenario: The command line
- **WHEN** `mctl` sends one of the actions with its own credential
- **THEN** it is refused with `NOT_ALLOWED`, as for every route whose scope it does not have

#### Scenario: A device elsewhere
- **WHEN** a device elsewhere with `control` sends one of the actions for a session whose sensitivity is `full`
- **THEN** it gets `NOT_FOUND`, and nothing is started

#### Scenario: A session that is not there
- **WHEN** a browser on this machine sends one of the actions with an id that no session has
- **THEN** it gets `NOT_FOUND`, with the message that a hidden session gets

### Requirement: The answer says in one word what happened
The answer to each of the two actions SHALL name the hub, the session, an outcome and a program, and every field SHALL
always be there. The outcome SHALL be one of: `shown`, `behind`, `asked`, `not-found`, `no-folder`, `not-local`,
 `ended`, `not-here`, `demo`, `busy`, `late`, `failed`. The program SHALL be one of `windows-terminal`, `vscode`,
`desktop`, `console`, `other`, `file-manager`, or null when none was found. Each of these outcomes SHALL be an answer
and no error.

#### Scenario: A session that has ended
- **WHEN** a browser sends one of the actions for a session that the board still shows as ended
- **THEN** the outcome is `ended`, and nothing is started

#### Scenario: Another one runs
- **WHEN** a browser sends one of the actions with a new key while an earlier one has not answered yet
- **THEN** the outcome is `busy`, and nothing more is started

### Requirement: The answer never claims that a window is in front
For both actions the outcome SHALL be `shown` only when the system has said, after the request, that the very window
that was asked for has the focus: the window of the session, or the new window of the file manager. Another window
of the same program SHALL NOT count. When the system says that another window has the focus, the outcome SHALL be
`behind`. When nobody could tell, it SHALL be `asked`.

#### Scenario: The system keeps the window behind
- **WHEN** a browser sends the action for the window, and the system leaves another program in front
- **THEN** the outcome is `behind`

#### Scenario: The window comes
- **WHEN** a browser sends the action for the window, and that window has the focus afterwards
- **THEN** the outcome is `shown`, with the word for its program

#### Scenario: A plain console
- **WHEN** a session runs in a plain console, and that console has the focus after the request
- **THEN** the outcome is `shown`

#### Scenario: The folder opens behind
- **WHEN** a browser sends the action for the folder, and the new window of the file manager stays behind
- **THEN** the outcome is `behind`

### Requirement: No path and no title is in an answer
An answer to these actions, and the message of an error about them, SHALL hold no folder, no part of a path, no title
of a window and no name of a program that is not in the list of the contract.

#### Scenario: A folder with a marked name
- **WHEN** the folder of a session has a marked text in its name, and a browser sends both actions for it
- **THEN** no answer has that text

### Requirement: A request that is sent again starts nothing
A request for one of these actions that comes again with the same key SHALL get the first answer, and the hub SHALL
start no program for it.

#### Scenario: The same key twice
- **WHEN** a browser sends the action for the folder twice with the same key
- **THEN** one window of the file manager opens, and both answers are the same

### Requirement: A hook reports an event of a session
The route `POST /api/hook-event` SHALL need the scope `ingest`, and SHALL be the only route that does. Its body SHALL
have the `harness`, the `event`, the `sessionId` that the agent gives its session, or `null`, and a `kind`, or `null`.
The harness SHALL be a word of a list. The other three SHALL be words of a fixed shape: letters, digits, `_` and `-`,
128 characters at most. A body with another field SHALL NOT be valid.

#### Scenario: An event of Claude Code
- **WHEN** a device with `ingest` sends the harness `claude`, the event `PermissionRequest` and the id of a session
- **THEN** the answer is 200

#### Scenario: A text in place of a word
- **WHEN** the `event` of a body has a space in it
- **THEN** the answer is 400 with `INVALID_REQUEST`, and the message quotes nothing of the body

#### Scenario: A field too many
- **WHEN** a body also has a field `prompt`
- **THEN** the answer is 400 with `INVALID_REQUEST`, and the message does not name that field

#### Scenario: A name that the hub does not know
- **WHEN** the `event` is a word of the right shape that this hub knows for no harness
- **THEN** the answer is 200, and no session changes

### Requirement: A hook event carries no content
The body of a hook event SHALL have no field for a text, a path, a title or the name of a tool, and SHALL be refused
above 1 kB. The answer SHALL say only that the event was taken, and nothing about any session.

#### Scenario: More than a kilobyte
- **WHEN** a body of 2 kB is sent to the route
- **THEN** the answer is 400 with `INVALID_REQUEST`

#### Scenario: A session that nobody has
- **WHEN** an event names a session that the hub does not show
- **THEN** the answer is the same as for one that it shows

### Requirement: A hook event is no action
A hook event SHALL have no `idempotencyKey`. The hub SHALL keep neither the request nor its answer, and SHALL write no
record of it to the audit. The same event sent twice SHALL have the effect of one.

#### Scenario: Sent twice
- **WHEN** the same event is sent twice
- **THEN** both are answered with 200, and the session is as after the first

#### Scenario: The audit
- **WHEN** a hundred events were sent
- **THEN** the audit has no record of them, and the store has nothing of them

### Requirement: Only a hook sends a hook event
A device without the scope `ingest` SHALL be answered with `NOT_ALLOWED` on this route, also the command line and a
browser with every other scope. A device with only `ingest` SHALL be refused on every other route and on the stream.

#### Scenario: A browser
- **WHEN** a signed-in browser with `status`, `content`, `control` and `admin` sends a hook event
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A hook asks for a conversation
- **WHEN** a request with the credential of the hooks asks for the conversation of a session
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A page of another origin
- **WHEN** a page of another origin sends a hook event, with or without a credential
- **THEN** the answer is 403, as for every route
