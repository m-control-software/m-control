# Spec Delta

## MODIFIED Requirements

### Requirement: A tile promises nothing that it cannot do
A tile SHALL open its session with a tap, a click and Enter, and SHALL look as a control: it SHALL change under the
mouse, under a finger and with the keyboard focus. A spot without a session SHALL NOT look or act as a control. While
the hub does not answer, a tile SHALL still open its session, and the view SHALL say that the hub does not answer.

#### Scenario: A tap
- **WHEN** the user taps a tile
- **THEN** the session of that tile is open, and the lane is where it was

#### Scenario: A spot without a session
- **WHEN** the user taps a spot that has no session
- **THEN** nothing on the page changes

#### Scenario: A wait in the lane
- **WHEN** the user taps the row of a session that waits, in the lane
- **THEN** that session is open

## ADDED Requirements

### Requirement: The lane lists who waits
The lane SHALL have one row for each session whose status needs the user, with its time, its project, and its status
with the place where it runs, the oldest wait first. A project with more than one session SHALL be named with the
title too. A row SHALL open its session with a tap, a click and Enter. The list SHALL have no wait bar, and SHALL be
there while a session is open beside the lane.

#### Scenario: A second wait
- **WHEN** one session waits, another one begins to wait, and a third session is open
- **THEN** within two seconds the lane has a row for each of the two, with the new one below the old one

#### Scenario: Nothing waits
- **WHEN** no session waits
- **THEN** the lane has no row, and says what it said before this change

### Requirement: The newest wait always has a row
When more sessions wait than the lane has room for, the list SHALL have the oldest waits, then one line that says how
many more wait, and the newest wait as its last row. No row SHALL be cut or covered, and the list SHALL NOT scroll. In
a window that is too low for two rows, the lane SHALL have only the newest and the oldest wait, each with its time, and
SHALL say of how many they are.

#### Scenario: Eight wait on the strip
- **WHEN** eight sessions wait in a window of 2560 × 720, and a ninth begins to wait
- **THEN** the last row is the ninth, and the line above it counts the ones that have no row

### Requirement: An open session shows what it is doing
The view of an open session SHALL show, without another tap, the steps of the last turn from the last prompt of the
user, each as one short sentence, and after them the last answer in full: every text of the agent since its last call
that has a result. A question SHALL be shown with its heading and with the description of each choice, and a plan that
waits in full.

#### Scenario: One tap
- **WHEN** the user taps the tile of a session that has asked a question after two paragraphs of reasons
- **THEN** the view shows the prompt, the steps, both paragraphs, and the question with its choices and their
  descriptions

#### Scenario: A long turn
- **WHEN** the last prompt is not in the first four answers of the hub
- **THEN** the steps begin with a line that earlier steps are not shown, and a button that asks for them

### Requirement: What waits is told by the status, and the place where it runs says for what
The view SHALL light what waits only while the status of the session says that it waits, and in the colour of "needs
you". For a permission it SHALL say that the place where the session runs shows for what, and below that, as open
right now, every call of the turn without a result, in full. For a question that the conversation does not have, it
SHALL say that this place shows it. It SHALL never say or hint that an open call is the one that waits.

#### Scenario: A permission, and the log has nothing
- **WHEN** a session in a terminal waits for a permission, and every call of its turn has a result
- **THEN** the view says that it needs permission and that the terminal shows for what, lit, and names no call

#### Scenario: One open call
- **WHEN** a session in a terminal waits for a permission, and one call has no result: a command of three lines
- **THEN** the view says the same, and below it "Open right now:" with all three lines

#### Scenario: Three open calls
- **WHEN** a session waits for a permission, and three calls of one answer have no result
- **THEN** the view shows all three below "Open right now:", and sets none of them apart

#### Scenario: A question that is not in the log
- **WHEN** a session in a terminal needs an answer, and its conversation ends with a result
- **THEN** the view says that it needs an answer and that the terminal shows the question, lit

#### Scenario: A call without a result in a session that works
- **WHEN** a session works, and its last call has no result
- **THEN** nothing in the view is lit

### Requirement: What waits is in sight when the view opens
When a view opens for a session that waits, the part that is lit SHALL be on the screen, also when a long text stands
before it.

