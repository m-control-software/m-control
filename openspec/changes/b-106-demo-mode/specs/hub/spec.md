# Spec Delta

## ADDED Requirements

### Requirement: A demo hub has a place of its own
A hub that is started with `--demo` SHALL use the folder `demo` inside the state folder that the same copy would use
without it, also when `M_CONTROL_STATE_DIR` is set. Its port SHALL be 29642 for an installed version and 29643 for a
checkout, or the value of `M_CONTROL_DEMO_PORT`, with the same rules as `M_CONTROL_HUB_PORT`. A demo hub SHALL NOT read
`M_CONTROL_HUB_PORT`. A demo hub and the hub of the same copy SHALL run side by side.

#### Scenario: Side by side
- **WHEN** the hub of a copy runs, and `mctl hub start --demo` is run and later `mctl hub stop --demo`
- **THEN** both ran at the same time, and the first one goes on as the same process

#### Scenario: Nothing of the demo in the folder of the real hub
- **WHEN** a demo hub was started and stopped, with browsers signed in to it
- **THEN** the state folder of the real hub has the folder `demo`, and nothing else in it has changed

#### Scenario: The port of the real hub is set
- **WHEN** `M_CONTROL_HUB_PORT` is set and no hub runs, and a demo hub is started
- **THEN** the demo hub does not listen on that port

#### Scenario: The port of the demo is in use
- **WHEN** `M_CONTROL_DEMO_PORT` names a port that the real hub listens on, and a demo hub is started
- **THEN** no demo hub runs, the message names the port and `M_CONTROL_DEMO_PORT`, and the real hub goes on

### Requirement: A demo and a real hub never use the same state folder
A demo hub SHALL mark its state folder. A hub without `--demo` SHALL NOT start in a folder with that mark. A demo hub
SHALL NOT start in a folder that has a list of devices or a store and no mark. Neither SHALL change, move or delete
anything in the folder that it refuses, and the message SHALL say which kind of hub the folder belongs to. Only when a hub
of the other kind has come and gone in the middle of the start may lines be added to the log there.

#### Scenario: A real hub on the folder of a demo
- **WHEN** `M_CONTROL_STATE_DIR` names the folder of a demo, and `mctl hub start` is run
- **THEN** no hub runs, the exit code is 1, and the folder is as before

#### Scenario: A demo on the folder of a real hub
- **WHEN** the folder `demo` of a state folder leads to a folder with the state of a real hub, and
  `mctl hub start --demo` is run
- **THEN** no hub runs, the exit code is 1, and the folder is as before

#### Scenario: Both at once in a new folder
- **WHEN** a hub with `--demo` and one without it start at the same moment in the same empty folder
- **THEN** one of them runs, and the folder is marked only when that one is the demo

### Requirement: A demo hub shows made-up sessions, the same in every run
A demo hub SHALL put the sessions of one scene on its board when it runs, and nothing else SHALL put a session there.
The ids, the order and every text of a scene SHALL be the same in every run. A hub without `--demo` SHALL NOT have a
made-up session, whatever it is told.

#### Scenario: Two runs
- **WHEN** a demo hub is started twice with the scene `twenty`, and a client reads the snapshot each time
- **THEN** both snapshots have the same twenty ids in the same order, with the same texts

#### Scenario: It plays
- **WHEN** a client follows the stream of the scene `day` and nobody sets a frame
- **THEN** a session changes its status within ten seconds

### Requirement: A demo hub has a fixed list of scenes
The scenes SHALL be `day`, `one`, `twenty`, `empty`, `every-status` and `long-names`, and `day` SHALL be shown when
none is named. `every-status` SHALL have a session in every status of the contract. An unknown scene SHALL keep the hub
from starting, and the message SHALL list the scenes.

#### Scenario: Every status
- **WHEN** a client reads the snapshot of the scene `every-status`
- **THEN** each status of the contract is the status of at least one session

#### Scenario: A scene that does not exist
- **WHEN** a demo hub is started with a scene that is not in the list
- **THEN** no hub runs, and the message lists the scenes

### Requirement: A frame of a demo is set over the local channel
The local channel of a demo hub SHALL take a command that names a scene, and optionally a frame and a time. The board
SHALL then have exactly the sessions of that frame, with every time counted back from the given one, or from now. After
a command with a frame or a time, the hub SHALL change nothing by itself. A command with a scene, a frame or a time that
does not exist SHALL change nothing. A hub without `--demo` SHALL answer the
command as one that it does not know.

#### Scenario: Now this session waits
- **WHEN** a test sets frame 2 of `day` at a given time, while a client follows the stream
- **THEN** the client gets the changed sessions without waiting for a timer, their times are the same in every run,
  and no further message comes

#### Scenario: A real hub
- **WHEN** the same command is sent to a hub without `--demo`
- **THEN** it answers that it does not know the command, and its board is empty as before

### Requirement: A demo hub says that it is one
The status of a demo hub on the local channel SHALL say that it is a demo, and its log SHALL say so where it says that
the hub has started.

#### Scenario: The status
- **WHEN** `mctl` asks a demo hub for its status
- **THEN** the answer has `demo`, and the answer of a hub without `--demo` does not

### Requirement: The trial of a version tries the scenes
`--check` SHALL put every frame of every scene on a board in memory, and SHALL fail when the contract refuses one.

#### Scenario: A scene with a wrong session
- **WHEN** a version has a scene with a session that the contract refuses
- **THEN** `--check` exits with 1, and the installer does not switch to that version
