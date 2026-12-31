# claude-sessions Specification

## Purpose

What m-control reads about the sessions of Claude Code on this machine: which files and which facts of a process, what
it never reads, and what each thing that a session file can say becomes on a tile. How a status follows from facts is in
`agent-sessions`, and what the hub does with a session is in `hub`.

## Requirements

### Requirement: The sessions are read from one config folder of Claude Code
m-control SHALL read the sessions of Claude Code from the folder `sessions` in one config folder: the one that the
variable `CLAUDE_CONFIG_DIR` names in the environment of the hub, and `.claude` in the home folder of the user when the
variable is not set or empty. It SHALL read no second folder.

#### Scenario: The usual place
- **WHEN** `CLAUDE_CONFIG_DIR` is not set, and a session of Claude Code runs
- **THEN** its session is read from `.claude/sessions` in the home folder

#### Scenario: Another config folder
- **WHEN** the hub was started with `CLAUDE_CONFIG_DIR` set to another folder
- **THEN** only the sessions of that folder are read

### Requirement: A folder that is not there is nothing to read, and no fault
A config folder that does not exist SHALL count as "nothing is set up", and SHALL be found by itself once it exists. A
folder that is a link SHALL be read as the folder that it leads to. A folder that is named as a path on another
computer (`\\server\…`) SHALL NOT be read, and the log SHALL say so.

#### Scenario: Claude Code is installed later
- **WHEN** the hub runs on a machine without the folder, and the first session of Claude Code is started
- **THEN** the session is shown, without a restart of the hub

#### Scenario: No folder
- **WHEN** the folder does not exist
- **THEN** no session is shown, nothing has failed, and the hub runs as before

### Requirement: Only session files are opened
m-control SHALL open only files of that folder whose name is a process id and `.json`, and only when a process with
that id is there and the file is a regular file of at most 64 kB: no link and no other kind of file. It SHALL NOT open
any other file there, and so never a file whose name ends in `.key`. It SHALL NOT write to the folder, change a file
or remove one. It SHALL NOT run `claude`.

#### Scenario: A key file next to a session file
- **WHEN** the folder has `4242.json` and `4242.<hash>.key`
- **THEN** the session of process 4242 is shown, and the key file was never opened

#### Scenario: A file with another name
- **WHEN** the folder has `notes.json` and `4242.json.tmp`
- **THEN** neither is opened

#### Scenario: A link with the name of a session file
- **WHEN** `4242.json` is a link to a key file, and process 4242 runs
- **THEN** the link is not opened, and no session comes of it

#### Scenario: Something that never answers
- **WHEN** `4242.json` is a pipe that nobody writes to, and process 4242 runs
- **THEN** it is not opened, and the other sessions are read as before

### Requirement: Nothing of a session file leaves it but a fixed list of fields
From a session file m-control SHALL take only: the id of the session, its folder, its status, what it waits for, where
it runs, the start time of its process, the time of its status, its name and where the name is from. Every other
field SHALL be dropped unread, whatever it is called. Of the folder of a session, only its last part SHALL be told, as
the project, and never the name of the home folder. No text of a file and no message of an error about a file SHALL reach a log or a client.

#### Scenario: A field that looks like a credential
- **WHEN** a session file has a field with a token in it
- **THEN** the token is in no message to a client and in no line of the log

#### Scenario: A file that is no JSON
- **WHEN** a session file holds half a text with a token in it
- **THEN** the log has a line about a file that could not be read, with the process id, and without any part of the
  text

### Requirement: One file is read at a time, and files of dead processes are not read
m-control SHALL have at most one file of the folder open at a time. It SHALL NOT open the file of a process that is
not there. However many files the folder has, the reading SHALL NOT fail because of their number.

#### Scenario: Hundreds of files of killed sessions
- **WHEN** the folder has 2,000 files of processes that are gone and 3 of sessions that run
- **THEN** the 3 sessions are shown, 3 files were opened in that read, and the reading has not failed

### Requirement: The status in a session file becomes these facts
m-control SHALL read `busy` in a session file as a turn that runs, `shell` as one that probably runs, `idle` as a
turn that is over, a file without a status as a session that starts, and `waiting` as an open request of the kind that
the file names. It SHALL treat every status that it does not know as "it cannot say", never as working or idle, and
every reason for a wait that it does not know as a wait for something unknown.

