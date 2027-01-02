# Spec Delta

## ADDED Requirements

### Requirement: A source can give the conversation of a session
A source MAY be able to give a part of the conversation of a session that it holds. Whoever runs the sources SHALL find
the source of a session by the id that clients have, also for a session that has ended and is still told. A source
SHALL answer with entries of the contract or with one word of a fixed list, and SHALL NOT throw. Asking for a
conversation SHALL change nothing about a session, its status or its readings.

#### Scenario: A source without conversations
- **WHEN** the conversation of a session is asked for whose source cannot give one
- **THEN** the answer is that there is none for this kind of session

#### Scenario: A session that has ended
- **WHEN** the conversation of a session is asked for a minute after its process has gone
- **THEN** its source is found, and the conversation is read

#### Scenario: A reader that throws
- **WHEN** the reader of a source throws while a conversation is read
- **THEN** the answer is that it could not be read this time, and the error is handed to the function for faults and to
  nobody else

#### Scenario: A session that is read while its conversation is asked for
- **WHEN** a conversation is asked for a hundred times while its session goes from working to done
- **THEN** the session has the same statuses, at the same times, as without those requests