#### Scenario: A question below a long text
- **WHEN** the user opens a session whose question follows 30 kB of text, in a window of 2560 × 720
- **THEN** the question is on the screen without a scroll

### Requirement: Calls become short steps
Calls of one kind that follow each other and went well SHALL be one step that names the first and counts the rest,
commands too. A call that failed, was refused or has no result SHALL be a step of its own that says so. A call that
m-control has no word for SHALL be a step with the name of its tool. What the agent said between two calls SHALL be no
step. No step SHALL say how long something took.

#### Scenario: Twelve files
- **WHEN** the agent read twelve files in a row
- **THEN** one step names the first file and says "and 11 more files"

#### Scenario: Sixty commands, one of which failed
- **WHEN** the agent ran sixty commands in a row, and the tenth failed
- **THEN** the steps are: nine commands, the one that failed, fifty commands

#### Scenario: A tool without a word
- **WHEN** the agent called a tool of a server that the user added, four times in a row
- **THEN** one step says that it used that tool 4 times

### Requirement: A command is named by what it does
A step SHALL name a command by its first line that is no comment, and SHALL say when more lines follow. A command of
comments alone SHALL be named by the first one.

#### Scenario: A command of several lines
- **WHEN** the agent ran a command of three lines: a comment, one that removes a folder, and a build
- **THEN** its step names the line that removes the folder, and says that more lines follow

### Requirement: The view shows the names of a session in full
The view of an open session SHALL show the project, the title and the branch of the session in full, on as many lines
as they need, in every font and in every window of at least 640 × 240 pixels. It SHALL also say the agent, the profile,
where the session runs, and the status with its time, as the tile does.

#### Scenario: A branch of 90 characters
- **WHEN** a session with a branch of 90 characters is open on the strip
- **THEN** every character of the branch can be read, and nothing of the head is cut or covered

### Requirement: No conversation is asked for before a tap
The page SHALL ask the hub for a conversation only while the view of that session is open, and SHALL drop every text of
it when the view closes. The open session SHALL be no part of the address of the page. While a view is open, the page
SHALL ask for what is new every two seconds, and at once when the stream says that the session changed; but not while
the tab is hidden, while the hub does not answer, or after an ended session was read once more.

#### Scenario: A page that only shows the board
- **WHEN** a page shows twenty sessions for an hour and nobody opens one
- **THEN** it has asked for no conversation

#### Scenario: A reload
- **WHEN** the page is loaded again while a session is open
- **THEN** it shows the board, and has asked for no conversation

#### Scenario: A new step
- **WHEN** the log of an open session gets the line of a call
- **THEN** the step is in the view within three seconds

#### Scenario: More than one answer holds
- **WHEN** the hub says that there is more behind its answer
- **THEN** the page asks again at once, until there is no more

### Requirement: The page asks less when there is nothing to read
While the hub says that a session has no conversation yet, the page SHALL ask every ten seconds, and at once when the
session changes. After an answer that it could not be read this time, it SHALL wait 2, 4 and 8 seconds and then 30
each time. For a session whose conversation m-control cannot read it SHALL NOT ask again. The page SHALL keep at most
2,000 entries of one conversation: above that, and while the reader is at the end, it SHALL begin anew from the end.

#### Scenario: A log that cannot be opened for an hour
- **WHEN** a view is open for an hour on a conversation that cannot be read
- **THEN** the page has asked about 120 times, and not 1,800 times

#### Scenario: A view that is open all day
- **WHEN** a view has 2,000 entries, the reader is at the end, and more arrive
- **THEN** the page drops what it has and shows the end, with the button for earlier ones

### Requirement: A switch shows the whole conversation
The view SHALL have a switch between the steps and the whole conversation: every message of the user and of the agent
that the hub gave, in order, with the steps between them. One line SHALL say what is left out: the thinking of the
agent, what the tools gave, and the work of helpers. A button SHALL ask for older entries until the beginning, and the
text on the screen SHALL stay where it is when they arrive.

#### Scenario: Older ones
- **WHEN** the user asks for older entries while he reads in the middle
- **THEN** the line under his finger is at the same height after they have arrived

