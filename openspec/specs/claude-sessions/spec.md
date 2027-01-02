# claude-sessions Specification

## Purpose

What m-control reads about the sessions of Claude Code on this machine: which files and which facts of a process, what
it never reads, and what each thing that a session file and the end of a log can say becomes on a tile. How a status follows from facts is in
`agent-sessions`, and what the hub does with a session is in `hub`.

## Requirements

### Requirement: The sessions are read from the config folder of each profile
m-control SHALL read the sessions of Claude Code from the folder `sessions` in the config folder of each profile of
Claude Code, and SHALL read no other config folder. While the config names no profile of Claude Code, or cannot be used, there
SHALL be one: the folder that the variable `CLAUDE_CONFIG_DIR` names in the environment of the hub, and `.claude` in the home
folder of the user when the variable is not set or empty.

#### Scenario: The usual place
- **WHEN** `CLAUDE_CONFIG_DIR` is not set, the config names no profile, and a session of Claude Code runs
- **THEN** its session is read from `.claude/sessions` in the home folder

#### Scenario: Another config folder
- **WHEN** the hub was started with `CLAUDE_CONFIG_DIR` set to another folder, and the config names no profile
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
From a session file m-control SHALL take only: its id, folder, status and reason to wait, where it runs, its name and
where that is from, the start time of its process, and the times of its status, its last prompt, its process and its
chat. Every other field SHALL be dropped unread. Of the folder only the last part SHALL be told, as the project, and
never the name of the home folder. No text of a file and no message of an error about one SHALL reach a log or a client.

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
the file names, where the log of the session says nothing else. It SHALL treat every status that it does not know
as "it cannot say", never as working or idle, and every reason for a wait that it does not know as a wait for
something unknown.

#### Scenario: A turn runs
- **WHEN** the file of a running session says `busy`
- **THEN** the session is `working`, verified

#### Scenario: No turn runs
- **WHEN** the file says `idle`, and the session has no log
- **THEN** the session is `idle`, verified

#### Scenario: A question
- **WHEN** the file says `waiting` and `input needed`
- **THEN** the session is `awaiting-input`, verified

#### Scenario: A dialog after a turn
- **WHEN** the file said `busy` at the last reading and now says `waiting` and `dialog open`, and the log does not say
  that the turn finished
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A dialog in an idle session
- **WHEN** the file said `idle` at the last reading and now says `waiting` and `dialog open`, and the session has no
  log
- **THEN** the session is `idle`, marked as not verified

#### Scenario: A menu stays a menu
- **WHEN** that file says `waiting` and `dialog open` for half a minute
- **THEN** the session is `idle`, marked as not verified, at every read of that time, and never waits

#### Scenario: A permission prompt
- **WHEN** the file of a running session says `waiting` and `permission prompt`
- **THEN** the session is `awaiting-permission`, verified, since the time in the file

#### Scenario: A command in the background
- **WHEN** the file says `shell`, and the session has no log that can be read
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
years 2000 and 2100. A session SHALL NOT be `done` from its session file alone: the file does not say how a turn
ended. A new chat in the same process SHALL be the same session when the file names the start time of the
process; without one, the session before SHALL end and a new one SHALL be shown.

#### Scenario: A turn ends
- **WHEN** the file of a working session says `idle`, and the log of the session cannot be read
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

### Requirement: A file that hangs leaves the other sessions readable
m-control SHALL wait at most one second for one session file, or one log for the status. One that has not answered by then SHALL count as
one that cannot be read, and SHALL NOT be asked again before it has answered. It SHALL NOT count as open for the rule
that one file is open at a time. While two files hang, whichever profiles they belong to, no other one SHALL be opened.
A conversation SHALL NOT count as one of the two: it has a limit of its own in `hub`.

#### Scenario: A session file that hangs
- **WHEN** the file of one session never answers, and another session begins to wait for a permission
- **THEN** the second session is `awaiting-permission` with a new reading, and only the first one gets old

#### Scenario: A log that hangs
- **WHEN** the log of one session never answers
- **THEN** that session is shown as its session file says, and the other sessions with what their logs say

#### Scenario: A file that answers again
- **WHEN** a file that hung for a minute answers
- **THEN** its session is read again within two seconds

#### Scenario: Many files that hang
- **WHEN** no file of a config folder answers
- **THEN** two reads of a file are open at the most, and its sessions get old

