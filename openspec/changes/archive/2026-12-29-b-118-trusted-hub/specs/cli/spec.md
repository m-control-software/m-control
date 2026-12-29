## ADDED Requirements

### Requirement: mctl believes only a hub that proves itself
`mctl` SHALL treat a program on the local channel of a state folder as its hub only when the answer of that program
carries the proof that is in the record of that folder. `mctl` SHALL never send the proof. A hub that starts, stops or
is replaced at that moment SHALL NOT be taken for another program.

#### Scenario: A hub that starts and stops meanwhile
- **WHEN** a hub is started and stopped again and again while `mctl hub status` is run many times
- **THEN** every run says that the hub runs, starts or stops, or that none runs, and never that another program has its
  place

### Requirement: A program in the place of the hub is reported and left alone
Of a program that has the channel, the lock or both and does not prove to be the hub, `mctl hub status`, `start` and
`stop` SHALL say that it did not prove to be the hub of the user, that no hub can start while it runs, and what to do,
and SHALL exit with 1. `mctl` SHALL NOT use an address, a credential or a code from it, start a hub next to it, or end a process that
it names.

#### Scenario: A program that answers like a hub
- **WHEN** no hub runs, another program has the names of the hub and answers `status` as a running hub would, and the
  user runs `mctl hub status`
- **THEN** the message says that another program has the place of the hub and what to do, nothing of its answer is
  shown, and the exit code is 1

#### Scenario: The record of a hub that was killed
- **WHEN** the record of a killed hub is still there, and another program has the names and answers with a proof that it
  made up
- **THEN** `mctl hub status` says the same, and the exit code is 1

#### Scenario: start
- **WHEN** such a program has the names and the user runs `mctl hub start`
- **THEN** nothing is started, no process of this command is left, the message says why, and the exit code is 1

#### Scenario: stop
- **WHEN** such a program names a process of the user in its answer and holds the name of that process, and the user
  runs `mctl hub stop`
- **THEN** that process goes on, the program is not sent the command to stop, and the exit code is 1

#### Scenario: A program that only holds the names
- **WHEN** another user has the lock and says nothing, and no hub of the user runs
- **THEN** `mctl hub status` and `start` say that another program has the place of the hub, and do not say that a hub
  runs

### Requirement: A secret is asked only from a proven hub
`mctl` SHALL ask for a credential or a code only after the hub has proven itself in the same command.

#### Scenario: A secret
- **WHEN** another program has the names of the hub, and a client of `mctl` asks for the credential or for a code
- **THEN** the program gets neither question, and the client learns that no hub of the user answers

### Requirement: Only the process of the record is ended by force
When a hub does not end by itself, `mctl` SHALL end by force only the process that the record of the state folder names
and that the system confirms: on Linux the process that holds the lock, as the system itself reports for the processes
of the user, also when no record is left; on Windows the process of the record that holds the name of that process. It
SHALL never end a process because an answer without the proof names it.

#### Scenario: A hub that hangs
- **WHEN** the hub of the user hangs and the user runs `mctl hub stop`
- **THEN** the process of the record is ended by force, and the exit code is 0

#### Scenario: An old record on Linux
- **WHEN** the record of a killed hub names an id that now belongs to another process of the user, another user holds
  the lock and the name of that process, and the user runs `mctl hub stop` on Linux
- **THEN** that process goes on, and the exit code is 1

### Requirement: No hub is believed without the proof
A program that answers without a proof SHALL NOT count as the hub, whatever the record has. This holds for a hub of a
version from before the proof too: `mctl` SHALL show nothing of its answer, ask it for no secret and not end it.

#### Scenario: No way around
- **WHEN** the record has a proof, has none or an empty one, or there is no record, and a program with the names answers
  without a proof, with an empty one or with one of another type
- **THEN** it does not count as a hub of any version

### Requirement: The message does not claim more than is known
When an answer or the record has no proof, or when somebody says nothing and the system does not show whose it is, the
message SHALL say that it can also be a hub of the user, and how to end that one by hand. It SHALL name a process only
from the record of the state folder, never from the answer.

#### Scenario: A hub of an older checkout
- **WHEN** a hub from before the proof runs, and the user runs `mctl hub status`, `start` or `stop` of a newer `mctl`
- **THEN** the message says that it can be a hub from before this version, names the process of the record and how to end
  it, that hub goes on, and the exit code is 1

### Requirement: An older mctl works with a hub that proves itself
The proof SHALL be an addition that an older `mctl` ignores: its `status`, `start` and `stop` SHALL work with a newer hub
as before.

#### Scenario: An older mctl and a newer hub
- **WHEN** a hub with a proof runs and the user runs `mctl hub status` and `mctl hub stop` of a version from before the
  proof
- **THEN** both work as they did before

## MODIFIED Requirements

### Requirement: hub stop ends the hub
`mctl hub stop` SHALL end the hub of its state folder, whatever its version since the one that brought the proof, and
return when its process has ended. When the hub has not ended after 10 seconds, the command SHALL end the process by force and say on standard error that this
was not a clean stop. It SHALL end no process of which it is not sure that it is this hub; then it SHALL say so and
leave it. The exit code SHALL be 0 when no hub runs any more, also when none ran before, and 1 otherwise.

#### Scenario: Running
- **WHEN** a hub runs and the user runs `mctl hub stop`
- **THEN** its process has ended when the command returns, and the exit code is 0

#### Scenario: Nothing runs
- **WHEN** no hub runs
- **THEN** the message says so, and the exit code is 0

#### Scenario: A hub that hangs
- **WHEN** a hub runs but answers nothing
- **THEN** it is ended by force, standard error says so, and the exit code is 0

#### Scenario: The process cannot be told for sure
- **WHEN** a hub does not answer, and neither its record nor the system says for sure which process it is
- **THEN** no process is ended, the message says so, and the exit code is 1

### Requirement: No hub runs is said only when it is certain
On Windows and Linux, `mctl hub` SHALL say that no hub runs only when none has the state folder. A hub can have it and
not be reached, because its files there were deleted or because it stands still before it can be asked. `start` and
`status` SHALL then say so and how to end it, and exit with 1. `stop` SHALL treat it as a hub that hangs. All of this
needs the system to show that it is a hub of this user, which Windows cannot do without a record.

#### Scenario: Asked for
- **WHEN** a hub cannot be reached and the user runs `mctl hub status` or `mctl hub start`
- **THEN** nothing is started, the message says that a hub runs and how to end it, and the exit code is 1

#### Scenario: On Windows without a record
- **WHEN** a hub on Windows stands still before it has written its record, and the user runs `mctl hub status`, `start`
  or `stop`
- **THEN** nothing is started and nothing is ended, the message says that it can be a hub that hangs or a program of
  another user, and what to do in each case, and the exit code is 1

#### Scenario: The state folder was deleted
- **WHEN** a hub runs on Linux, its state folder is deleted, and the user runs `mctl hub stop`
- **THEN** it is ended by force, standard error says so, and the exit code is 0

#### Scenario: One that starts or ends
- **WHEN** a healthy hub starts or ends at the moment in which `mctl hub status` is run
- **THEN** the command waits for it for up to 3 seconds, and does not say that it cannot be reached
