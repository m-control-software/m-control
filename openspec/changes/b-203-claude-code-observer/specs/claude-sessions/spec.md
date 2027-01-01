# Spec Delta

## ADDED Requirements

### Requirement: The log of a session is found by the id of the session
m-control SHALL take as the log of a session the file under `projects` in the config folder whose name is the id of
the session and `.jsonl`, in a folder directly below `projects`. It SHALL build no path from a text of a session file
but from an id of letters, digits and `-`. It SHALL NOT read the log of a helper. A log that is not found SHALL be no
fault, and SHALL be looked for again when the session has done something.

#### Scenario: A session that has had no turn yet
- **WHEN** a session is new and Claude Code has written no log for it
- **THEN** the session is shown as its session file says, and the log has no line about a fault

#### Scenario: An id that is a path
- **WHEN** a session file names an id with `..` or a separator of folders in it
- **THEN** no file is looked for, and the session is shown as its session file says

#### Scenario: A helper has a log of its own
- **WHEN** a helper of a session works and writes its own log below the one of the session
- **THEN** that log is never opened

### Requirement: Only the end of a log is read, and only when it can say something
m-control SHALL read at most the last 256 kB of a log, whatever its size, and only when it is a regular file: no link
and no other kind of file. It SHALL look at a log only while the session file says `idle`, `shell` or `dialog open`,
and SHALL read it only when its size or its time of change differs from the last read. It SHALL have no log open
while another file of the reading is open. It SHALL NOT write to a log, change one or remove one.

#### Scenario: A session that works
- **WHEN** the file of a session says `busy` for an hour
- **THEN** its log is not opened in that hour

#### Scenario: An idle session whose log does not change
- **WHEN** a session is idle for an hour and nothing is appended to its log
- **THEN** its log is read once, and not again in that hour

#### Scenario: A very large log
- **WHEN** the log of a session has 200 MB
- **THEN** its end is read as fast as the one of a small log, and the other sessions are read as before

#### Scenario: A link with the name of a log
- **WHEN** the log of a session is a link to another file
- **THEN** it is not opened

### Requirement: Nothing of a log leaves it but six fields
From a line of a log m-control SHALL take only: the kind of the line, its time, whether it belongs to a helper,
whether it is a note of Claude Code itself, whether it is an error of the service, and why the message stopped. Every
other field SHALL be dropped unread, also the text of a message and whatever a tool got or gave. No text of a log and
no message of an error about a log SHALL reach a log of the hub or a client.

#### Scenario: A marked text in every other field
- **WHEN** every other value and every key of the lines of a log holds a marked text
- **THEN** that text is in no message to a client and in no line of the log of the hub

#### Scenario: A line that is no JSON
- **WHEN** a line of a log is half a text with a token in it
- **THEN** the line is skipped, and no part of it is in a message or in the log of the hub

### Requirement: The end of a turn is the latest message of the chat
m-control SHALL take as the last message of a session the line of the user or of the agent with the latest time in
what it read, and not the last one in the file. It SHALL leave out lines of a helper, notes of Claude Code itself,
lines without a time, and the last line when no line break ends it.

#### Scenario: Lines that are not in the order of their times
- **WHEN** the line of an answer is followed in the file by a line of the user with an earlier time
- **THEN** the answer is the last message

#### Scenario: Half a line
- **WHEN** the log ends in the middle of a line while Claude Code writes it
- **THEN** that line does not count until it is whole

#### Scenario: A log without the line that ends a turn in a terminal
- **WHEN** a session in the desktop app or in VS Code finishes a turn, whose logs have no line for the length of a turn
- **THEN** the end of that turn is found as in a terminal

### Requirement: A turn that ended by itself leaves a result
When the session file says `idle`, and the last message of the log is one of the agent that stopped because its turn
was over, and that message is later than the last prompt that the session file names, m-control SHALL say that the
turn finished by itself, since the time of that message. In every other case it SHALL NOT say how the turn ended.

#### Scenario: The agent finishes
- **WHEN** a working session goes to `idle`, and its log ends with an answer that stopped by itself
- **THEN** the session is `done`, verified, since the time of that answer