#### Scenario: A conversation that hangs, and a session file
- **WHEN** the read of a conversation hangs, the file of a second session hangs too, and a third one begins to wait
- **THEN** the third session is `awaiting-permission` with a new reading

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
the board of the hub within about two seconds. Nothing SHALL watch a folder: the timer alone starts a read.

#### Scenario: A permission prompt appears
- **WHEN** Claude Code writes `waiting` and `permission prompt` into the file of a session
- **THEN** the session is `awaiting-permission` for the clients within two seconds

#### Scenario: A state that lasts some milliseconds
- **WHEN** a file says `idle` for 5 ms between two times `busy`
- **THEN** the session is `working`, or it is `idle` or `done` for about one second when a read fell into those 5 ms,
  and `working` again after it

### Requirement: The log of a session is found by the id of the session
m-control SHALL take as the log of a session the file named by the id of the session and `.jsonl`, in a folder directly
below `projects` in the config folder. Only an id of letters, digits and `-` SHALL become part of a path. The log of a
helper SHALL NOT be read. A log that is not found SHALL be no fault, and SHALL be looked for again when the session has
done something. One that was found and is gone SHALL be looked for again at the next read.

#### Scenario: A session that has had no turn yet
- **WHEN** a session is new and Claude Code has written no log for it
- **THEN** the session is shown as its session file says, and the log has no line about a fault

#### Scenario: An id that is a path
- **WHEN** a session file names an id with `..` or a separator of folders in it
- **THEN** no file is looked for, and the session is shown as its session file says

#### Scenario: The log moves
- **WHEN** Claude Code goes into a worktree during a turn, and its log goes on in another folder below `projects`
- **THEN** the end of that turn is found in the new place, and the session is `done`

#### Scenario: A helper has a log of its own
- **WHEN** a helper of a session works and writes its own log below the one of the session
- **THEN** that log is never opened

### Requirement: Of two logs with one name, the one that changed last counts
Of two logs with the name of one session, m-control SHALL take the one that changed last. When a session did something
and its log did not change, it SHALL look for a newer one for five seconds. It SHALL look through the folders for that at
most 12 times in a minute for one session. Only in the second after a dialog has opened SHALL it look whatever that
number is.

#### Scenario: Two logs with one name
- **WHEN** a copy of a log lies in another folder and is newer than the log itself, and the session then finishes a turn
- **THEN** the session is `done`, from the log that Claude Code goes on with

#### Scenario: A session that changes all the time
- **WHEN** the status of a session changes every second for a minute, and nothing is written to its log
- **THEN** the folders are looked through 12 times in that minute

#### Scenario: A dialog after many changes
- **WHEN** the folders were looked through 12 times in this minute, and a dialog opens whose turn is in another log
- **THEN** that log is found in the read that finds the dialog

### Requirement: At most 2,000 folders are looked into for a log
m-control SHALL look into at most 2,000 folders below `projects`. When there are more and the log of a session is in
none of those, the log of the hub SHALL say so, once for all sessions.

#### Scenario: More folders than are looked into
- **WHEN** there are 2,100 folders, and the log of a session is in the last one
- **THEN** the session is shown as its session file says, and the log of the hub has one line with the word
  `too-many-folders`

### Requirement: For the status, only the end of a log is read, and only when it can say something
For the status of a session m-control SHALL read at most the last 256 kB of a log, whatever its size, and only when it
is a regular file. For the status it SHALL look at a log only while the session file says `idle`, `shell` or
`dialog open`, and SHALL read it only when its size or its time of change differs from the last read. It SHALL have no
log open for the status while another file of the reading is open. It SHALL never write to a log, change or remove one.

#### Scenario: A session that works
- **WHEN** the file of a session says `busy` for an hour, and nobody asks for its conversation
- **THEN** its log is not opened in that hour

#### Scenario: An idle session whose log does not change
- **WHEN** a session is idle for an hour, nothing is appended to its log, and nobody asks for its conversation
- **THEN** its log is read once, and not again in that hour

#### Scenario: A very large log
- **WHEN** the log of a session has 200 MB
- **THEN** its end is read as fast as the one of a small log, and the other sessions are read as before

#### Scenario: A link with the name of a log
- **WHEN** the log of a session is a link to another file
- **THEN** it is not opened

