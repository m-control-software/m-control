# Spec Delta

## ADDED Requirements

### Requirement: The hub finds the window of a session by its process
To show where a session runs, the hub SHALL begin at the process of that session, checked by its start time, and
SHALL go to its parents until one has a window. A parent SHALL count only when it was started before its child. A
session whose process is not verified, and a process without such a parent, SHALL give `not-found`. The hub SHALL
NOT choose a window by a title, and SHALL NOT choose a tab.

#### Scenario: A process id that was used again
- **WHEN** the parent of the process of a session has ended, and a younger process with a window has its id now
- **THEN** the outcome is `not-found`, and the window of that process stays where it is

#### Scenario: A session without a start time
- **WHEN** the process of a session could not be verified
- **THEN** the outcome is `not-found`, and no window is brought to the front

### Requirement: The hub asks the system with one documented call, and its own code sends no input
The hub SHALL ask the system to bring a window to the front with the window pattern of UI Automation, for the state
that the window has: only a minimised window SHALL become a normal one. m-control's own code SHALL NOT send a key or any
other input, attach to the input of another program, or change a setting of the system. The library of the system
behind that call sends one reserved key, and it runs in the helper: so the process that sends it is one of m-control,
and the documentation of m-control SHALL say that.

#### Scenario: A maximised window
- **WHEN** the window of a session is maximised and behind another one
- **THEN** it comes to the front, and is still maximised

#### Scenario: A minimised window
- **WHEN** the window of a session is minimised
- **THEN** it comes to the front as a normal window

#### Scenario: The system says no
- **WHEN** the system does not bring the window to the front
- **THEN** m-control tries nothing else, the window in front keeps the keyboard, and the outcome is `behind`

### Requirement: The folder of a session never leaves the hub
The hub SHALL read the folder of a session only to answer a request to open it, and SHALL keep it nowhere after the
answer. No folder and no part of one SHALL be in the log of the hub, the store, the audit, the file of devices, a
message of the stream, the message of an error or an answer.

#### Scenario: A marked folder
- **WHEN** a session runs in a folder with a marked text in its name, and both actions have run for it
- **THEN** no file of the state folder and no message that a client got has that text

### Requirement: Only a folder on a fixed disk of this machine is opened
The hub SHALL start the file manager only for a path that is absolute, has no control character, is on a fixed disk
of this machine, and is a folder that is there. This SHALL be checked right before the start, by a program that can
be ended, and never by a read of the hub itself. A path on a network, also under a drive letter, SHALL give
`not-local`. A file, a path that is gone and a session whose folder is not known SHALL give `no-folder`. Nothing
SHALL be started then.

#### Scenario: A drive letter of a network
- **WHEN** the folder of a session is on a drive letter that is mapped to a network
- **THEN** the outcome is `not-local`, and no program is started

#### Scenario: A file in the place of the folder
- **WHEN** the path of the folder of a session names a file that a system would run
- **THEN** the outcome is `no-folder`, and the file is not run

#### Scenario: A folder that was removed
- **WHEN** the folder of a session is not there any more
- **THEN** the outcome is `no-folder`, and no window opens

### Requirement: No part of the name of a folder is run
The hub SHALL hand the folder to the file manager as one argument, and SHALL NOT start anything through a shell. The
folder SHALL NOT be on the command line of the helper. No part of its name SHALL be run, or read as an option.

#### Scenario: A folder with the name of a command
- **WHEN** the folder of a session has a space, a comma, an `&` and a `;` in its name
- **THEN** the file manager opens that folder, and nothing else is started

#### Scenario: Who can read command lines
- **WHEN** the helper for a folder runs
- **THEN** its command line has no part of the folder

### Requirement: One of these actions runs at a time, with a limit
The hub SHALL run one of the two actions at a time, and SHALL end a helper that has not answered after 10 seconds,
with `late`: the window can have come before that, so the hub SHALL NOT say that it failed. A stop of the hub SHALL NOT wait for it, and no helper SHALL be left behind by a hub that ends.

#### Scenario: A helper that hangs
- **WHEN** the helper that looks for a window does not answer
- **THEN** the outcome is `late` after 10 seconds, the helper is gone, and the tiles went on changing meanwhile

### Requirement: What these actions did is in the log, without content
The log of the hub SHALL have one line for each of these actions that ran: which of the two, the outcome, the word
for the program, the process id and how long it took. It SHALL have no folder, no title and no id of a session.

#### Scenario: A line of the log
- **WHEN** the action for the window has run
- **THEN** the log has its outcome and its time in milliseconds, and no title of a window

### Requirement: A demo hub starts nothing for these actions
A demo hub SHALL answer both actions with `demo`, and SHALL start no program and look at no process for them.

#### Scenario: A tap in a demo
- **WHEN** a browser sends the action for the folder to a demo hub
- **THEN** the outcome is `demo`, and no program was started

### Requirement: A system without a way says so
On a system where the hub cannot do this, as on Linux, both actions SHALL answer `not-here` and start nothing.

#### Scenario: Linux
- **WHEN** a browser sends either action to a hub on Linux
- **THEN** the outcome is `not-here`, and no program is started

### Requirement: The trial of a version tries these actions
The trial of a version SHALL run both actions with a made-up helper and a made-up start of a program, and SHALL start
no program, look at no process and open no folder.

#### Scenario: The trial
- **WHEN** the installer tries a version
- **THEN** both actions have answered in it, and no window moved
