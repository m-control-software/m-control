# Spec Delta

## ADDED Requirements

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
