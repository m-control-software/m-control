## ADDED Requirements

### Requirement: hub open opens the dashboard in the default browser
`mctl hub open` SHALL ask the hub of this copy for a one-time code, write a file into the state folder that leads a
browser to the page of that hub with the code after `#`, and hand that file to the program with which the system opens
such a file. It SHALL say that the dashboard opens and name the file, SHALL NOT wait for the browser, and SHALL exit
with 0 when the file was handed over.

#### Scenario: A hub runs
- **WHEN** a hub runs and the user runs `mctl hub open`
- **THEN** the default browser shows the dashboard, that browser is signed in, and the exit code is 0

#### Scenario: A folder with any name
- **WHEN** the path of the state folder has spaces, or letters that the code page of Windows does not have, and the user
  runs `mctl hub open`
- **THEN** the default browser shows the dashboard all the same

#### Scenario: The system has nothing to open it with
- **WHEN** the system has no program that opens such a file, and the user runs `mctl hub open`
- **THEN** the message names the file and says to open it in a browser within a minute, and the exit code is 1

### Requirement: hub open takes the port from the hub that gave the code
The address in the file SHALL have the port that the hub named in the same answer as the code, and never a port from a
setting or from an earlier answer.

#### Scenario: A hub on another port
- **WHEN** the hub listens on a port that the system chose, and the user runs `mctl hub open`
- **THEN** the browser is led to that port

### Requirement: The code of hub open is on no command line and in no output
`mctl hub open` SHALL NOT print the code, and SHALL NOT pass it or an address with it as an argument to any program.
The file SHALL be readable by the user alone, where the system has such rights for a single file. There SHALL be at
most one such file in a state folder: the command writes over the one before, and `mctl hub start` and
`mctl hub stop` remove one that is left.

#### Scenario: What other users can see
- **WHEN** the user runs `mctl hub open` on Linux
- **THEN** the arguments of every program that it starts name the file and not the code, and the file has mode 600

#### Scenario: Twice
- **WHEN** the user runs `mctl hub open` twice
- **THEN** the state folder has one such file, with the second code

### Requirement: hub open opens nothing for a hub that it does not believe
`mctl hub open` SHALL write no file and start no program when no hub runs, when the hub starts or stops at that
moment and does not answer within the limit, when another program has the place of the hub, and when the hub is too old
to hand out a code or to have a page. It SHALL say which of these it is and what to do, and exit with 1.

#### Scenario: No hub runs
- **WHEN** no hub runs and the user runs `mctl hub open`
- **THEN** the message says that none runs and how to start one, no browser opens, and the exit code is 1

#### Scenario: Another program has the names
- **WHEN** another program has the place of the hub and answers as a hub would
- **THEN** `mctl hub open` says what `mctl hub status` says of it, opens nothing, and exits with 1

### Requirement: hub open can lead to a page of a dev server
`mctl hub open --at=<address>` SHALL lead the browser to that address in place of the address of the hub, with a code
of the hub. It SHALL take only an address of this machine, `http://127.0.0.1:<port>` or `http://localhost:<port>`, and
SHALL refuse any other with a message and exit code 1, without asking the hub.

#### Scenario: A dev server
- **WHEN** a dev server serves the page on another port and passes `/api` on to the hub, and the user runs
  `mctl hub open --at=http://127.0.0.1:<that port>`
- **THEN** the page of the dev server is signed in

#### Scenario: An address elsewhere
- **WHEN** the user runs `mctl hub open --at=https://example.org`
- **THEN** a message says which addresses are taken, no code is asked for, and the exit code is 1

### Requirement: hub open can leave the browser to somebody else
`mctl hub open --no-browser` SHALL write the file, print its path on standard output and nothing else there, start no
program, and exit with 0.

#### Scenario: A window of its own
- **WHEN** a program runs `mctl hub open --no-browser` and opens the printed file in a browser of its choice within a
  minute
- **THEN** that browser shows the dashboard and is signed in

## MODIFIED Requirements

### Requirement: hub refuses what it does not know
`mctl hub` without one of its four commands, `start`, `stop`, `status` and `open`, with another word, with a further
argument or with an option that the command does not have SHALL change nothing, print how to use it on standard error
and exit with 1. `open` has the options `--at=<address>` and `--no-browser`. The one exception is an option of `start`
and `stop` that an install and a rollback use. It is not in the help, and people and scripts SHALL NOT rely on it.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the four commands are named, and the exit code is 1

#### Scenario: An option that open does not have
- **WHEN** the user runs `mctl hub open --print`
- **THEN** the usage is printed, no code is asked for, and the exit code is 1
