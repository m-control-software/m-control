# Spec Delta

## ADDED Requirements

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
The hub SHALL refuse a request with `NOT_ALLOWED` when it has an `Origin` header that is not exactly
`http://127.0.0.1:<port>`, or more than one, and when it has a `Sec-Fetch-Site` header other than `same-origin` or
`none`. This SHALL hold for every route, the public ones too, and for a page on another port of this machine. A request
with neither header SHALL NOT be refused for that. No answer of the hub SHALL have a header that allows another origin.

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

### Requirement: A credential travels in the Authorization header
A client SHALL send the credential of its device as `Authorization: Bearer <credential>`, exactly once. The hub SHALL
accept a credential in no other place: not in the path, the query, the body or a cookie. The hub SHALL set no cookie. A
credential is a text that only the hub understands: a client SHALL send it back unchanged and read nothing from it.

#### Scenario: In the query
- **WHEN** a request has a valid credential in its query and none in `Authorization`
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: Two credentials
- **WHEN** a request has two `Authorization` headers
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

### Requirement: Without a valid credential only the public routes answer
A request without a credential that the hub knows SHALL be answered with `NOT_SIGNED_IN`, unless its route is public.
This SHALL hold for a path that no route has too, so that only a signed-in device learns which routes exist. The answer
SHALL name the scheme `Bearer` in `WWW-Authenticate`. A client that gets `NOT_SIGNED_IN` SHALL get a new credential in
the way it got the first one.

#### Scenario: No credential
- **WHEN** a request for a route with a scope has no `Authorization` header
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, and nothing is done

#### Scenario: A credential that the hub does not know
- **WHEN** a request carries a credential that was never issued, or whose device was removed
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: An unknown route, not signed in
- **WHEN** a request without a credential asks for a path that no route has
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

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

## MODIFIED Requirements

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

### Requirement: The routes are published as OpenAPI
The repository SHALL hold one OpenAPI 3.1 file with every route of the contract: its method, its path, the scope it
needs or that it is public, its body, its answer and the form of an error. It SHALL say how a credential is sent. It
SHALL be made from the contract, and its version SHALL be that of the contract.

#### Scenario: A client in another language
- **WHEN** somebody generates a client from the file
- **THEN** it has the health route with its answer, sends the credential as the hub expects it, and needs no other file