#### Scenario: The beginning
- **WHEN** the hub says that there is nothing older
- **THEN** the button is gone, and a line says that the conversation begins here

#### Scenario: A part that is too large
- **WHEN** the conversation has a note that a part is too large to show
- **THEN** a line in that place says so

### Requirement: The view follows the end only for a reader who is there
When new entries arrive while the end of the text is on the screen, the view SHALL show them. When the reader has
scrolled away from the end, nothing SHALL move, and a line SHALL say that there is something new below, with a button
that leads to the end.

#### Scenario: Reading while the agent works
- **WHEN** the user reads the middle of a long answer and the agent says something new
- **THEN** the text does not move, a line says that there is more below, and its button shows the end

### Requirement: A long text can be read by touch, by mouse and with the keys
The text of an open session SHALL scroll with a finger, with the wheel and with the arrow keys, Page Up, Page Down,
Home and End. Only the text SHALL scroll, and never the page. A line of running text SHALL have at most 100 characters
beside the lane, and at most 140 in the whole window. A code block and a table SHALL scroll sideways in themselves, and SHALL NOT make the view wider.

#### Scenario: A strip of 720 pixels
- **WHEN** an answer of 40 kB is open in a window of 2560 × 720
- **THEN** its last line can be reached with a finger alone, and with the keys alone

#### Scenario: A line of code of 400 characters
- **WHEN** an answer has a code block with such a line
- **THEN** the block scrolls sideways, and the text around it is as wide as before

### Requirement: The text of a message is shown as text, with a small set of forms
The page SHALL show the text of a message as paragraphs with their line breaks, and SHALL give a form to headings,
lists, fenced code, quotes, tables, a line of dashes, and in a line to code, bold and italic. It SHALL make every
element itself and SHALL never give a text to the browser as markup. Whatever has none of these forms SHALL be shown
as it was written.

#### Scenario: Markup in an answer
- **WHEN** a message has the text of a script element
- **THEN** it is shown as characters, and the page has no such element

#### Scenario: A list item in two lines, with code
- **WHEN** a list item goes on in the next line and has a fenced code block below it
- **THEN** the item is one paragraph, and the code block is inside of it

#### Scenario: A text that looks like the page
- **WHEN** a message has a line that reads like a button of m-control
- **THEN** it is inside of the text of that message, with its font and its ground, and is no control

### Requirement: No text can keep the page from showing a wait
The work to give a text its form SHALL grow with its length and not faster. One message SHALL make at most 2,000
elements with a form; the rest of it SHALL be plain text with its line breaks.

#### Scenario: A text made to be slow
- **WHEN** a message has 100,000 characters without a space, a list 50 levels deep and 10,000 marks for bold that are
  never closed
- **THEN** the number of steps of the parser is at most a fixed multiple of the length

#### Scenario: Twenty thousand small code pieces
- **WHEN** a message of 512 kB is nothing but small pieces of code in a line
- **THEN** the page makes 2,000 elements for it, shows the rest as plain text, and the lane shows a wait that arrives
  meanwhile

### Requirement: A message has no link and loads no picture
A link in a message SHALL be shown as its label and its address, both as text, and SHALL NOT be a control. A picture
SHALL be shown as text, and nothing SHALL be loaded for it. No text of a message SHALL make the browser ask any host
for anything.

#### Scenario: A link
- **WHEN** a message has a link whose label is "the docs"
- **THEN** the view shows the label and the address as text, and a tap on either does nothing

#### Scenario: A picture from another host
- **WHEN** a message has a picture from another host
- **THEN** it is shown as characters, and the browser asks no other host for anything

### Requirement: The view can fill the window, and a wait is still seen
A button SHALL let the view of a session cover the lane too. Then one line at the top SHALL say how many sessions
need the user, in the colour of the lane, and name the newest wait and the oldest one, each with its project, its
status and its time. That line SHALL change in the same moment as the lane would, SHALL never be covered or scrolled
away, and a tap on a wait SHALL open that session. What marks a demo SHALL stay.

#### Scenario: A second wait arrives
- **WHEN** one session has waited for an hour, and another one begins to wait while a third fills the window
- **THEN** within two seconds the line names the new wait as well as the old one, and says that two need the user

