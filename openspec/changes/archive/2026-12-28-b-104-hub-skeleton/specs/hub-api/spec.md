# Spec Delta

## ADDED Requirements

### Requirement: The hub listens on this machine only
The hub SHALL listen on `127.0.0.1` and on no other address. Its address SHALL be `http://127.0.0.1:<port>`; a client
SHALL NOT use the name `localhost`, which can lead to another program.

#### Scenario: From another machine
- **WHEN** another machine connects to the port of the hub
- **THEN** no connection is made

### Requirement: Health says that the hub works
`GET /api/health` SHALL be answered without a credential, with `status` "ok" and `contractVersion`, and nothing else.
`HEAD` on it, as on every route for `GET`, SHALL be answered in the same way without the body. Health SHALL be the only
route that the hub serves. A route that is not public SHALL keep the hub from starting, as long as the hub cannot check
a credential.

#### Scenario: Health
- **WHEN** a client reads the health of a running hub
- **THEN** the status is 200, and the body has these two fields only

#### Scenario: Only whether it answers
- **WHEN** a client sends `HEAD /api/health`
- **THEN** the status is 200, and there is no body

### Requirement: The hub sends only what the contract has
Every answer of the hub SHALL be valid for the shape that its route declares, without any other field. When the hub
cannot make such an answer, it SHALL send the error `INTERNAL`.

#### Scenario: A field too many
- **WHEN** the hub has more data for an answer than the shape has fields
- **THEN** the client does not get the other fields

### Requirement: Every failed request gets an error of the contract
A request for a route that does not exist, also one with another method, SHALL be answered with `NOT_FOUND`. A fault of
the hub SHALL be answered with `INTERNAL`, without its details. No message SHALL quote anything of the request.

#### Scenario: An unknown route
- **WHEN** a client asks for a path that no route has
- **THEN** the answer is 404 with `NOT_FOUND`, and the message does not repeat the path

#### Scenario: Another method
- **WHEN** a client sends `POST /api/health`
- **THEN** the answer is 404 with `NOT_FOUND`

### Requirement: What is refused before a route gets a status only
What the hub refuses before it looks for a route SHALL get at most a status, without a body: what is not valid HTTP, a
request without a valid `Host`, `OPTIONS *`, an `Expect` other than `100-continue`, and headers that are too long.
`CONNECT` SHALL get no answer at all: the connection is closed.

#### Scenario: No Host
- **WHEN** a client sends a request without `Host`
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
needs or that it is public, its body, its answer and the form of an error. It SHALL be made from the contract, and its
version SHALL be that of the contract.

#### Scenario: A client in another language
- **WHEN** somebody generates a client from the file
- **THEN** it has the health route with its answer, and needs no other file
