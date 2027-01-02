# Spec Delta

## Purpose

Which hook events of the desktop app of Grok Build m-control listens to, what it writes into the hooks file of that
app, and what it never does there. The program that an agent runs is in `agent-hooks`, and the care for a settings file
in `agent-hook-settings`.

## ADDED Requirements

### Requirement: Two events of the app are used
Of the hook events of the desktop app of Grok Build, m-control SHALL take `stop` as the end of a turn, with its word
for how the turn ended, and `sessionEnd` as the end of an agent. Every other event SHALL change nothing.

#### Scenario: A turn comes to its end
- **WHEN** the app runs the hook for `stop` with the word for a turn that finished by itself
- **THEN** the session is `done` as soon as its store says that no turn runs

#### Scenario: A turn is stopped by the user
- **WHEN** the app runs the hook for `stop` with the word for a turn that was stopped
- **THEN** the session is `idle`, and not `done`

#### Scenario: A turn fails
- **WHEN** the app runs the hook for `stop` with the word for an error
- **THEN** the session is `failed`

### Requirement: m-control never answers a hook that decides a permission
m-control SHALL NOT set up a hook for an event of the app whose answer allows, denies or asks for a tool, a command,
a file or a helper. Its hook SHALL print nothing for the events that it is set up for.

#### Scenario: After an install
- **WHEN** `mctl hub hooks install` has run for Grok Build
- **THEN** the hooks file has an entry of m-control for `stop` and for `sessionEnd`, and for no other event

#### Scenario: The agent asks for a permission
- **WHEN** an agent of the app wants to run a command that needs the approval of the user
- **THEN** the app asks the user as without m-control, and no program of m-control has run for it

### Requirement: An event of the app is told from one of another agent
The hook of m-control SHALL send an event as one of Grok Build only when the app has run it from its own hooks file.
When the app runs a hook that is set up for Claude Code, nothing SHALL be sent.

#### Scenario: The app imports the hooks of Claude Code
- **WHEN** the hooks of m-control are set up for Claude Code and for Grok Build, and a turn of the app ends
- **THEN** the hub gets one event, of Grok Build

### Requirement: Nothing of a payload of the app leaves it but three words
Of a payload of the app, the hook SHALL send the name of the event, the id of the conversation and the word for how a
turn ended. It SHALL NOT send the mail address, the folders, the path of the transcript or any other part.

#### Scenario: A payload with an address
- **WHEN** a payload holds the mail address of the user and the folders of his projects
- **THEN** none of them is in what the hook sends, and none is in a file afterwards

### Requirement: The hooks file of the app is changed with care
`mctl hub hooks install` and `remove` SHALL change only the entries of m-control in the hooks file of the user, SHALL
keep every other entry and its order, SHALL make a backup before a change, and SHALL leave alone a file that they
cannot be sure about. They SHALL NOT touch a hooks file of an organization, of a team or of a project.

#### Scenario: The file has hooks of another tool
- **WHEN** the hooks file has three entries of another tool, one of them for `stop`
- **THEN** after `install` and after `remove` they are there as before, in their order

#### Scenario: No hooks file yet
- **WHEN** the app has no hooks file of the user
- **THEN** `install` makes one with the two entries, and `remove` leaves one without entries of m-control

#### Scenario: Twice
- **WHEN** `install` runs a second time
- **THEN** nothing changes, and no backup is made

### Requirement: The status of the hooks says whether one has arrived
`mctl hub hooks status` SHALL say for Grok Build whether the entries are there, and, when a hub runs, whether the hub
has got an event of the app since it started. It SHALL NOT say that the hooks work before one has arrived.

#### Scenario: Installed, and nothing arrives
- **WHEN** the entries are there, turns of the app have ended, and the hub has got no event
- **THEN** the status says that the hooks are set up and that none has arrived, and how to look for the reason
