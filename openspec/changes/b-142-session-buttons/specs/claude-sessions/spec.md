# Spec Delta

## ADDED Requirements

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
