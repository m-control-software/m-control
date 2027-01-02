# Spec Delta

## ADDED Requirements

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
