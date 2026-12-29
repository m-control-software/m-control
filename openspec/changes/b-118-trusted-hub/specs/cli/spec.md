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
`stop` SHALL say that it is not the hub of the user, that no hub can start while it runs, and what to do, and SHALL exit
with 1. `mctl` SHALL NOT use an address, a credential or a code from it, start a hub next to it, or end a process that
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

### Requirement: A hub from before the proof can be seen and stopped
A hub whose record has no proof, and that answers without one and with the process id of that record, SHALL count as a
hub of a version from before the proof, as long as a process with that id exists. `mctl hub status` SHALL show it and
say how to replace it, and `mctl hub stop` SHALL end it. `mctl` SHALL NOT ask it for a credential or a code.

#### Scenario: Seen and stopped
- **WHEN** a hub of a version from before the proof runs, and the user runs `mctl hub status` and then `mctl hub stop`
  with a newer `mctl`
- **THEN** the first shows the hub with a note how to replace it and exits with 0, and the second ends it

#### Scenario: An older mctl and a newer hub
- **WHEN** a hub with a proof runs and the user runs `mctl hub status` and `mctl hub stop` of a version from before the
  proof
- **THEN** both work as they did before

#### Scenario: No secret
- **WHEN** a hub from before the proof runs and a client of a newer `mctl` asks for a code
- **THEN** the hub is not asked, and the client learns that the hub has to be started again

### Requirement: Having no proof is no way around the check
An answer without a proof SHALL NOT count when the record has a proof, when there is no record, or when the answer names
another process than the record.

#### Scenario: No way around
- **WHEN** the record has a proof, or there is no record, and a program with the names answers without a proof
- **THEN** it does not count as a hub of any version
