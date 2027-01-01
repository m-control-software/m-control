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

### Requirement: A spot without a session is there
A board SHALL have a spot for 8 sessions, or for 20 when it has more than 8, as far as there is room. A spot without a
session SHALL be shown as an empty one, so that no tile changes its size when another session comes or goes.

#### Scenario: One session
- **WHEN** the hub has one session and the page is shown in a window of 2560 × 720
- **THEN** its tile has the size that it has among eight, and seven empty spots are beside it

### Requirement: A tile is large or compact by its room
The board SHALL show large tiles for up to 8 sessions and compact ones for 9 to 20. With up to 8 sessions in a window
where its columns are too narrow for a large tile, it SHALL first have fewer columns, and SHALL show compact tiles only
when large ones would not fit its height.

#### Scenario: Twenty sessions
- **WHEN** the hub has twenty sessions and the page is shown in a window of 2560 × 720
- **THEN** all twenty tiles are compact and on the screen, in five columns

#### Scenario: Eight sessions on the Xeneon
- **WHEN** the hub has eight sessions and the page is shown in a window of 2560 × 720, in any font
- **THEN** all eight tiles are large, in four columns

#### Scenario: Eight sessions in a narrower window
- **WHEN** the hub has eight sessions and the page is shown in a window of 1100 × 800
- **THEN** the tiles are large, in three columns

#### Scenario: Eight sessions in a low window
- **WHEN** the hub has eight sessions and the page is shown in a window of 844 × 300
- **THEN** the tiles are compact

### Requirement: The kind of tile does not change under a finger
When the number of sessions passes 8, the board SHALL keep its kind of tile until nobody has touched it for 10 seconds.
On a board that nobody has touched for so long it SHALL change at once.

#### Scenario: A ninth session
- **WHEN** a ninth session arrives while the user moves a finger over the board
- **THEN** the tiles stay large and the board scrolls, until ten seconds have passed without a touch

#### Scenario: Nobody is there
- **WHEN** a ninth session arrives on a board that nobody touches
- **THEN** the tiles are compact at once

### Requirement: A compact tile says less
A compact tile SHALL show the project, the title, the status and its time.

#### Scenario: The branch
- **WHEN** the board has nine sessions
- **THEN** no tile shows its branch, its agent or the age of its reading

### Requirement: A status and a time on a tile are never cut or covered
In every window of at least 640 × 240 pixels, the words of a status and every time on a tile SHALL be shown in full and
SHALL NOT be covered, wherever the board is scrolled to. A text of the page itself that has no room on a tile SHALL
take a shorter form, and a tile SHALL NOT get narrower for it. Where the tiles have no room, the board SHALL have fewer
columns and SHALL scroll, and the page as a whole SHALL NOT.

#### Scenario: Twenty sessions in a low window
- **WHEN** the hub has twenty sessions and the page is shown in a window of 844 × 300
- **THEN** no status and no time is cut or covered, and the board scrolls

#### Scenario: The first moment after a resize
- **WHEN** a window with twenty sessions gets smaller, from 1920 × 1080 to 640 × 480
- **THEN** the board is that of the new window as soon as the browser tells the page its size, and the page does not scroll
  in any moment, also not before that

#### Scenario: The smallest window
- **WHEN** the same page is shown in a window of 640 × 240
- **THEN** no status and no time is cut or covered

### Requirement: The times on a tile follow the clock
The time of a status and the age of a reading SHALL be the clock of the browser minus the time that the hub gave, and
SHALL go on without a message of the hub.

Every time on the page SHALL come from one clock: while the hub does not answer, the lane and the tiles SHALL say the
same time since it was heard, at every moment.

#### Scenario: The hub has not answered for a while
- **WHEN** the hub has stopped, and the page is looked at in any moment after that
- **THEN** the lane and every tile that was read before have the same number

#### Scenario: A message between two ticks of the clock
- **WHEN** the hub sends a session that has had its status for 2 minutes
- **THEN** its tile says "2 min", and in no moment "1 min"

#### Scenario: A minute without a message
- **WHEN** a tile says "8 min" and the hub sends nothing about that session for a minute
- **THEN** the tile says "9 min"

### Requirement: A name that is cut can be read in full
A project and a branch that do not fit SHALL lose their middle. With a mouse over a tile, and with the keyboard focus on
it, the page SHALL show in full every name of that tile that is cut, measured at that moment. It SHALL show nothing for a
tile on which no name is cut, and nothing after a touch. A name SHALL be cut between two letters, and SHALL be
shortened again when its room changes.

