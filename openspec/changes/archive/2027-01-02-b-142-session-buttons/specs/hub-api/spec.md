# Spec Delta

## ADDED Requirements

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
