# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Only the end of a log is read, and only when it can say something`
- TO: `### Requirement: For the status, only the end of a log is read, and only when it can say something`
- FROM: `### Requirement: Nothing of a log leaves it but six fields`
- TO: `### Requirement: For the status, nothing of a log leaves it but six fields`

## MODIFIED Requirements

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

## ADDED Requirements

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