#### Scenario: A long project
- **WHEN** the mouse is over a tile whose project is cut
- **THEN** the whole name of the project is shown

#### Scenario: The keyboard
- **WHEN** a tile with a cut branch gets the keyboard focus
- **THEN** the whole branch is shown

#### Scenario: Nothing is cut
- **WHEN** the mouse is over a tile whose names all fit
- **THEN** nothing is shown

#### Scenario: A tap
- **WHEN** the user taps a tile whose project is cut, on a touch screen
- **THEN** nothing is shown

#### Scenario: An arrow key to a tile that is scrolled away
- **WHEN** an arrow key moves the focus to a tile with a cut name that the board has to scroll to
- **THEN** the whole name is shown next to that tile

### Requirement: The names in full stay in the window
The names that are shown in full SHALL be inside of the place of the board, in every window of at least 640 × 240 pixels,
and the page as a whole SHALL NOT scroll for them. When they are higher than that place they SHALL scroll in it.

#### Scenario: Two long names in the smallest window
- **WHEN** a tile with a long project and a long title gets the keyboard focus in a window of 640 × 240
- **THEN** both names are shown whole and inside of the window, for every tile of the board

### Requirement: The focus stays on the board when its tile goes
When the session of the tile that has the focus goes, the focus SHALL go to the tile that is on its spot then, or to the
last one, and to the board when there is no tile left.

#### Scenario: One of four goes
- **WHEN** the second of four tiles has the focus and its session goes
- **THEN** the tile that is the second one now has the focus

#### Scenario: The last one goes
- **WHEN** the only tile has the focus and its session goes
- **THEN** the board has the focus

### Requirement: No tile is lit while the hub does not answer
While the hub does not answer, every tile whose status is known SHALL say "No reading", SHALL look as a session that
cannot be read, SHALL keep its spot, and SHALL say which status it had last, and that it was inferred if it was. No tile
SHALL have the colour for "needs you" or for "failed". A tile whose status was unknown SHALL stay as it is. The tiles
SHALL be as before as soon as the hub answers.

#### Scenario: The hub is stopped
- **WHEN** the hub stops while a signed-in page shows a session that waits for permission
- **THEN** within two seconds its tile says "No reading" and "Last seen: needs permission", and is not lit

#### Scenario: The hub is back
- **WHEN** the hub answers again
- **THEN** the tile is lit again and says "Needs permission"

### Requirement: No time on a tile is fresher than what it is about
While the hub does not answer, the time of a tile that was read before SHALL be how long ago the hub was heard, and a
tile that was not read before SHALL keep its own, older time. The age of a reading SHALL be the one of the reading, also
when the hub was heard after it.

#### Scenario: A session that was not read before
- **WHEN** the hub stops, and one session had not been read for nine minutes
- **THEN** three minutes later its tile says "12 min", and that it was read 12 minutes ago

### Requirement: A tile promises nothing that it cannot do
A tile SHALL NOT look or act as a control while a tap on it opens nothing: it SHALL NOT change under the mouse or the
finger, and a tap, a click and Enter SHALL do nothing.

#### Scenario: A tap
- **WHEN** the user taps a tile
- **THEN** nothing on the page changes

### Requirement: The board says how many sessions it does not show
With more than 20 sessions the board SHALL show 19 tiles, and in the last spot how many sessions are not shown and
how many of those wait for the user.

#### Scenario: Twenty-three sessions
- **WHEN** the hub has 23 sessions
- **THEN** the board has 19 tiles and says that 4 are not shown

#### Scenario: One of the hidden ones waits
- **WHEN** the hub has 23 sessions and the last one waits for permission
- **THEN** the last spot says that one of the 4 needs the user

### Requirement: The lane says who needs the user
To a signed-in page whose hub answers and has a session, the top of the lane SHALL say as a heading how many sessions
wait for the user, with how many of all sessions are read clearly. A notice of the hub SHALL NOT move it. It SHALL say
none of this while the hub does not answer.

#### Scenario: Two wait
- **WHEN** two of eight sessions wait, and two others cannot be read or cannot say their status
- **THEN** the lane says "2 need you" and "6 of 8 read clearly"

#### Scenario: The hub does not answer
- **WHEN** the hub stops
- **THEN** the lane has no count