#### Scenario: A turn runs
- **WHEN** the file of a running session says `busy`
- **THEN** the session is `working`, verified

#### Scenario: No turn runs
- **WHEN** the file says `idle`
- **THEN** the session is `idle`, verified

#### Scenario: A question
- **WHEN** the file says `waiting` and `input needed`
- **THEN** the session is `awaiting-input`, verified

#### Scenario: A dialog after a turn
- **WHEN** the file said `busy` at the last reading and now says `waiting` and `dialog open`
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A dialog in an idle session
- **WHEN** the file said `idle` at the last reading and now says `waiting` and `dialog open`
- **THEN** the session is `idle`, marked as not verified

#### Scenario: A menu stays a menu
- **WHEN** that file says `waiting` and `dialog open` for half a minute
- **THEN** the session is `idle`, marked as not verified, at every read of that time, and never waits

#### Scenario: A permission prompt
- **WHEN** the file of a running session says `waiting` and `permission prompt`
- **THEN** the session is `awaiting-permission`, verified, since the time in the file

#### Scenario: A command in the background
- **WHEN** the file says `shell`
- **THEN** the session is `working`, marked as not verified

#### Scenario: A new file without a status
- **WHEN** a session file appears that has no status yet
- **THEN** the session is `starting`

#### Scenario: A wait for something new
- **WHEN** the file says `waiting` and a reason that m-control does not know
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A status that is not known
- **WHEN** the file says a status that m-control does not know
- **THEN** the session is `unknown`

### Requirement: A session file says since when, and never how a turn ended
The time of a status SHALL be the one that the file gives for it, and "not known" when that is no time between the
years 2000 and 2100. A session SHALL NOT be "Done, not read" from its session file alone: the file does not say how a
turn ended. A new chat in the same process SHALL be the same session when the file names the start time of the
process; without one, the session before SHALL end and a new one SHALL be shown.

#### Scenario: A turn ends
- **WHEN** the file of a working session says `idle`
- **THEN** the session is `idle`, and not `done`

#### Scenario: A new chat in the same terminal
- **WHEN** the file of a session gets another session id and keeps its process and the time of its status
- **THEN** it is the same session with the same id for the clients, and its status has the time that it had

#### Scenario: A new chat, and the file names no start time
- **WHEN** the file of a session without a start time gets another session id
- **THEN** the session before is `ended`, and one new session is shown: never two that live

#### Scenario: A time that is none
- **WHEN** the time of the status in a file is a number far outside of any date
- **THEN** the session is shown without a time, and the other sessions of that read are shown too

### Requirement: A file that cannot be read costs one reading of one session
A session file that is empty, half written or no JSON object SHALL be read once more within the same read. One that is
larger than 64 kB SHALL count as not readable without being opened. When it is
still not readable, its session SHALL keep what it showed, and a session that was never read SHALL be shown as
`unknown`. A file that goes away between the listing and its reading SHALL count as not listed. Every other session of
that read SHALL count as read.

#### Scenario: Half a file
- **WHEN** a working session is read while Claude Code writes its file, and the file is whole at the next read
- **THEN** the session is `working` all the time

#### Scenario: A broken file next to a good one
- **WHEN** one file is no JSON and another one says `waiting` for `permission prompt`
- **THEN** the second session is `awaiting-permission`, with a new reading

### Requirement: The process of a session decides whether it lives
For every session file that is read, and for every shown session whose file is gone or not read, m-control SHALL look
whether a process with its id is there, and compare the start time of that process with the one in the file. A
process that is not there, or has ended and is only still listed, is gone, and one with another start time is another
program: the session has ended. When either start time is not known, the session SHALL keep the status of its file,
marked as not verified.

#### Scenario: A closed terminal
- **WHEN** the file of a session is removed, and its process ends a second later
- **THEN** the session is `ended`, and it was never `stale` in between

#### Scenario: A forced end
- **WHEN** the process of a working session is killed, and its file stays and still says `busy`
- **THEN** the session is `ended`

#### Scenario: A reused process id
- **WHEN** the file of a killed session says `waiting`, and another program now has its process id
- **THEN** the session is `ended`, and does not wait

#### Scenario: Files that killed sessions left behind
- **WHEN** the hub starts and the folder has files of processes that are gone
- **THEN** none of them is shown

