# Spec Delta

## ADDED Requirements

### Requirement: The first message of the stream carries the notices of the hub
`start` SHALL have a list `notices`. Each notice SHALL have a `kind` out of a closed list: `store-replaced`,
`devices-lost` and `devices-not-opened`. The list SHALL be empty when nothing was wrong at the start of the hub, and for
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