### Requirement: For the status, nothing of a log leaves it but six fields
For the status m-control SHALL take from a line of a log only: its kind, its time, whether it belongs to a helper,
whether it is a note of Claude Code itself, whether it is an error, and why the message stopped: its turn was over, it
called a tool, or something else. No text of a log and no message of an error about a log SHALL reach a log of the hub,
a state that is kept, or a client, but as the entries of a conversation that a client asked for.

#### Scenario: A marked text in every other field
- **WHEN** every other value and every key of the lines of a log holds a marked text, and nobody asks for the
  conversation
- **THEN** that text is in no message to a client and in no line of the log of the hub

#### Scenario: A line that is no JSON
- **WHEN** a line of a log is half a text with a token in it
- **THEN** the line is skipped, and no part of it is in a message, in an entry of a conversation or in the log of the hub

### Requirement: The end of a turn is the latest message of the chat
m-control SHALL take as the last message of a session the line of the user or of the agent with the latest time in
what it read, and not the last one in the file. Of two with the same time it SHALL take the one that stands later. It
SHALL leave out lines of a helper, notes of Claude Code itself, lines without a time, and the last line when no line
break ends it.

#### Scenario: Lines that are not in the order of their times
- **WHEN** the line of an answer is followed in the file by a line of the user with an earlier time
- **THEN** the answer is the last message

#### Scenario: Half a line
- **WHEN** the log ends in the middle of a line while Claude Code writes it
- **THEN** that line does not count until it is whole

#### Scenario: A log without the line that ends a turn in a terminal
- **WHEN** a session in the desktop app or in VS Code finishes a turn, whose logs have no line for the length of a turn
- **THEN** the end of that turn is found as in a terminal

### Requirement: Only a message of the turn that ended last counts
m-control SHALL use the last message only when it is later than each of these times that it knows: the last prompt, the
start of the chat in this process, the start of the process, and the start of the last `busy` that it read. An
answer that is not later than the first look at its session SHALL be no result.

#### Scenario: Esc before the first word
- **WHEN** the user stops a turn before the agent has written anything, after a turn that had finished
- **THEN** the session is `idle`, and the result of the turn before does not come back

#### Scenario: An old chat in a new process
- **WHEN** the user goes on with a chat whose last answer is a day old, and the first read finds a file without a status
- **THEN** the session is `idle` at the next read, and not `done`

#### Scenario: An old chat in the same process
- **WHEN** a session that was read gets the id of an older chat, whose log ends with an answer that stopped by itself
- **THEN** the session is `idle`, and not `done`

#### Scenario: The chat is made shorter
- **WHEN** the user runs `/compact` in a session that is `done`, and a read falls between the end of that work and its
  lines in the log
- **THEN** the session is `idle`, and not `done` for a second

#### Scenario: The first look fails
- **WHEN** the log of an idle session cannot be opened at the first look of the hub, and can at the next one
- **THEN** the session is `idle` at both

#### Scenario: A later look fails
- **WHEN** the log of a session with an old answer cannot be opened for one read, an hour after the hub has started
- **THEN** the session is `idle` before, during and after it

#### Scenario: The first look fails while a dialog stops a turn
- **WHEN** the log of a session with `dialog open` cannot be opened at the first look of the hub, and ends with a call of
  a tool at the next one
- **THEN** the session is `awaiting-input` from then on, marked as not verified

### Requirement: A turn that ended by itself leaves a result
When the session file says `idle`, and the last message of the log counts, is one of the agent, is no error and stopped
because its turn was over, m-control SHALL say that the turn finished by itself, since the time of that message. Of a
last message that is neither that nor an error it SHALL NOT say how the turn ended.

#### Scenario: The agent finishes
- **WHEN** a working session goes to `idle`, and its log ends with an answer that stopped by itself
- **THEN** the session is `done`, verified, since the time of that answer

#### Scenario: Esc while the answer is written
- **WHEN** the user stops a turn while text comes, and the session goes to `idle`
- **THEN** the session is `idle`

#### Scenario: A permission is denied
- **WHEN** the user denies a permission, or presses Esc at the prompt, and the session goes to `idle`
- **THEN** the session is `idle`

#### Scenario: The log is later than the session file
- **WHEN** a session goes to `idle` and the answer is appended to the log half a second later
- **THEN** the session is `idle` for at most one read, and `done` after it

