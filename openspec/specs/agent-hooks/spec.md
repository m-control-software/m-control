# agent-hooks Specification

## Purpose

What the program does that an agent runs for a hook of m-control: what it takes from an event, whom it gives it to, and
what it never does to the agent that started it.

## Requirements

### Requirement: A hook never holds up or fails its agent
The program for hooks SHALL exit with 0 and SHALL print nothing, on standard output and on standard error, whatever
it was given and whatever goes wrong. It SHALL end within one second after it has started, as long as the disks answer
that hold its own file and the state folder. When no hub runs, it SHALL end without waiting for anything.

#### Scenario: Something else in the place of the record
- **WHEN** the record of the hub is a folder, a pipe, a device, a link to one, or larger than 64 kB
- **THEN** the hook asks nobody, and has ended within one second, with exit code 0 and no output

#### Scenario: A disk that does not answer
- **WHEN** the state folder is on a share that does not answer
- **THEN** the hook prints nothing and sends nothing, and it can take until the agent ends it

#### Scenario: No hub
- **WHEN** an agent runs the hook and no hub runs in the state folder
- **THEN** it prints nothing and exits with 0, and it has waited for no limit

#### Scenario: A hub that does not answer
- **WHEN** the hub accepts the connection and never answers
- **THEN** the hook has ended within one second, with exit code 0 and no output

#### Scenario: A request for a permission
- **WHEN** Claude Code runs the hook for `PermissionRequest`
- **THEN** standard output is empty, so the agent shows its own prompt as without the hook

#### Scenario: Not JSON
- **WHEN** the hook gets text on standard input that is no JSON object
- **THEN** it sends nothing, prints nothing and exits with 0

### Requirement: A hook sends three words and nothing else
Of the payload of an event, the program SHALL send the name of the event, the id that the agent gives its session,
and for a notification its type, each only when it has the shape that the contract gives it. With them it SHALL send
the harness. It SHALL send no other part of the payload, and SHALL write none to any file.

#### Scenario: A payload with content
- **WHEN** a payload holds a prompt, the input of a tool, the last message of the agent, a folder, the path of a
  transcript and a mail address
- **THEN** none of them is in what the hook sends, and none is in a file afterwards

#### Scenario: A field that it does not know
- **WHEN** a payload has fields that no version of the hook has seen
- **THEN** the event is sent as without them

#### Scenario: A name that is a sentence
- **WHEN** the name of the event in a payload is a text with spaces
- **THEN** nothing is sent

### Requirement: A hook reads a limited payload
The program SHALL read at most 1 MB of standard input. With more, it SHALL send nothing.

#### Scenario: A very large input of a tool
- **WHEN** the payload is larger than 1 MB
- **THEN** the hook sends nothing and exits with 0, within its second

### Requirement: A hook gives its event only to a hub that has proven itself
The program SHALL send an event only to the port that a hub has named over the local channel, in an answer that
carries the proof of the record of that hub. It SHALL send nothing to whoever has the channel or a port and cannot
prove to be the hub.

#### Scenario: A program in the place of the hub
- **WHEN** no hub runs, and another program has the channel and answers with a port and a credential
- **THEN** the hook connects to no port and sends nothing

#### Scenario: The port has changed
- **WHEN** the hub was started again on another port since the hook was set up
- **THEN** the event reaches the hub

### Requirement: A hook has no credential of its own
The program SHALL get its credential from the hub over the local channel each time, and SHALL keep it nowhere. It
SHALL read no credential from the settings of an agent, from a variable of the environment or from a file.

#### Scenario: After the event
- **WHEN** a hook has sent an event
- **THEN** no file, no argument of a process and no variable holds the credential

### Requirement: A hook says which harness ran it
The program SHALL name as the harness the agent that started it, and not the agent in whose settings its command is.
When it cannot name a harness that this version takes events of, it SHALL send nothing.

#### Scenario: Grok Build runs a hook from the settings of Claude Code
- **WHEN** the command was written for Claude Code, and the environment has the variables that Grok Build sets for
  every hook
- **THEN** nothing is sent as an event of Claude Code

#### Scenario: A payload of Cursor
- **WHEN** the command was written for Claude Code, and the payload or the environment names a version of Cursor
- **THEN** nothing is sent as an event of Claude Code

#### Scenario: Claude Code
- **WHEN** Claude Code runs the command that was written for it
- **THEN** the event is sent with the harness `claude`

### Requirement: A hook starts no other program
The program SHALL start no process, and SHALL look up no process.

#### Scenario: On Windows
- **WHEN** a hook runs on Windows
- **THEN** no PowerShell and no other program was started by it

### Requirement: A hook talks only to the hub of the real state folder
The program SHALL use the state folder that `mctl hub start` uses, and never the folder of a demo.

#### Scenario: Only a demo hub runs
- **WHEN** a demo hub runs, no other one does, and an agent runs the hook
- **THEN** nothing is sent