#### Scenario: A process of another user
- **WHEN** a process is there and m-control may not read its start time
- **THEN** its session is shown with the status of its file, marked as not verified

### Requirement: On Windows only a real start time is compared
On Windows, a start time SHALL count as known only when it is a time of the system between the years 2000 and 2100,
in the file and from the system alike. Any other value SHALL count as "not known", and SHALL NOT end a session.

#### Scenario: Claude Code writes another kind of number
- **WHEN** every session file on Windows has a start time in a format that m-control does not know
- **THEN** every session is shown with the status of its file, marked as not verified, and none has ended

### Requirement: A session without its file lives as long as its process
A session whose file is gone while its process runs SHALL keep what it showed and get no new reading, and SHALL NOT
end for that reason.

#### Scenario: The file is gone and the process stays
- **WHEN** the file of an idle session is removed and its process runs on
- **THEN** the session stays `idle` with its old reading time, and is `stale` when that reading is too old

### Requirement: Where the start time of a process comes from
On Linux, m-control SHALL read the start time of a process from the system's own record of that process, without
starting a program. On Windows, it SHALL ask one helper process, which it starts when the first session needs it and
then keeps open, and SHALL NOT start a program for a single question. A hub that finds no session file SHALL start
no program. On any other system it SHALL know no start time: every session there is marked as not verified.

#### Scenario: Linux
- **WHEN** a session of Claude Code runs on Linux
- **THEN** its status is verified, and no other program was started to find that out

#### Scenario: Windows, with the helper
- **WHEN** a session runs on Windows and the helper answers
- **THEN** its status is verified

#### Scenario: Windows, no session
- **WHEN** a hub runs for a day on a Windows machine where no session of Claude Code was started
- **THEN** it has started no PowerShell

#### Scenario: A session starts while the helper starts
- **WHEN** a session starts after the hub did, and the helper has not answered yet
- **THEN** the session is shown at once, marked as not verified, and is verified when the helper answers

### Requirement: The files of the first look wait for the start times
On Windows, a session file that is there at the first read of a hub SHALL be shown only when the helper has answered
or has failed, when start times are turned off, or after 10 seconds, whichever comes first. A file that appears later
SHALL be shown at once. On Linux nothing SHALL wait.

#### Scenario: Files that killed sessions left behind, and their process ids are in use again
- **WHEN** a hub starts on Windows, the folder has files of killed sessions whose process ids other programs of the
  same user have, and the helper answers within 10 seconds
- **THEN** none of them is ever shown, also not while the helper starts

#### Scenario: The hub is started while a session runs
- **WHEN** a hub starts on Windows while a session waits for a permission
- **THEN** the session is shown as `awaiting-permission` when the helper has answered, and after 10 seconds at the
  latest, then marked as not verified

### Requirement: The helper on Windows is one plain, hidden Windows PowerShell
The helper SHALL be the Windows PowerShell that is part of Windows, started by its full path in the folder of
Windows, without a window, without a profile, without the module path of another PowerShell, and without changing or
bypassing any policy. What it runs SHALL be readable text on its command line: no encoded command, no downloaded code,
no script file. It SHALL only answer with the start time of a process whose id it is given. At most one helper SHALL
run for one hub.

#### Scenario: A hub that was started from PowerShell 7
- **WHEN** `mctl hub start` runs in PowerShell 7, and a session of Claude Code runs
- **THEN** the helper answers, and the session is verified

#### Scenario: No window
- **WHEN** the hub runs on Windows, started by `mctl hub start`
- **THEN** no window of PowerShell is shown, at the start or later

#### Scenario: One helper
- **WHEN** the hub has read twenty sessions for an hour
- **THEN** one process of PowerShell belongs to it, the one that it started first

### Requirement: Without the helper, sessions are still shown
When the helper cannot be started, does not answer, answers something else than a start time, cannot say the start
time of the hub itself, or ends, every session SHALL still be shown with the status of its file, marked as not
verified. The log SHALL say once why, as one of a fixed list of words, and say once when start times are read again.

#### Scenario: PowerShell is blocked by a policy
- **WHEN** Windows does not let the hub start PowerShell
- **THEN** every session is shown as "Probably …", the log says once that start times cannot be read, and the hub runs

