# Spec Delta

## MODIFIED Requirements

### Requirement: A demo hub has a fixed list of scenes
The scenes SHALL be `day`, `one`, `twenty`, `empty`, `every-status`, `long-names` and `open-session`, and `day` SHALL be
shown when none is named. `every-status` SHALL have a session in every status of the contract. An unknown scene SHALL keep
the hub from starting, and the message SHALL list the scenes.

#### Scenario: Every status
- **WHEN** a client reads the snapshot of the scene `every-status`
- **THEN** each status of the contract is the status of at least one session

#### Scenario: The scene for an open session
- **WHEN** a client reads the snapshot of the scene `open-session`, and asks for the conversation of each session
- **THEN** every conversation that "A demo hub has made-up conversations" names is the one of at least one session

#### Scenario: A scene that does not exist
- **WHEN** a demo hub is started with a scene that is not in the list
- **THEN** no hub runs, and the message lists the scenes

## ADDED Requirements

### Requirement: The hub reads a conversation for a request and keeps nothing of it
The hub SHALL read the text of a conversation only to answer a request for it, and SHALL keep no entry and no text of
it after the answer, in memory or in a file. No text of a conversation, no input and no name of a tool SHALL be in the
log of the hub, the store, the audit, the file of devices, a message of the stream, the message of an error, or an
answer to a device that may not get it. Such a request SHALL be no action.

#### Scenario: A marked text in every field of a log
- **WHEN** every text, every key and the credential field of the log of a session hold a marked text, and a browser on
  this machine with `content` has read that conversation
- **THEN** the marked text is in the answer to that browser, and in no file of the state folder, in no line of the log of
  the hub, in no message of any stream, and in no answer to a browser without `content`, to one elsewhere or to `mctl`

#### Scenario: A reader that fails with the text in its error
- **WHEN** reading a conversation fails with an error whose message and path hold the marked text
- **THEN** the answer says that it could not be read this time, and the log has one line with a word of a fixed list, the
  name of the source and a process id

#### Scenario: An answer that the contract refuses
- **WHEN** something that was read is not valid for the contract, and it is no entry
- **THEN** the client gets `INTERNAL` without a word of what was read, and the log names the route and the place in the
  code

### Requirement: An entry that the contract refuses costs only itself
The hub SHALL leave an entry of a conversation that the contract refuses out of the answer, and SHALL give every other
one. For each such answer the log of the hub SHALL have one line: how many were left out, and of the first one the
field of the contract and what is wrong with it. It SHALL have no word of the entry.

#### Scenario: One entry without its text
- **WHEN** one of two hundred entries that were read has an empty text, which the contract refuses
- **THEN** the client gets the other 199, and the log of the hub has one line that names the field `text`

### Requirement: A conversation that cannot be read is in the log once
For a conversation that cannot be read the log of the hub SHALL get one line for each session and each word of the
list, however often it is asked for.

#### Scenario: A view that asks for an hour
- **WHEN** a view asks a thousand times for a conversation whose log cannot be opened
- **THEN** the log of the hub has one line about it

### Requirement: A view of a conversation never holds up the reading of sessions
The hub SHALL have at most one read of a conversation open at a time, for all devices and sessions together. Four more
requests SHALL wait, and a further one SHALL hear at once that it could not be read this time. A request SHALL be
answered within two seconds; while its read has not returned, no other SHALL be opened. Meanwhile the sessions SHALL be
read and told as before. The hub SHALL give its thread back after every 256 kB that it parsed.

#### Scenario: A log that hangs
- **WHEN** the read of a conversation never returns
- **THEN** its request is answered after two seconds, every later request for a conversation is answered at once, and
  the sessions of the same profile are still read every second and their changes told

#### Scenario: Five at once
- **WHEN** five devices ask for five conversations in the same moment
- **THEN** never more than one log is open for them

#### Scenario: Slices
- **WHEN** a request parses 2 MB of lines
- **THEN** the hub gives its thread back at least seven times while it does

### Requirement: A demo hub has made-up conversations
A demo hub SHALL answer a request for a conversation from conversations that are made up in its code, through the same
route, limits and cleaning of text as a real hub, and SHALL read no log. They SHALL be the same in every run and name
nothing real. Among them SHALL be: a question and a permission, each with and without its call; several open calls; a
very long answer; more entries than one answer holds; a failed turn; none; and hostile text.

#### Scenario: A demo next to real sessions
- **WHEN** a demo hub is asked for a conversation while sessions of Claude Code run on the machine
- **THEN** no log and no folder of an agent is opened

#### Scenario: The hostile one
- **WHEN** the page of a demo hub shows the conversation with hostile text
- **THEN** the browser asks no other host for anything, reports nothing against the content policy, and the page has no
  element that the text named

#### Scenario: A new step
- **WHEN** a frame of the scene is set in which a session has called one more tool
- **THEN** the next answer for what is newer has that call, and no timer of the hub added it

### Requirement: The trial of a version tries a conversation
`--check` SHALL read the conversation of one made-up session from a made-up log that exists only in memory, through
everything that a real hub runs for the route, and SHALL fail when a browser of this machine with `content` does not
get its entries as `hub-api` says, or when the command line gets any. It SHALL open no log and no folder of an agent.

#### Scenario: A version whose conversation reader is broken
- **WHEN** a version is tried whose reader gives no entry for the made-up log
- **THEN** `--check` exits with 1, and the installer does not switch to that version