#### Scenario: A new chat
- **WHEN** the user starts a new chat in a session that is `done`
- **THEN** the session is `idle`

#### Scenario: The hub starts
- **WHEN** the hub first sees a session whose log ends with an answer that stopped by itself
- **THEN** the session is `idle`

### Requirement: A turn that ended with an error has failed
When the session file says `idle`, and the last message of the log counts and is an error, m-control SHALL say that the
turn failed.

#### Scenario: The service refuses
- **WHEN** a turn ends because the service answered with an error, and the session goes to `idle`
- **THEN** the session is `failed`, verified

#### Scenario: An answer that was cut
- **WHEN** an answer reaches its limit of length, Claude Code goes on by itself, gives up and writes an error
- **THEN** the session is `working` until then, and `failed` after it

#### Scenario: The hub starts after a failure
- **WHEN** the hub first sees a session whose log ends with an error
- **THEN** the session is `failed`

#### Scenario: The next turn works
- **WHEN** the user sends a prompt in that session and the agent finishes
- **THEN** the session is `working` and then `done`

### Requirement: A dialog that stops a turn is a wait
When the session file says `waiting` and `dialog open`, and the last message of the log counts and called a tool,
m-control SHALL report an open request of an unknown kind, whatever it read before. Where the log says neither this nor
that the turn has ended, the dialog SHALL be reported as before.

#### Scenario: A dialog that stops a turn
- **WHEN** auto mode cannot run its check and asks the user, in a turn that no read has seen
- **THEN** the session is `awaiting-input`, marked as not verified, for as long as the dialog is open

#### Scenario: The hub starts while a dialog stops a turn
- **WHEN** the hub first sees a session with `dialog open`, whose log ends with a call of a tool
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A dialog of which the log says nothing
- **WHEN** the file said `busy` at the last reading and now says `dialog open`, and the log has neither a call of a tool
  nor an end of that turn as its last message
- **THEN** the session is `awaiting-input`, marked as not verified

### Requirement: A dialog near a message of its turn is a wait without a call too
When the session file says `dialog open`, and the last message of the log counts, m-control SHALL also report an open
request of an unknown kind when the dialog opened before that message, and when it opened at most a second after a
message that is no end of a turn.

#### Scenario: A dialog in a short turn, and the log has no call
- **WHEN** a dialog stops a turn 0.3 s after its prompt, no read has seen that turn, and its last message is the prompt,
  because a terminal on Windows can write a call only after the answer of the user
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A dialog in a turn that Claude Code started by itself
- **WHEN** a command in the background ends, Claude Code starts a turn by itself, and a dialog stops it within a second
- **THEN** the session is `awaiting-input`, marked as not verified, when the log has the line that began that turn

#### Scenario: A dialog that opened before the answer
- **WHEN** the file says `dialog open`, and the answer is written half a second after the dialog opened
- **THEN** the session is `awaiting-input`, marked as not verified

### Requirement: A dialog after a turn that has ended is a menu of the user
When the session file says `waiting` and `dialog open`, and the last message of the log counts and is the end of a turn
that finished or failed, m-control SHALL report no request, and that turn as it ended. It SHALL NOT do so when the
dialog opened more than a second after that message and the last read that found `busy`, `idle` or `shell` found `busy`.
A dialog that is younger than a second, and whose log says nothing about it, SHALL be looked at once more within the
same read.

#### Scenario: A menu that waited for the end of a turn
- **WHEN** the user types a command that opens a menu while a turn runs, and the turn finishes and the menu opens
- **THEN** the session is `done`, and never waits

#### Scenario: A menu in a session with a result
- **WHEN** the user opens a menu in a session that is `done`, and closes it after half a minute
- **THEN** the session is `done` for all of that time, since the time that it had

#### Scenario: A menu that is opened and closed between two reads
- **WHEN** a menu is opened and closed within half a second in a session that is `done`
- **THEN** the session is `done` since the time that it had, and nothing about it is new

#### Scenario: A menu that a helper waits for
- **WHEN** a menu is open while a helper works after the end of the turn, the file says `busy` for ten seconds more, and
  then `dialog open`
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A dialog of a helper
- **WHEN** a helper goes on after the end of the turn, and a dialog stops it two seconds after that end
- **THEN** the session is `awaiting-input`, marked as not verified

