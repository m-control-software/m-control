# Spec Delta

## ADDED Requirements

### Requirement: A real hub shows the sessions that it reads
A hub without `--demo` SHALL read the sessions of Claude Code of this machine as `claude-sessions` says, from its
start on and without any setting, and SHALL put every session that is read on its board. A demo hub SHALL NOT read a
session file, look at a process of a session, or start a helper for that, whatever its environment says. The hub SHALL start and serve its clients
also when no session can be read.

#### Scenario: A session starts
- **WHEN** `claude` is started in a terminal while a real hub runs
- **THEN** a client of the stream gets the session within about two seconds

#### Scenario: A demo hub next to real sessions
- **WHEN** a demo hub is started while sessions of Claude Code run on the machine
- **THEN** its board has only the made-up sessions of its scene, and it has started no other program

#### Scenario: Nothing to read
- **WHEN** a real hub is started on a machine where the folder of Claude Code cannot be read
- **THEN** the hub runs, its board has no session, and its log says once that the reading failed

### Requirement: A session that is read stays on this machine
A session that the hub reads SHALL have the sensitivity `local-only`, until something lets the user say otherwise.

#### Scenario: A browser on this machine
- **WHEN** a browser of this machine that is signed in follows the stream
- **THEN** it gets every session that is read, with its project and its title

#### Scenario: A device elsewhere
- **WHEN** a device that is not of this machine follows the stream
- **THEN** it gets no session that was read, no count of them and no number for them

### Requirement: A change is told at once, and a reading time alone is held back
The hub SHALL tell a session to the clients right after the read in which anything of it but the time of its reading
changed. While nothing else changes, it SHALL tell a new reading time of a session at most once in 5 seconds. A
reading time that is told SHALL never be later than the reading that it is about.

#### Scenario: A status changes
- **WHEN** a read finds a session with another status than before
- **THEN** the clients are told right after that read, with the time of that read

#### Scenario: Nothing changes
- **WHEN** twenty sessions are read every second for an hour and nothing but their reading times changes
- **THEN** each client gets at most 14,400 messages about them in that hour after the first one of each, and no
  reading time that it has is more than 6 seconds older than the last good reading

### Requirement: A session gets old without a read
The hub SHALL look at what its sessions are at least once a second, also when no read ends, so that a session whose
reading is too old is told as `stale` within about a second of becoming so.

#### Scenario: The folder cannot be read any more
- **WHEN** reads fail for longer than a reading is current
- **THEN** every session is `stale` for the clients, with its last status, about a second after that time

### Requirement: An ended session is shown for five minutes
A session that has ended SHALL stay on the board as `ended` for 5 minutes, and SHALL then be gone for the clients. It
SHALL NOT come back while its file is still there and its process id is free. A session that never showed anything
but `starting`, or `stale` after that, SHALL be gone at once when it ends. After a start of the hub, no session that ended before it SHALL be
shown.

#### Scenario: A closed terminal
- **WHEN** the session of a terminal ends
- **THEN** the clients get it as `ended` first, and as gone 5 minutes later

#### Scenario: A forced end leaves the file
- **WHEN** a session was killed, its file stays, and the 5 minutes have passed
- **THEN** the session is gone and does not come back

#### Scenario: The desktop app starts
- **WHEN** the desktop app writes a session file without a status, removes it after 15 seconds, and writes another one
  for another process
- **THEN** the first session is `starting` and then gone, without ever being `ended` on the board, and the second one
  is shown

#### Scenario: A session that could never be read ends
- **WHEN** a session that only ever was `unknown` ends
- **THEN** the clients get it as `ended`, and as gone 5 minutes later

#### Scenario: The hub is started again
- **WHEN** a session ended two minutes ago and the hub is stopped and started
- **THEN** the new hub does not show that session

### Requirement: One session that cannot be shown costs only itself
The hub SHALL take a session off its board only when the reading of sessions put it there. A session that the
contract refuses SHALL NOT be shown, the log SHALL say so once with its process id, and every other session of that
read SHALL be shown.

#### Scenario: One of three is refused
- **WHEN** a read gives three sessions and the contract refuses one of them
- **THEN** the clients get the other two, and the log has one line with the process id of the third

### Requirement: What goes wrong with reading is in the log, without content
When reading the sessions fails, when a single session file cannot be used, and when start times cannot be read, the
log SHALL say so with the kind of the fault as a word, and a process id where the fault is about one session. It SHALL
say a fault when it begins and not again with every read. It SHALL hold no path, no name of a folder, no text of a
file, no title, and no message of an error. No client SHALL get a word of such a fault.

#### Scenario: A file with a broken content
- **WHEN** a session file is no JSON for a minute
- **THEN** the log has one line about it, with its process id, and nothing of the file

#### Scenario: The same fault for an hour
- **WHEN** the folder cannot be read for an hour
- **THEN** the log has one line about that, not one for each read

### Requirement: Whatever the hub started ends with it
A program that the hub starts to read sessions SHALL end when the hub ends, in whatever way that is: a stop, a fault,
or a process that is ended from outside without a chance to do anything. A stop SHALL NOT wait for such a program, and
SHALL still take at most 5 seconds in all. The timers of the reading SHALL NOT keep a hub alive that stops.

#### Scenario: A stop
- **WHEN** a hub on Windows that reads start times is stopped with `mctl hub stop`
- **THEN** the hub ends as fast as one that started none, and its helper is gone within some seconds

#### Scenario: The hub is killed
- **WHEN** the process of that hub is ended by force
- **THEN** its helper ends by itself within some seconds, and none is left behind

#### Scenario: A hub that is replaced
- **WHEN** an update replaces a hub that runs
- **THEN** the helper of the old hub is gone, and the new hub has one of its own

### Requirement: The trial of a version tries the reading of sessions
`--check` SHALL run one read of made-up session files that exist only in memory through everything that a real hub
runs for a session, and SHALL fail when the session does not reach a client of this machine as `hub-api` says, or when
the reader is refused. It SHALL read no session file and no folder of an agent, look at no process, and start no
program.

#### Scenario: A version whose reader is broken
- **WHEN** a version is tried whose reader gives nothing that the contract accepts
- **THEN** `--check` exits with 1, and the installer does not switch to that version

#### Scenario: A trial next to real sessions
- **WHEN** a version is tried while sessions of Claude Code run on the machine
- **THEN** the trial reads none of them and starts no PowerShell

## MODIFIED Requirements

### Requirement: The log has no content and no credentials
The log SHALL NOT hold the body, the headers, the query or the path of a request, a credential, or a title, a branch,
a project or a folder of a session. For a fault while a request is answered, it SHALL hold the route, the kind of the
fault and the places in the code of the hub and of Node, and no other part of it: not its message, and nothing that
does not look like a kind, a code or a place.

#### Scenario: A fault that quotes data
- **WHEN** answering a request fails with an error whose message has a part of the request in it
- **THEN** the log names the route and where it failed, and has nothing from the request

#### Scenario: A session in a folder with a name
- **WHEN** a session is read whose folder and title are names of the user
- **THEN** no line of the log has either
