# hub Specification

## Purpose

The life of the hub, the process of m-control that runs all day: how many run, where it keeps its files, how it ends,
and what it leaves behind. The commands are in `cli`, and what it answers to its clients in `hub-api`. What
happens to it when the version changes is in `installation`.

## Requirements

### Requirement: One hub per state folder
At most one hub SHALL run for one state folder, also when two are started at the same moment, when an earlier one was
killed, and when the path of the folder is spelled in different ways. A hub that was killed SHALL NOT keep the next one
from starting.

#### Scenario: Two starts at the same moment
- **WHEN** `mctl hub start` is run twice at the same moment
- **THEN** one hub runs, and both commands say so and exit with 0

#### Scenario: After a crash
- **WHEN** the process of the hub is killed and the user runs `mctl hub start`
- **THEN** a hub runs, without anything to clean up by hand

### Requirement: The hub of a checkout has a place of its own
The hub of a checkout SHALL use the state folder `~/.m-control/state-dev` and the port 29641. The hub of an installed
version SHALL use `~/.m-control/state` and the port 29640, the same for every version. `mctl` and the hub of a checkout
SHALL NOT use those. All checkouts share one state folder, so one development hub runs at a time.

#### Scenario: The folder of the installed version
- **WHEN** the hub of a checkout is started and stopped
- **THEN** nothing in `~/.m-control/state` has changed

#### Scenario: A second checkout
- **WHEN** the hub of one checkout runs and the user runs `mctl hub start` in another one
- **THEN** no second hub starts, the message names the folder that the running one belongs to, and the exit code is 1

#### Scenario: Installed and development side by side
- **WHEN** the installed hub runs, and the hub of a checkout is started and stopped
- **THEN** both run at the same time, and the installed one goes on as the same process

### Requirement: The place and the port can be replaced
`M_CONTROL_STATE_DIR` SHALL replace the state folder and `M_CONTROL_HUB_PORT` the port, for every copy. Neither SHALL
change the other. A port that is not a whole number from 0 to 65535 SHALL keep the hub from starting. With 0, the system
chooses a free port, and `mctl hub status` shows it.

#### Scenario: Another state folder alone
- **WHEN** a hub runs, and a second one of the same copy is started with only `M_CONTROL_STATE_DIR` set to another
  folder
- **THEN** the second one does not start, and the message says that the port is in use

### Requirement: A port in use is an error
The hub SHALL NOT look for another port by itself. When its port is in use or the system does not allow it, the hub
SHALL NOT start, and the message SHALL name the port and what to do.

#### Scenario: Another program has the port
- **WHEN** another program listens on the port of the hub and the user runs `mctl hub start`
- **THEN** no hub runs, the message names the port, and the exit code is 1

### Requirement: Only the user's own account can command the hub
The commands to the hub SHALL travel over a channel of the operating system that no website and no other machine without
the user's sign-in can use. Another user of the machine SHALL NOT be able to send a command, unless that user is an
administrator. What is not a known command SHALL change nothing, and a client that sends nothing, too much or no JSON
SHALL NOT keep others from being answered.

#### Scenario: Another user
- **WHEN** another user of the machine, who is no administrator, connects to the channel
- **THEN** no command from that user reaches the hub

#### Scenario: Rubbish
- **WHEN** a client sends something that is no command, or half of one and then nothing
- **THEN** the hub goes on, and `mctl hub status` is answered

### Requirement: A clean stop
On `mctl hub stop`, and in the foreground on Ctrl+C, the hub SHALL accept no new request, finish the ones that run for
at most 3 seconds, close all connections, write that it stopped to its log, and end with exit code 0. A connection
without a request SHALL NOT delay it. All of it SHALL take at most 5 seconds; a hub that needs longer SHALL end with
exit code 1.

#### Scenario: A request that runs
- **WHEN** a request takes one second and the hub is stopped meanwhile
- **THEN** the request gets its answer, and then the hub ends

#### Scenario: An open page
- **WHEN** a browser keeps a connection open without a request, and the hub is stopped
- **THEN** the hub ends within a second

### Requirement: The hub keeps a log with a limit
The hub SHALL write a log to `logs/hub.log` in its state folder, one JSON object per line, each with the time in UTC, a
level and an event. It SHALL log its start with its version, its stop with the reason, and a fault of its own. Together
with the part before it, `hub.1.log`, the log SHALL NOT take more than 10 MB, also while another program reads it. A log
that cannot be written SHALL NOT end the hub, and `mctl hub status` SHALL say so.

#### Scenario: The limit
- **WHEN** the log reaches half of the limit
- **THEN** its content becomes `hub.1.log`, replacing the one before, and `hub.log` begins again

#### Scenario: A crash before the log is open
- **WHEN** the hub fails while it loads
- **THEN** `mctl hub start` prints the reason, and it is in `logs/hub.stderr.log`

### Requirement: The log stays whole
Every line of the log SHALL be whole, also after a disk was full or a hub crashed while it wrote. A log that is deleted
SHALL be made again while the hub runs.

#### Scenario: Deleted while the hub runs
- **WHEN** somebody deletes `hub.log` and then runs `mctl hub status`
- **THEN** the file is there again and says in its first line that it was gone

#### Scenario: A full disk
- **WHEN** a line does not fit on the disk, and there is room again for the next one
- **THEN** every line in the log is a JSON object, and only the first of the two is missing

### Requirement: The log has no content and no credentials
The log SHALL NOT hold the body, the headers, the query or the path of a request, a credential, or a title or a branch
of a session. For a fault while a request is answered, it SHALL hold the route, the kind of the fault and the places in
the code of the hub and of Node, and no other part of it: not its message, and nothing that does not look like a kind, a
code or a place.

#### Scenario: A fault that quotes data
- **WHEN** answering a request fails with an error whose message has a part of the request in it
- **THEN** the log names the route and where it failed, and has nothing from the request
