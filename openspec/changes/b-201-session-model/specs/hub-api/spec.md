# Spec Delta

## MODIFIED Requirements

### Requirement: A session has everything that its tile shows
A session SHALL have `agent`, `surface` (where it runs), `project`, `title`, `branch`, `status`, `statusSince`,
`statusSource`, `verified`, `readAt`, `lastStatus`, `openRequests` and `sensitivity`, next to `hubId` and `id`. All of
them SHALL be present. What is not known SHALL be `null`, and only `surface`, `project`, `title`, `branch`,
`statusSince`, `lastStatus` and `openRequests` can be. Only in `title` and `branch`, `null` SHALL also stand for "not
shown to this client".

#### Scenario: A session without a title
- **WHEN** the agent has not given its session a title
- **THEN** the session has `title` with `null`

#### Scenario: A project without a name
- **WHEN** a session comes with `null` in `project`
- **THEN** the hub does not know the project. It is never hidden: whoever sees the status sees the project

#### Scenario: A field is missing
- **WHEN** a session comes without `branch`
- **THEN** it is not valid

## ADDED Requirements

### Requirement: A session says how many requests are open in it
`openRequests` SHALL be the number of requests that are open in the session, a whole number from 0. It SHALL be `null`
when the source of the session cannot say, and `null` SHALL NOT be sent as 0.

#### Scenario: Two requests are open
- **WHEN** a session waits for a permission and for an answer at once
- **THEN** it has `openRequests` with 2

#### Scenario: A source that cannot see requests
- **WHEN** the source of a session cannot say whether a request is open
- **THEN** the session has `openRequests` with `null`, and not 0
