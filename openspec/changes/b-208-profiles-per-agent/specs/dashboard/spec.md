# Spec Delta

## ADDED Requirements

### Requirement: A large tile says the profile of its session
A large tile SHALL show the label of the profile of its session in its first line, after the agent and before the
place where the session runs. A session without a label SHALL have that line as before. A compact tile SHALL NOT
show the label. What a screen reader is told of a tile, large or compact, SHALL have the label.

#### Scenario: Two profiles
- **WHEN** the board has a session of the profile `work` and one of a profile without a label, both of Claude Code in
  a terminal
- **THEN** the first line of one tile says Claude, `work` and Terminal, and that of the other Claude and Terminal

#### Scenario: Nine sessions
- **WHEN** the board shows compact tiles
- **THEN** no tile shows a label

#### Scenario: A device that may not see content
- **WHEN** the hub gives a session without its label
- **THEN** the tile is as the one of a session without a label

### Requirement: A label that has no room is cut as a name
When the first line of a large tile has no room for all of it, the place SHALL go first, and then the label SHALL lose
its middle, as every name of the user that is cut, and SHALL be readable in full as those are. The age of the reading
SHALL stay whole.

#### Scenario: A narrow tile
- **WHEN** a large tile has no room for the agent, a label of 24 characters, the place and the age of the reading
- **THEN** the age of the reading is whole, nothing is covered, and the mouse over the tile shows the whole label

### Requirement: The page says that the config was not used
For the notice that the hub could not use its config, the page SHALL say that only the usual folder of each agent is
read, and which command says what is wrong. It SHALL show that notice as every other one.

#### Scenario: A broken config
- **WHEN** the hub was started with a config that it could not use, and a signed-in page is open
- **THEN** the page says so without being asked, and names `mctl doctor`
