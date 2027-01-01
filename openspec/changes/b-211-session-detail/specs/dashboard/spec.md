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

#### Scenario: A name in the lane
- **WHEN** the user taps the name of a session that waits, in the lane
- **THEN** that session is open

## ADDED Requirements

### Requirement: An open session shows what it is doing
The view of an open session SHALL show, without another tap, the steps of the last turn from the last prompt of the
user, each as one short sentence, and after them the last thing that the agent said, in full, or its last question with
every choice. While the session waits, the last question or the call that waits SHALL have the colour of "needs you",
and nothing else in the view SHALL.

#### Scenario: One tap
- **WHEN** the user taps the tile of a session that has asked a question
- **THEN** the view shows the prompt, the steps, and the question with its choices, and the question is lit

#### Scenario: A permission in a terminal
- **WHEN** a session in a terminal waits for a permission, and its conversation has no call that waits
- **THEN** the view says that it needs permission and that the terminal shows for what, and names no call

#### Scenario: A permission whose call is there
- **WHEN** a session waits for a permission, and the last entry is a call without a result
- **THEN** the last step says what the agent wants to do, and is lit

#### Scenario: A long turn
- **WHEN** the last prompt is not in the first four answers of the hub
- **THEN** the steps begin with a line that earlier steps are not shown, and a button that asks for them

### Requirement: Calls become short steps
Calls of one kind that follow each other SHALL be one step that names the first and counts the rest. A command SHALL be
a step of its own that says whether it passed, failed, was not allowed or still runs, and how long it took when both
times are known. A call that m-control has no word for SHALL be a step with the name of its tool. What the agent said
between two calls SHALL be no step.

#### Scenario: Twelve files
- **WHEN** the agent read twelve files in a row
- **THEN** one step names the first file and says "and 11 more files"

#### Scenario: A tool without a word
- **WHEN** the agent called a tool of a server that the user added, four times in a row
- **THEN** one step says that it used that tool 4 times

#### Scenario: A command that failed
- **WHEN** a command has a result that says it failed, three seconds after its call
- **THEN** its step names the command and says that it failed after 3 s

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
- **WHEN** the agent of an open session calls a tool
- **THEN** the step is in the view within three seconds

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
scrolled away from the end, nothing SHALL move, and a line SHALL say that there is something new below.

#### Scenario: Reading while the agent works
- **WHEN** the user reads the middle of a long answer and the agent says something new
- **THEN** the text does not move, and a line says that there is more below

### Requirement: A long text can be read by touch, by mouse and with the keys
The text of an open session SHALL scroll with a finger, with the wheel and with the arrow keys, Page Up, Page Down,
Home and End, and with two buttons that move it by most of what is seen. Only the text SHALL scroll, and never the page.
A line of text SHALL have at most 100 characters. A code block and a table SHALL scroll sideways in themselves, and
SHALL NOT make the view wider.

#### Scenario: A strip of 720 pixels
- **WHEN** an answer of 40 kB is open in a window of 2560 × 720
- **THEN** its last line can be reached with the button alone, and with the keys alone

#### Scenario: A line of code of 400 characters
- **WHEN** an answer has a code block with such a line
- **THEN** the block scrolls sideways, and the text around it is as wide as before

### Requirement: The text of a message is shown as text, with a small set of forms
The page SHALL show the text of a message as paragraphs with their line breaks, and SHALL give a form to headings,
lists, fenced code, quotes, tables, and in a line to code, bold and italic. It SHALL make every element itself and
SHALL never give a text to the browser as markup. Whatever has none of these forms SHALL be shown as it was written.
The work to give a text its form SHALL grow with its length and not faster.

#### Scenario: Markup in an answer
- **WHEN** a message has the text of a script element and of a picture from another host
- **THEN** both are shown as characters, the page has no such element, and the browser asks no other host for anything

#### Scenario: A text made to be slow
- **WHEN** a message has 100,000 characters without a space, a list 50 levels deep and 10,000 marks for bold that are
  never closed
- **THEN** the number of steps of the parser is at most a fixed multiple of the length, and the lane still shows a wait
  that arrives meanwhile

#### Scenario: A text that looks like the page
- **WHEN** a message has a line that reads like a button of m-control
- **THEN** it is inside of the text of that message, with its font and its ground, and is no control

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
A button SHALL let the view of a session cover the lane too. Then one line at the top SHALL show what the lane shows
first: how many sessions need the user, in the same colour, and the one that has waited longest, with its project, its
status and its time. That line SHALL change in the same moment as the lane would, SHALL never be covered or scrolled
away, and a tap on its wait SHALL open that session. What marks a demo SHALL stay.

#### Scenario: A wait arrives
- **WHEN** a session begins to wait for a permission while another one fills the window
- **THEN** within two seconds the line at the top says that one session needs the user, names it, and is lit

#### Scenario: Nothing waits
- **WHEN** a view fills the window and no session waits
- **THEN** the line says so in the words of the calm lane, and is not lit

#### Scenario: A demo
- **WHEN** a view fills the window of the page of a demo hub
- **THEN** the label and the frame of the demo are there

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
For a session whose conversation m-control cannot read, for one that has none yet, and for one that could not be read
this time, the view SHALL say so in one sentence each, below the head, and SHALL go on asking only in the last two
cases. For a device that may not get conversations it SHALL say that this screen may not show them. It SHALL NOT show an
empty conversation as if nothing had been said.

#### Scenario: A session before its first prompt
- **WHEN** the user opens a session that has no log yet
- **THEN** the view has the head and says that the session has no conversation yet, and shows the first prompt within
  three seconds of it

### Requirement: The text goes when the session goes, and stays while the hub is away
When the hub says that a session is gone, or that this device may not see it any more, the page SHALL drop the text of
its open view at once and say that the session is gone. When a session ends, its view SHALL stay and say so. While the
hub does not answer, the view SHALL keep its text, SHALL say since when, and SHALL NOT show the status as current. After
a start of the hub it SHALL begin the conversation anew.

#### Scenario: Five minutes after the end
- **WHEN** the hub takes an ended session off the board while its view is open
- **THEN** the view has no text of the conversation any more, and says that the session is gone

#### Scenario: The hub stops
- **WHEN** the hub stops while a view is open
- **THEN** within two seconds the view says that the hub does not answer, and the answer that was read is still there

### Requirement: The view shows where to answer, and the files of the turn
The view SHALL say where the session runs and that m-control only watches it, in the words of the design. It SHALL list
the names of the files that the agent has edited in the turn that is shown, each once, without counts of lines, and
"and n more" after the first six. It SHALL show no button for something that the page cannot do.

#### Scenario: A session in a terminal
- **WHEN** a session of a terminal that needs an answer is open
- **THEN** the view says to answer in the terminal, and has no button that would show the terminal

### Requirement: The made-up place shows the view of a session
The made-up place SHALL show the view of a session in every state that it has: each kind of step, a question, both
kinds of a permission, each sentence for a conversation that cannot be shown, a session that is gone, the hub that does
not answer, and the line at the top of a view that fills the window; and a message with every form of text next to the
longest of each. Nothing of them SHALL be cut in any font.

#### Scenario: Every font
- **WHEN** the made-up place is checked in every font
- **THEN** no text that m-control says in the view of a session is cut or covered
