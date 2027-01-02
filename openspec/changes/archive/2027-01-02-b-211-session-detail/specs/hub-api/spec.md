# Spec Delta

## ADDED Requirements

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