#### Scenario: The helper is ended by somebody
- **WHEN** the helper process is ended while sessions are shown
- **THEN** they are marked as not verified at the next read, none of them ends, and they are verified again within
  about a minute

### Requirement: A read does not wait for a slow helper
A read SHALL wait at most 2 seconds for the helper, and SHALL then give its sessions marked as not verified. An
answer that comes late SHALL never be taken for the answer to a later question.

#### Scenario: A slow answer
- **WHEN** the helper needs 3 seconds for one answer and is fast again after it
- **THEN** one read gives its sessions as not verified, the helper is not ended, and no session ever gets the start
  time of another process

### Requirement: A helper that fails is ended and started again, five times at most
A helper that has answered before and is silent for 10 seconds, one that gives no first answer within 60 seconds, and
one that answers something that is no answer to what was asked, SHALL be ended. It SHALL be started again at most
once a minute, and after five failures in a row not again until the hub is started again; the log SHALL say that. A
helper that has answered for ten minutes SHALL end the row of failures before it; one that ends sooner SHALL NOT.

#### Scenario: PowerShell never works
- **WHEN** the helper fails at every start
- **THEN** it is started five times within some minutes and then never again by that hub, and the log says so once

#### Scenario: Something ends every helper soon after its first answer
- **WHEN** each helper answers for the hub, and is ended within a minute
- **THEN** it is started five times and then never again by that hub

#### Scenario: The helper hangs
- **WHEN** the helper stops answering for good
- **THEN** every read still gives every session, marked as not verified, none waits more than 2 seconds, and the
  helper is ended after 10 seconds

#### Scenario: The helper answers nonsense
- **WHEN** the helper answers a line that is no start time of a process that was asked about
- **THEN** nothing of that line is used or written to the log, and the helper is ended

### Requirement: The helper can be turned off
With `M_CONTROL_START_TIMES` set to `off` in the environment of the hub, m-control SHALL start no helper, SHALL show
every session marked as not verified, and the log SHALL say at the start that start times are off. With any other
value of that variable the hub SHALL NOT start, and SHALL say which value it takes.

#### Scenario: A company laptop
- **WHEN** the hub is started on Windows with `M_CONTROL_START_TIMES=off`, and sessions run
- **THEN** no PowerShell is started, every tile says "Probably …", and the log says once that start times are off

#### Scenario: A value that it does not know
- **WHEN** the hub is started with `M_CONTROL_START_TIMES=no`
- **THEN** it does not start, and the message names the value `off`

### Requirement: What a tile names
A session SHALL name its project as the last part of its folder, and as `~` when that folder is the home folder of
the user. It SHALL say where it runs as a terminal, VS Code or the desktop app, by what its file says; any other
value is "not known". It SHALL have the name of the session as its title only when the file says that the user gave
that name. It SHALL have no branch: no session file has one.

#### Scenario: A session in a terminal
- **WHEN** `claude` runs in a terminal in the folder `…/shop`
- **THEN** its tile says Claude, Terminal and `shop`

#### Scenario: The desktop app
- **WHEN** the file says that the session runs in the desktop app
- **THEN** its tile says Desktop

#### Scenario: A name that the user gave
- **WHEN** the user renames a session, and the file says that the name is from the user
- **THEN** that name is the title of the session

#### Scenario: A name that the user did not give
- **WHEN** the file has a name and says that it was derived, or anything else than that the user gave it
- **THEN** the session has no title

#### Scenario: A session in the home folder
- **WHEN** `claude` runs in the home folder of the user
- **THEN** its project is `~`, and the name of the user is in no message

### Requirement: The sessions are read once a second
m-control SHALL read the folder once a second. A read that has not ended after 5 seconds SHALL count as failed. A
reading SHALL be told as current for 10 seconds; after that the session is `stale`. A change in a file SHALL be on
the board of the hub within about two seconds.

#### Scenario: A permission prompt appears
- **WHEN** Claude Code writes `waiting` and `permission prompt` into the file of a session
- **THEN** the session is `awaiting-permission` for the clients within two seconds

#### Scenario: A state that lasts some milliseconds
- **WHEN** a file says `idle` for 5 ms between two times `busy`
- **THEN** the session is `working`, or it is `idle` for about one second when a read fell into those 5 ms, and
  `working` again after it