#### Scenario: A menu after the helper has ended
- **WHEN** that helper ends, the file says `idle` for a while, and then the user opens a menu
- **THEN** the session stays `done`

### Requirement: A command in the background is no work after the turn has ended
When the session file says `shell` and the log has a last message, m-control SHALL read it as `idle`: a turn that is
over, that finished, failed, or ended in a way that is not known. Without one `shell` SHALL stay a turn that probably
runs.

#### Scenario: A server that runs all day
- **WHEN** the agent starts a command in the background and finishes its answer
- **THEN** the session is `done`, and not `working`, for as long as the command runs

#### Scenario: A turn fails while a server runs
- **WHEN** a command runs in the background, and the next turn ends with an error
- **THEN** the session is `failed`

#### Scenario: A turn is stopped while a server runs
- **WHEN** a command runs in the background, and the user stops the next turn with Esc
- **THEN** the session is `idle`

#### Scenario: The command ends
- **WHEN** that command ends and Claude Code starts a turn by itself
- **THEN** the session is `working`, and `done` again when that turn finishes

### Requirement: A log that cannot be used changes nothing
A log that is missing, cannot be opened, has no whole line in what was read, or has no message that m-control
knows SHALL leave the session as its session file says. The other
sessions of that read SHALL count as read. The log of the hub SHALL say once for a session that its log could not be
read, with the process id and a word for the reason.

#### Scenario: A last line that is longer than what is read
- **WHEN** the last message of a log is longer than 256 kB
- **THEN** the session is `idle` and not `done`, and the log of the hub has one line about it, without a path

#### Scenario: Another version of Claude Code
- **WHEN** the lines of a log have none of the fields that m-control knows
- **THEN** every session is shown as its session file says

### Requirement: Once the config names profiles, the variable does not count
When the config names profiles of Claude Code, the folders SHALL be `.claude` in the home folder and the `dir` of
every entry, and `CLAUDE_CONFIG_DIR` in the environment of the hub SHALL NOT count. A `dir` SHALL mean what
`CLAUDE_CONFIG_DIR` means to Claude Code.

#### Scenario: Two profiles
- **WHEN** the config names one folder for Claude Code, and a session runs there and one in `.claude` of the home
  folder
- **THEN** both sessions are shown, whichever terminal started the hub

#### Scenario: The variable and a list
- **WHEN** the config names a profile, and the hub was started with `CLAUDE_CONFIG_DIR` set to a third folder
- **THEN** the third folder is not read

### Requirement: Each profile is read by itself
Each config folder SHALL be read once a second by itself, with its own time limit and its own state. A folder that
does not exist, cannot be read or does not answer SHALL change nothing for the sessions of another folder. What this spec says of "the folder" SHALL hold for each of them.

#### Scenario: A folder that is not there yet
- **WHEN** the config names a folder that does not exist, and sessions run in the usual folder
- **THEN** those sessions are shown, nothing has failed, and the first session that is started in the named folder
  shows up without a restart of the hub

#### Scenario: A folder that does not answer
- **WHEN** the listing of one folder never ends
- **THEN** the sessions of the other folders are read once a second as before

### Requirement: All profiles share the helper on Windows
However many profiles are read, at most one helper SHALL run for one hub. Two reads that need start times at the same
moment SHALL both be answered, one after the other. No read SHALL wait more than 2 seconds in all for its start
times, also when another read asks before it. While the helper has not given its first answer, no read SHALL wait for
it at all.

#### Scenario: Three profiles
- **WHEN** a hub on Windows has read sessions of three profiles for an hour
- **THEN** one process of PowerShell belongs to it

#### Scenario: Two reads at once
- **WHEN** two profiles are read at the same moment, and the helper answers in time
- **THEN** the sessions of both are verified

#### Scenario: The helper is starting
- **WHEN** a session starts in each of two profiles, and PowerShell needs 5 seconds to start
- **THEN** both are shown within about two seconds, marked as not verified until it answers

#### Scenario: A slow answer and a second read
- **WHEN** the helper needs 3 seconds for the answer to one read, and another profile is read meanwhile
- **THEN** both reads give their sessions marked as not verified within 2 seconds each, and no session ever gets the
  start time of another process