#### Scenario: Nothing waits
- **WHEN** a view fills the window and no session waits
- **THEN** the line says so in the words of the calm lane, and is not lit

#### Scenario: A demo
- **WHEN** a view fills the window of the page of a demo hub
- **THEN** the label and the frame of the demo are there

### Requirement: The whole window is for reading
A view that fills the window SHALL have no column beside the text. Who waits, the names of the session and its controls
SHALL be in one row at the top where they have room. A screen of it SHALL have at least half as much running text again
as a screen of the view beside the lane, in a window of 2560 × 720 and in one of 1920 × 1080.

#### Scenario: A long answer on the strip
- **WHEN** an answer of long paragraphs is open beside the lane in a window of 2560 × 720, and the user lets it fill the
  window
- **THEN** a screen has at least 1.5 times as many characters of it as before, and the newest and the oldest wait are
  still named above it

### Requirement: An open session is closed with a button and with Esc
The view SHALL have a button that closes it. Esc SHALL take a view that fills the window back to the view beside the
lane, and SHALL close that one. After closing, the keyboard focus SHALL be on the tile of the session, or where the
focus of a tile that is gone would be. What is below the view SHALL be reached by no key and no pointer while it is
open.

#### Scenario: Esc twice
- **WHEN** the user presses Esc twice in a view that fills the window
- **THEN** after the first the lane is back beside the view, and after the second the board is back with the focus on
  the tile of that session

### Requirement: The view says when it cannot show a conversation
The view SHALL say in one sentence each, below the head: that it reads the conversation, until the first answer; that
m-control cannot read the conversation of this session; that it has none yet; that it could not be read and is tried
again; that the hub had a fault; and that this screen may not show conversations. It SHALL NOT show an empty
conversation as if nothing had been said.

#### Scenario: Nothing in the newest part
- **WHEN** the newest part of a conversation has no entry, and there are older ones
- **THEN** the view says that the newest part has nothing to show, has a button that asks for what is older, and does
  not say that the session has no conversation

#### Scenario: A session before its first prompt
- **WHEN** the user opens a session that has no log yet
- **THEN** the view has the head and says that the session has no conversation yet, and shows the first prompt within
  twelve seconds of its line in the log

#### Scenario: A fault of the hub
- **WHEN** the hub answers `INTERNAL`
- **THEN** the view says that the hub had a fault and that its log says where, and keeps the text that it has

### Requirement: The text goes when the session goes, and stays while the hub is away
When the hub says that a session is gone, or that this device may not see it any more, the page SHALL drop the text of
its open view at once and say that the session is gone. When a session ends, its view SHALL stay and say so. While the
hub does not answer, the view SHALL keep its text, SHALL say since when, and SHALL NOT show the status as current. When
the hub answers again, the view SHALL go on from where it was.

#### Scenario: Five minutes after the end
- **WHEN** the hub takes an ended session off the board while its view is open
- **THEN** the view has no text of the conversation any more, and says that the session is gone

#### Scenario: The hub stops
- **WHEN** the hub stops while a view is open
- **THEN** within two seconds the view says that the hub does not answer, and the answer that was read is still there

### Requirement: The view shows where to answer, and the files of the turn
The view SHALL say where the session runs and that m-control only watches it, in the words of the design. It SHALL list
the names of the files that the agent has edited in the turn that is shown, each once, without counts of lines, and
"and n more" after the first six. It SHALL show no button for something that the page cannot do. Without the right
column, what waits SHALL say where to answer, and the files SHALL end the steps.

#### Scenario: A session in a terminal
- **WHEN** a session of a terminal that needs an answer is open
- **THEN** the view says to answer in the terminal, and has no button that would show the terminal

### Requirement: The made-up place shows the view of a session
The made-up place SHALL show the list of the waits, with more waits than fit, and the view of a session in every state
that it has: each kind of step, a question, each row of what waits, each sentence for a conversation that cannot be
shown, a session that is gone, the hub that does not answer, and the line at the top of a view that fills the window;
and a message with every form of text next to the longest of each. Nothing of them SHALL be cut in any font.

#### Scenario: Every font
- **WHEN** the made-up place is checked in every font
- **THEN** no text that m-control says in the view of a session or in the list of the waits is cut or covered
