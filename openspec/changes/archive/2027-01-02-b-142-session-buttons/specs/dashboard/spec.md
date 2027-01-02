# Spec Delta

## MODIFIED Requirements

### Requirement: The view shows where to answer, and the files of the turn
The view SHALL say where the session runs and that m-control only watches it, in the words of the design. It SHALL list
the names of the files that the agent has edited in the turn that is shown, each once, without counts of lines, and
"and n more" after the first six. It SHALL show no button for something that the page cannot do. Without the right
column, what waits SHALL say where to answer, and the files SHALL end the steps.

#### Scenario: A session in a terminal
- **WHEN** a session of a terminal that needs an answer is open
- **THEN** the view says to answer in the terminal, and has a button that shows the terminal below it

## ADDED Requirements

### Requirement: An open session has a button for its window and one for its folder
The view of a session SHALL have two buttons: one that asks the hub to bring the program of the session to the front,
named after where the session runs, and one that asks it to open the folder of the session. They SHALL be in the right
column, and in the head of a view that fills the window. Each SHALL work with a tap, a click and the keyboard. The
page SHALL send the id of the session and a new key for each tap, and nothing else.

#### Scenario: A session in VS Code
- **WHEN** a session that runs in VS Code is open
- **THEN** the first button names VS Code

#### Scenario: The whole window
- **WHEN** the view fills the window
- **THEN** both buttons are in its head, and nothing of the head is cut in a window of 2560 × 720

### Requirement: The page says what came of a tap
After each tap the view SHALL say in one sentence what the hub answered, in the words of the design, and SHALL tell a
screen reader. It SHALL say that the program is in front only for the outcome `shown`. For `behind` it SHALL say that
the system kept the window behind, and where to look. When no window was found, it SHALL say what the user can do so
that one is found.

#### Scenario: The system kept the window behind
- **WHEN** the hub answers `behind`
- **THEN** the view says so, names the program, and does not say that it is in front

#### Scenario: No window was found
- **WHEN** the hub answers `not-found`
- **THEN** the view says so, and how to start a session so that its window is found

#### Scenario: No answer in time
- **WHEN** the hub answers `late`
- **THEN** the view says that no answer came in time and that the window may have come all the same, and does not say
  that it did not work

#### Scenario: Nobody knows
- **WHEN** the hub answers that the outcome is unknown, because it stopped in the middle
- **THEN** the view says that nobody knows whether it was done, and the next tap is a new request

### Requirement: The page says what it could not choose
For a program with tabs or several windows, the view SHALL say which window came and that m-control cannot choose the
tab, and SHALL name the project to look for.

#### Scenario: Windows Terminal comes
- **WHEN** the hub answers `shown` for Windows Terminal
- **THEN** the view says that the window that was used last is in front, and that m-control cannot choose the tab

### Requirement: A button cannot be tapped twice for one answer
While a request of one of the two buttons has no answer, both SHALL be disabled, and the view SHALL say what it waits
for. They SHALL be disabled too for a session that has ended and while the hub does not answer.

#### Scenario: Two taps
- **WHEN** the user taps a button twice within a moment
- **THEN** one request is sent

### Requirement: The made-up place shows the buttons in every state
The made-up place of the page SHALL show the buttons with each sentence that a tap can end in, and while one waits.

#### Scenario: Every sentence
- **WHEN** the made-up place is open
- **THEN** each outcome of the contract has its sentence there