### Requirement: The log of a conversation is found as the log of the status is
For a conversation m-control SHALL take the log that the session id in the session file names, by the rules by which
the log for the status is found, in the config folder of the profile of that session and in no other. It SHALL find it
also while the session file says `busy`, and SHALL open a regular file only. A session without a log SHALL have no
conversation yet, and its log SHALL be looked for again only as the one for a dialog is. Nothing that a client sent SHALL become a
part of a path.

#### Scenario: A session that has worked since the hub started
- **WHEN** the conversation of a session is asked for whose file has said `busy` ever since the hub runs
- **THEN** its log is found and read

#### Scenario: Two profiles with a log of one name
- **WHEN** two profiles each have a log with the name of the session
- **THEN** only the one in the folder of the profile of the session is read

#### Scenario: A new chat in the same terminal
- **WHEN** the user clears the chat of a session whose conversation is open, and asks with the cursor of before
- **THEN** the answer begins anew, with the log of the new chat

#### Scenario: A link
- **WHEN** the log of a session is a link to another file
- **THEN** it is not opened, and the session has no conversation

### Requirement: A part of a log is read, never the whole
For one request m-control SHALL read a log in parts of 256 kB, backwards from its end or from a place, or forwards from
one, and SHALL stop when it has parsed 2 MB of lines or has 200 entries, but never before one whole line. It SHALL cut
what it reads at line ends only, and SHALL NOT read a last line that has no line end. What one request costs SHALL NOT
depend on the size of the log, nor on how many of its lines are empty.

#### Scenario: A log of 200 MB
- **WHEN** the end of the conversation of a log of 200 MB is asked for
- **THEN** at most 2 MB of it are parsed, and the answer comes as for a small log

#### Scenario: A log of blank lines
- **WHEN** the end of a log is 50 MB of line ends
- **THEN** one request goes through a part of them, and holds nothing for a line without an entry

#### Scenario: A line that is being written
- **WHEN** the last line of a log has no line end yet
- **THEN** it is in no answer, and in the answer to the first request after it was finished

#### Scenario: A line that is no JSON, in the middle
- **WHEN** one line of a log is half a text
- **THEN** it is skipped, and the lines before and after it are read

#### Scenario: Forwards
- **WHEN** 5 MB of lines were added behind a place, and a request reads forwards from it
- **THEN** its entries are the oldest of them, and it says where it stopped and that there is more

### Requirement: A line that is too large is a note
m-control SHALL parse a line of a log of up to 8 MB, and none whose brackets are nested deeper than 64 levels, which
it SHALL find out in one pass over the bytes of the line before it parses it. It SHALL look through at most 16 MB in
one request for the end of a longer line. The conversation SHALL have one note in the place of a line that is not
parsed, and SHALL go on before and after it.

#### Scenario: A prompt with three pictures
- **WHEN** the last prompt of the user is one line of 1.9 MB, with a text and three pictures
- **THEN** the conversation has the text of that prompt, and nothing of the pictures

#### Scenario: One line of 50 MB
- **WHEN** a log has one line of 50 MB before its last messages
- **THEN** the first answer has the messages after it, each request for older ones looks through at most 16 MB, the
  line becomes one note, and the messages before it follow

#### Scenario: Brackets
- **WHEN** a line is 8 MB of opening brackets
- **THEN** it is not parsed, and the conversation has a note in its place

### Requirement: A place in a log is good only for the file that it was made for
A cursor SHALL name the log of the session and a place in it. When the log of the session is another one now, when it
is shorter than the place, or when the place is not the start of a line, the answer SHALL begin at the end of the
conversation anew and say so. A log that is gone SHALL be a conversation that is not there yet.

#### Scenario: A log that was shortened
- **WHEN** a log is replaced by a shorter one between two requests
- **THEN** the second answer begins anew, and has no line twice and no half line

#### Scenario: A log that is removed
- **WHEN** a log is removed between the look at it and its read
- **THEN** the answer says that there is no conversation yet, and is no fault

### Requirement: A place inside of a line says that it is one
A request that stops inside of a line that is too large SHALL give a cursor that differs from one for a place between
two lines. Only the next request with that cursor SHALL go on inside of the line, and none SHALL take the rest of a line
for a whole one.

#### Scenario: The same place with the other kind of cursor
- **WHEN** a request names the middle of a line with a cursor for a place between two lines
- **THEN** the answer begins at the end of the conversation anew

