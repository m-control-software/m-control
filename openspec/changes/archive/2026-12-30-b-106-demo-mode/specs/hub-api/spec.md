# Spec Delta

## ADDED Requirements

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
is signed in.

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in loads `/` of a demo hub
- **THEN** the page that it gets says that its hub is a demo, and the page of a hub without `--demo` says that it is
  not