#### Scenario: Esc while the answer is written
- **WHEN** the user stops a turn while text comes, and the session goes to `idle`
- **THEN** the session is `idle`

#### Scenario: Esc before the first word
- **WHEN** the user stops a turn before the agent has written anything, after a turn that had finished
- **THEN** the session is `idle`, and the result of the turn before does not come back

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

### Requirement: A turn that ended with an error of the service has probably failed
When the session file says `idle` and the last message of the log is an error of the service that is later than the
last prompt, m-control SHALL say that the turn failed, marked as not verified.

#### Scenario: The service refuses
- **WHEN** a turn ends because the service answered with an error, and the session goes to `idle`
- **THEN** the session is `failed`, marked as not verified

#### Scenario: The next turn works
- **WHEN** the user sends a prompt in that session and the agent finishes
- **THEN** the session is `working` and then `done`

### Requirement: A dialog after a turn that ended by itself is a menu of the user
When the session file says `waiting` and `dialog open`, and the log says that the last turn finished by itself,
m-control SHALL NOT report a request: the session SHALL be shown as that finished turn leaves it. A dialog that is
younger than a second, whose log does not say so yet, SHALL be looked at once more within the same read. Where the log
does not say that the turn finished, the dialog SHALL be reported as before.

#### Scenario: A menu that waited for the end of a turn
- **WHEN** the user types a command that opens a menu while a turn runs, and the turn finishes and the menu opens
- **THEN** the session is `done`, and never waits

#### Scenario: A menu in a session with a result
- **WHEN** the user opens a menu in a session that is `done`, and closes it after half a minute
- **THEN** the session is `done` for all of that time, since the time that it had

#### Scenario: A menu that is opened and closed between two reads
- **WHEN** a menu is opened and closed within half a second in a session that is `done`
- **THEN** the session is `done` since the time that it had, and nothing about it is new

#### Scenario: A dialog that stops a turn
- **WHEN** the file said `busy` at the last reading and now says `dialog open`, and the log has no end of that turn
- **THEN** the session is `awaiting-input`, marked as not verified

### Requirement: A command in the background is no work after the turn has ended
When the session file says `shell` and the log says that the last turn finished by itself, m-control SHALL report a
turn that is over and finished. Otherwise `shell` SHALL stay a turn that probably runs.

#### Scenario: A server that runs all day
- **WHEN** the agent starts a command in the background and finishes its answer
- **THEN** the session is `done`, and not `working`, for as long as the command runs

#### Scenario: The command ends
- **WHEN** that command ends and Claude Code starts a turn by itself
- **THEN** the session is `working`, and `done` again when that turn finishes

### Requirement: A log that cannot be used changes nothing
A log that is missing, cannot be opened, has no whole line in what was read, has a last message that m-control does
not know, or has lines of a kind that it does not know SHALL leave the session as its session file says. The other
sessions of that read SHALL count as read. The log of the hub SHALL say once for a session that its log could not be
read, with the process id and a word for the reason.

#### Scenario: A last line that is longer than what is read
- **WHEN** the last message of a log is longer than 256 kB
- **THEN** the session is `idle` and not `done`, and the log of the hub has one line about it, without a path

#### Scenario: Another version of Claude Code
- **WHEN** the lines of a log have none of the fields that m-control knows
- **THEN** every session is shown as its session file says

## MODIFIED Requirements

### Requirement: Nothing of a session file leaves it but a fixed list of fields
From a session file m-control SHALL take only: the id of the session, its folder, its status, what it waits for, where
it runs, the start time of its process, the time of its status and of its last prompt, its name and where the name
is from. Every other field SHALL be dropped unread, whatever its name. Of its folder, only the last part SHALL be
told, as the project, and never the name of the home folder. No text of a file and no message of an error about a file
SHALL reach a log or a client.

#### Scenario: A field that looks like a credential
- **WHEN** a session file has a field with a token in it
- **THEN** the token is in no message to a client and in no line of the log

#### Scenario: A file that is no JSON
- **WHEN** a session file holds half a text with a token in it
- **THEN** the log has a line about a file that could not be read, with the process id, and without any part of the
  text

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
- **WHEN** the file says `shell`, and the log does not say that the last turn finished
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