### Requirement: What leaves a log for a conversation is picked field by field
For a conversation m-control SHALL take from a line of a message: its kind, its time, its parts of text; of a call its
id, its name and the fields of its input that a fixed table names for that tool; of a result the id of its call,
whether it is an error and whether the user refused it. A field that is not of the kind that the table expects SHALL
count as not there.

#### Scenario: A tool with a large input
- **WHEN** the agent writes a file of 100 kB
- **THEN** the entry names the file, and has nothing of its content

#### Scenario: An edit
- **WHEN** the agent replaces one text of a file with another
- **THEN** the entry names the file, and has neither text

#### Scenario: A field of another kind
- **WHEN** the command of a call is a list and not a text
- **THEN** the entry is a `run` that says `null` for what it is about

#### Scenario: One answer in three lines
- **WHEN** an answer of the model is three lines: its thinking, a text, and a call
- **THEN** the conversation has one `said` and one `call`, in that order

### Requirement: A file is named from the folder of the session
What a call is about SHALL name a file from the folder of the session when it is inside of it, with `/`, and otherwise
by its name alone. The folder SHALL be the one that the line of the call names. Two paths of Windows SHALL be compared
without regard to case.

#### Scenario: Inside and outside
- **WHEN** the agent reads one file below the folder of the session and one in the home folder of the user
- **THEN** the first is named from that folder, and the second by its name alone

#### Scenario: The root
- **WHEN** the agent reads `/`, which has no name
- **THEN** the call is about `/`

