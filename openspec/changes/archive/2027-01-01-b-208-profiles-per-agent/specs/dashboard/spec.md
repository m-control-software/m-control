# Spec Delta

## MODIFIED Requirements

### Requirement: A compact tile says less
A compact tile SHALL show the project, the label of the profile, the title, the status and its time.

#### Scenario: The branch
- **WHEN** the board has nine sessions
- **THEN** no tile shows its branch, its agent or the age of its reading

## ADDED Requirements

### Requirement: A tile says the profile of its session
A tile, large or compact, SHALL show the label of the profile of its session at the start of the line of the title. A
session without a label SHALL have that line as before. Where the line has no room for all of it, the title SHALL lose
its end first, and the line SHALL be readable in full as every name that is cut. While the hub does not answer, a
compact tile SHALL say in that line what the session was, as before. What a screen reader is told of a tile SHALL have
the label.

#### Scenario: Two profiles
- **WHEN** the board has a session of the profile `work` and one of a profile without a label, and neither has a title
- **THEN** the line of the title says `work` on the one tile, and is empty on the other

#### Scenario: A session with a title
- **WHEN** a session of the profile `work` has the title `Fix the sync`
- **THEN** its tile says `work · Fix the sync`

#### Scenario: Nine sessions
- **WHEN** the board shows compact tiles
- **THEN** each tile of a profile with a label shows it

#### Scenario: A device that may not see content
- **WHEN** the hub gives a session without its label
- **THEN** the tile is as the one of a session without a label

### Requirement: The page says that the config was not used
For the notice that the hub could not use its config, the page SHALL say that only one folder of each agent is read,
and which command says what is wrong. It SHALL show that notice as every other one.

#### Scenario: A broken config
- **WHEN** the hub was started with a config that it could not use, and a signed-in page is open
- **THEN** the page says so without being asked, and names `mctl doctor`