### Requirement: A calm lane names who cannot say if it waits
When no session waits, the lane SHALL say "Nothing needs you" and how many sessions do what, and SHALL name every session that cannot be read or cannot
say its status: by its project, with its title when the project has several sessions, and with a count for each
project when there are more than three. When no session can be read it SHALL say "Can't tell", and SHALL NOT say that
nothing needs the user.

#### Scenario: Nothing waits, and one cannot say
- **WHEN** no session waits and the session of the project moss has an unknown status
- **THEN** the lane says "Nothing needs you" and that moss cannot say if it waits

#### Scenario: Nobody can be read
- **WHEN** every session is unread or unknown
- **THEN** the lane says "Can't tell"

### Requirement: A place shows the tiles and the lane in every state
The page SHALL have a place at `#/kitchen-sink` that shows a tile in every status, large and compact, inferred, with
nothing known, with long names, at the smallest size of each kind, and all of these as while the hub does not answer;
and the top of the lane in each of its cases. It SHALL show them in each layout at once, with a time that stands still,
and SHALL say on top that everything on it is made up. It SHALL need no hub and no sign-in, and no other place
SHALL link to it.

#### Scenario: Without a hub
- **WHEN** a browser opens `#/kitchen-sink` of a page whose hub does not answer
- **THEN** every status is shown as a large and as a compact tile, below a sentence that says that they are made up

### Requirement: Nobody takes a made-up tile for a real session
The sentence that everything at `#/kitchen-sink` is made up SHALL stay in view wherever that place is scrolled to.

#### Scenario: At the end of the place
- **WHEN** `#/kitchen-sink` is scrolled to its end in a window of 640 × 240
- **THEN** the sentence is still shown

### Requirement: The page says that the board is old while the hub does not answer
While the hub does not answer and the board still shows sessions, the lane SHALL say, next to since when, that the
board shows what the hub said last.

#### Scenario: With sessions on the board
- **WHEN** the hub stops while the board shows eight sessions
- **THEN** the lane says "The board shows what it said last."

#### Scenario: Without a session
- **WHEN** the hub stops while it had no session
- **THEN** the lane does not say it

### Requirement: The page changes with the hub
A page that is signed in SHALL show what the hub knows as the hub changes it, without being loaded again. While the hub
has no session, it SHALL say how many devices the hub knows. It SHALL NOT say that there are no agents while the hub
has a session.

#### Scenario: Another browser signs in
- **WHEN** a page is signed in at a hub without a session, and a second browser signs in at the same hub
- **THEN** the first page counts one device more within two seconds

#### Scenario: A session comes
- **WHEN** a signed-in page is open at a hub, and the hub gets its first session
- **THEN** the page has a tile for it, and says no more that there are no agents

### Requirement: The lane of a demo says that its sessions are made up
While the page of a demo hub that answers has sessions, the lane SHALL say that they are made up. The page of another
hub SHALL NOT.

#### Scenario: The lane of a demo
- **WHEN** a signed-in page of a demo hub has eight sessions
- **THEN** the lane says "These sessions are made up."

## MODIFIED Requirements

### Requirement: The page claims nothing about agents that it cannot read
To a browser that is signed in, while the hub has no session, the lane and the place of the board SHALL say that no agent
can be read yet. They SHALL NOT say so about a hub that has a session, and SHALL NOT say anything about agents to a
browser that is not signed in. Without a session the page SHALL NOT say that nothing needs the user, and it SHALL NOT
offer a setting that does not exist.

#### Scenario: The first day
- **WHEN** a browser that is signed in opens the page
- **THEN** the board says that no agent can be read yet, and that this browser is signed in

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in opens the page
- **THEN** neither the lane nor the board says anything about agents

### Requirement: The page says which device it is
A page that is signed in SHALL show the first eight characters of the id of its device, as `mctl hub devices` lists
it, where it says since when it is signed in. It SHALL do so while the hub has no session: tiles take that place.

#### Scenario: Finding the line
- **WHEN** two browsers are signed in at a hub without a session, and the user looks at the page of one
- **THEN** the id on the page is the beginning of exactly one line of `mctl hub devices`

## REMOVED Requirements

### Requirement: The page follows the hub without a reload
**Reason**: The page has tiles now, and counts no sessions that it cannot show.
**Migration**: "The page changes with the hub" says the same with tiles.

### Requirement: The page of a demo calls its sessions made up
**Reason**: Tiles take the place of "8 made-up sessions".
**Migration**: "The lane of a demo says that its sessions are made up".