#### Scenario: A drive letter in another case
- **WHEN** the folder of the session begins with `d:\` and the file of a call with `D:\`
- **THEN** the file is named from the folder

### Requirement: What the user said is what he typed
A message of the user SHALL be a line that Claude Code marks as typed by a person, and the prompt that he typed while
a turn ran. A line that it marks as a notice of its own SHALL be left out. One without a mark, or with one that
m-control does not know, SHALL count unless its text begins with a tag that Claude Code writes for a notice or for what
a command printed. A command of the user's own SHALL be shown as the command and its arguments.

#### Scenario: A helper has finished
- **WHEN** Claude Code writes a user line that tells the agent that a helper has finished
- **THEN** the conversation has no message of the user for it

#### Scenario: A prompt from a place that nobody knows
- **WHEN** a line of the user is marked with a word that m-control does not know, and begins with no such tag
- **THEN** the conversation has it as a message of the user

#### Scenario: A prompt while a turn runs
- **WHEN** the user types a prompt while the agent works
- **THEN** the conversation has it as a message of the user

#### Scenario: A command of his own
- **WHEN** the user runs a command of his own with two arguments
- **THEN** the conversation has a message of the user with the name of the command and both arguments, and no tag

### Requirement: What an editor adds is not the prompt
What an editor adds before the words of a prompt, in tags of its own, SHALL be left out of the message of the user. What
the user typed SHALL stay, also when it stands behind such a tag in the same text.

#### Scenario: An open file, and the prompt behind it
- **WHEN** a prompt is one text: the tag in which the editor names the open file, and then what the user typed
- **THEN** the message of the user has what he typed, and nothing of the tag

### Requirement: What never leaves a log
For a conversation m-control SHALL take nothing of: the thinking of the model, what a tool gave, a line or a log of a
helper, a note of Claude Code itself, a picture, and the credential field. An error that ended a turn SHALL be what the
agent said, marked as failed. Each text with which Claude Code records that the user interrupted, and the summary of a
compaction, SHALL be a note, and not a message of the user.

#### Scenario: A marked text in what is left out
- **WHEN** the thinking, the results of tools, the lines of a helper, the notes, the summary of a compaction and the
  credential field of a log hold a marked text
- **THEN** no entry has it

#### Scenario: Esc in an answer, and at a permission
- **WHEN** the user stops one turn with Esc while the agent writes, and another one at a permission
- **THEN** the conversation has a note that he interrupted for each, and no message of the user with those words

### Requirement: A conversation that cannot be read is one word
When a log cannot be opened or read, when its read takes longer than the limit, or when another read is open,
m-control SHALL say that the conversation could not be read this time, and SHALL tell the hub one word of a fixed list
with the process id, once for each session and word. It SHALL NOT pass on an error, a path or a line.

#### Scenario: A log that another program holds
- **WHEN** a log cannot be opened
- **THEN** the answer says that it could not be read this time, and a second request a moment later reads it

### Requirement: The folder of a session is read for a request
m-control SHALL give the folder of a session of Claude Code only for a request to open it: it SHALL read the session
file of that process again, take the working folder from it, and keep it in no state. For a session that has ended,
a file that cannot be read and a file without a folder, it SHALL say that it has none.

#### Scenario: A session that changed nothing
- **WHEN** the folder of a session is asked for twice
- **THEN** the session file is read twice, and nothing of the first answer is held between them

#### Scenario: A session that has ended
- **WHEN** the folder of a session is asked for after its process has gone
- **THEN** the answer is that there is none

### Requirement: A second helper on Windows looks for a window, and ends by itself
To show the window of a session or to open its folder on Windows, m-control SHALL start a Windows PowerShell for that
one request, under every rule of the helper for start times, and it SHALL compile nothing. It SHALL get the id of a
process and its start time, or a folder, on its input and never on its command line, and SHALL answer with words
from fixed lists and nothing else. It SHALL NOT be the helper for start times, which stays as it is.

#### Scenario: How it is started
- **WHEN** the window of a session is looked for
- **THEN** the helper runs by its full path in the folder of Windows, without a window and a profile, with its script
  as readable text on its command line, and with no encoded command, downloaded code or script file

#### Scenario: What the helper is given
- **WHEN** the window of a session is looked for
- **THEN** the helper got digits only, and no folder, title or name

#### Scenario: What the helper for a folder is given
- **WHEN** the folder of a session is opened
- **THEN** the helper got the folder on its input, and its command line is the same for every folder

#### Scenario: An answer that is no answer
- **WHEN** the helper prints anything but one line of words from its lists
- **THEN** the outcome is `failed`, and nothing of what it printed is passed on

#### Scenario: The start times go on
- **WHEN** the helper for a window hangs
- **THEN** the helper for start times answers as before

### Requirement: Three events of Claude Code are used
Of the hook events of Claude Code, m-control SHALL take `PermissionRequest` as "asks for a permission", which names the
kind of a wait and makes none; `Notification` as "a permission is waited for" with the type `permission_prompt`, and as
"an answer is waited for" with the types `elicitation_dialog` and `agent_needs_input`; and `PermissionDenied` as "has
moved on". Every other event, `Stop`, `StopFailure` and `Interrupt` too, and every other type SHALL change nothing.

#### Scenario: A permission in a terminal
- **WHEN** Claude Code runs the hook for `PermissionRequest` in a session whose file says `dialog open`
- **THEN** the session is `awaiting-permission`

#### Scenario: A question
- **WHEN** Claude Code asks a question, its file says `input needed`, and it runs the hook for `PermissionRequest`
- **THEN** the session is `awaiting-input`

#### Scenario: A question that the file does not name
- **WHEN** Claude Code asks a question, its file says only that something is open, and it runs the hook for
  `PermissionRequest`
- **THEN** the session is `awaiting-permission`: no event of Claude Code says that it is a question

#### Scenario: Nobody can be asked
- **WHEN** `claude -p` runs the hook for `PermissionRequest` and refuses the call by itself, and its file says `busy`
- **THEN** the session is `working`

#### Scenario: A notification that nobody waits for
- **WHEN** Claude Code runs the hook for a `Notification` with the type `idle_prompt` or `auth_success`
- **THEN** no session changes

#### Scenario: A helper asks
- **WHEN** the hook runs for a `PermissionRequest` of a helper of the agent
- **THEN** the session of the helper's chat waits, and there is still one session

#### Scenario: The chat ends its turn while a helper asks
- **WHEN** a session waits for a helper, by the word of a hook or by its file, and Claude Code runs the hook for the
  `Stop` of the chat
- **THEN** the session still waits

### Requirement: The hooks of Claude Code add nothing where they do not run
The status of a session of Claude Code SHALL be the one that its files give whenever no hook event arrives: with no
hook set up, with hooks that a policy blocks, and with no hub reachable from the hook.

#### Scenario: Hooks are blocked
- **WHEN** a managed policy keeps Claude Code from running the hook
- **THEN** every recorded situation of the files gives the status that it gave before this change
