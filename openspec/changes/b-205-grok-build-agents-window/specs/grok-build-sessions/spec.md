# Spec Delta

## Purpose

What m-control reads about the local agents of the desktop app of Grok Build (formerly Cursor), what leaves the store
of that app, and what a tile says where the store cannot say. The rules for every agent are in `agent-sessions`.

## ADDED Requirements

### Requirement: The local agents of the desktop app are sessions
m-control SHALL show one session for each agent that the desktop app of Grok Build runs on this computer and that has
changed in the last 12 hours, with the agent `grok-build` and the surface `desktop`. It SHALL read them every 2
seconds from what the app keeps on this computer, and SHALL NOT ask the app, the vendor or the network.

#### Scenario: An agent works
- **WHEN** the owner starts an agent in the Agents window
- **THEN** a tile of Grok Build appears within 4 seconds

#### Scenario: Two agents in one window
- **WHEN** two agents of one window work and one of them waits for a permission
- **THEN** there are two sessions, and one of them waits

#### Scenario: An agent of last week
- **WHEN** the store lists an agent that has not changed for a week
- **THEN** it is no session

#### Scenario: The app is not installed
- **WHEN** no folder of the app is on this computer
- **THEN** the source is absent, and that is no fault

### Requirement: The app is the process of its agents
m-control SHALL take the running app for the process of every agent in it. When the app is gone, its sessions SHALL
be `ended`. An agent that is missing from the store while the app runs SHALL NOT end.

#### Scenario: The app is closed
- **WHEN** the owner quits the app while one of its agents waits
- **THEN** that session is `ended`

#### Scenario: The app is started again
- **WHEN** the app is started again and the same agent goes on
- **THEN** it is a new session

#### Scenario: A shell that names the app
- **WHEN** a terminal runs a command whose text holds the name of the app, and the app does not run
- **THEN** no session lives because of it

### Requirement: An agent that does not run on this computer is no session of this reader
m-control SHALL NOT show an agent of the app that the store marks as running in the cloud or on another computer.
Where the store does not say where an agent runs, the agent SHALL be shown.

#### Scenario: A cloud agent in the same window
- **WHEN** the window lists a cloud agent next to a local one
- **THEN** only the local one is a session of this reader

### Requirement: A database of the app is read without touching it
m-control SHALL open a database of the app read-only and in a process of its own, which it ends after 5 seconds. It
SHALL read rows by their key and through an index only, SHALL NOT copy the database, and SHALL NOT keep it open
between two reads.

#### Scenario: A store of more than 10 GB
- **WHEN** the database of the app holds 10 GB of old conversations
- **THEN** a read takes as long as with a small one, and no other source waits for it

#### Scenario: The database is locked
- **WHEN** the app holds the database so that it cannot be read
- **THEN** the read has failed, no copy was made, and the next read tries again

#### Scenario: A query that does not come back
- **WHEN** a read of the database has no answer after 5 seconds
- **THEN** its process is ended, the read has failed, and the hub has answered every other request in between

### Requirement: A store that cannot be read is a failed source
When the store of the app is there and cannot be read, or has not the tables and fields that the reader knows, the
source SHALL be failed, and its sessions SHALL keep their last status, marked as old. It SHALL NOT be taken for a
store without agents.

#### Scenario: An update of the app changed the store
- **WHEN** a table that the reader needs is gone after an update
- **THEN** the source is failed, the tiles of before are `stale`, and none is `ended` or gone

#### Scenario: A damaged file
- **WHEN** the store is no database any more
- **THEN** the source is failed, and the sessions of the other agents are read as before

### Requirement: Nothing leaves the store but a fixed list of fields
Of what the app keeps about an agent, m-control SHALL take only: its id, its times, the words that say its state,
whether something waits for the user, where it runs, and the folder, the title and the branch that a tile names. A
word SHALL be taken only from a list. It SHALL take no text of a conversation, no input of a tool and no mail address,
and the text of a failed read SHALL reach no client.

#### Scenario: A store with a conversation and an address
- **WHEN** the entry of an agent holds its conversation and the mail address of the user
- **THEN** neither is in what the hub tells, logs or keeps

### Requirement: What the store does not say is not known
A fact that the store does not hold, holds in a form that the reader does not know, or names with a word that is on
no list SHALL be "not known", and SHALL NOT count as "no". A session whose waits cannot be read SHALL NOT be
`working` or `idle`.

#### Scenario: A new word for a state
- **WHEN** an update of the app writes a word for the state of a turn that the reader has never seen
- **THEN** the status of that session is `unknown`

#### Scenario: The field for a wait is gone
- **WHEN** the entry of an agent has no field for a wait any more, and a turn runs
- **THEN** its status is `unknown`, and not `working`

### Requirement: A major version of the app without a recording is not trusted
Every status of a session SHALL be marked as not verified when the major version of the app is not one that a
recording in this repository was made with, and when the version cannot be told.

#### Scenario: A weekly update
- **WHEN** the app has a newer version of the major version that was recorded, and its store has the fields of the
  recording
- **THEN** its sessions are told as with the recorded version

#### Scenario: A new major version
- **WHEN** the app has a major version that is newer than every recording
- **THEN** its sessions are read as before, and each tile says "probably"
