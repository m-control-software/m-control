# Spec Delta

## ADDED Requirements

### Requirement: The board shows every session as a tile
A signed-in page SHALL show one tile for each session that the hub has, in the order of the hub, with the project, the
title, the words and the icon of its status, and for how long it has that status. A tile SHALL keep its spot when its
status changes. Only a session that waits for the user SHALL have the colour for "needs you", and it SHALL have a wait
bar. A status that was inferred SHALL say so.

#### Scenario: The day of the demo
- **WHEN** a signed-in page of `mctl hub start --demo` is shown
- **THEN** it has eight tiles, and the two that wait are lit and have a wait bar

#### Scenario: A status changes
- **WHEN** a session goes from working to waiting for permission
- **THEN** its tile is lit on the same spot, and no other tile has moved

#### Scenario: An inferred status
- **WHEN** the hub says that the status of a working session is not verified
- **THEN** its tile says "Probably working"

### Requirement: A tile is large or compact by its room
The board SHALL show large tiles for up to 8 sessions and compact ones for 9 to 20. It SHALL show compact tiles for any
number when a large tile would not have the room for all its lines. A compact tile SHALL show the project, the title, the
status and its time.

#### Scenario: Twenty sessions
- **WHEN** the hub has twenty sessions and the page is shown in a window of 2560 × 720
- **THEN** all twenty tiles are compact and on the screen, in five columns

#### Scenario: Eight sessions in a low window
- **WHEN** the hub has eight sessions and the page is shown in a window of 844 × 300
- **THEN** the tiles are compact

### Requirement: A status and a time on a tile are never cut or covered
In every window of at least 640 × 240 pixels, the words of a status and every time on a tile SHALL be shown in full and
SHALL NOT be covered. Where the words of a status have no room, the tile SHALL show its short word. Where the tiles have
no room, the board SHALL have fewer columns and SHALL scroll, and the page as a whole SHALL NOT.

#### Scenario: Twenty sessions in a low window
- **WHEN** the hub has twenty sessions and the page is shown in a window of 844 × 300
- **THEN** no status and no time is cut or covered, and the board scrolls

#### Scenario: The smallest window
- **WHEN** the same page is shown in a window of 640 × 240
- **THEN** no status and no time is cut or covered

### Requirement: The times on a tile follow the clock
The time of a status and the age of a reading SHALL be the clock of the browser minus the time that the hub gave, and
SHALL go on without a message of the hub.

#### Scenario: A minute without a message
- **WHEN** a tile says "8 min" and the hub sends nothing about that session for a minute
- **THEN** the tile says "9 min"

### Requirement: A name that is cut can be read in full
A project and a branch that do not fit SHALL lose their middle. With a mouse over a tile, and with the keyboard focus on
it, the page SHALL show in full every name of that tile that is cut, measured at that moment. It SHALL show nothing for a
tile on which no name is cut, and nothing after a touch.

#### Scenario: A long project
- **WHEN** the mouse is over a tile whose project is cut
- **THEN** the whole name of the project is shown

#### Scenario: The keyboard
- **WHEN** a tile with a cut branch gets the keyboard focus
- **THEN** the whole branch is shown

#### Scenario: Nothing is cut
- **WHEN** the mouse is over a tile whose names all fit
- **THEN** nothing is shown

### Requirement: No tile is lit while the hub does not answer
While the hub does not answer, every tile whose status is known SHALL say "No reading", SHALL look as a session that
cannot be read, SHALL keep its spot, and SHALL say which status it had last. Its time SHALL be how long ago the hub was
heard, and never shorter than the age of its own reading. No tile SHALL have the colour for "needs you" or for "failed".
A tile whose status was unknown SHALL stay as it is. The tiles SHALL be as before as soon as the hub answers.

#### Scenario: The hub is stopped
- **WHEN** the hub stops while a signed-in page shows a session that waits for permission
- **THEN** within two seconds its tile says "No reading" and "Last seen: needs permission", and is not lit

#### Scenario: The hub is back
- **WHEN** the hub answers again
- **THEN** the tile is lit again and says "Needs permission"

### Requirement: A tile promises nothing that it cannot do
A tile SHALL NOT look or act as a control while a tap on it opens nothing: it SHALL NOT change under the mouse or the
finger, and a tap, a click and Enter SHALL do nothing.

#### Scenario: A tap
- **WHEN** the user taps a tile
- **THEN** nothing on the page changes

### Requirement: The board says how many sessions it does not show
With more than 20 sessions the board SHALL show 19 tiles, and in the last spot how many sessions are not shown.

#### Scenario: Twenty-three sessions
- **WHEN** the hub has 23 sessions
- **THEN** the board has 19 tiles and says that 4 are not shown

### Requirement: The lane counts who needs the user
To a signed-in page whose hub answers and has a session, the lane SHALL say how many sessions wait for the user, or
"Nothing needs you" for none, and how many of all sessions are read clearly. It SHALL say neither while the hub does
not answer.

#### Scenario: Two wait
- **WHEN** two of eight sessions wait, and two others cannot be read or cannot say their status
- **THEN** the lane says "2 need you" and "6 of 8 read clearly"

#### Scenario: The hub does not answer
- **WHEN** the hub stops
- **THEN** the lane has no count

### Requirement: A place shows every tile in every state
The page SHALL have a place at `#/kitchen-sink` that shows a tile in every status, large and compact, inferred, with
nothing known, with long names, at the smallest size of each kind, and all of these as while the hub does not answer,
in each layout at once and with a time that stands still. It SHALL need no hub and no sign-in, and no other place SHALL
link to it.

#### Scenario: Without a hub
- **WHEN** a browser opens `#/kitchen-sink` of a page whose hub does not answer
- **THEN** every status is shown as a large and as a compact tile

### Requirement: The page says that the board is old while the hub does not answer
While the hub does not answer and the board still shows sessions, the lane SHALL say, next to since when, that the
board shows what the hub said last.

#### Scenario: With sessions on the board
- **WHEN** the hub stops while the board shows eight sessions
- **THEN** the lane says "The board shows what it said last."

#### Scenario: Without a session
- **WHEN** the hub stops while it had no session
- **THEN** the lane does not say it
