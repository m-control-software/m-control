# Spec Delta

## MODIFIED Requirements

### Requirement: A real hub shows the sessions that it reads
A hub without `--demo` SHALL read the sessions of Claude Code of this machine as `claude-sessions` says, from its
start on and without needing any setting, and SHALL put every session that is read on its board. A demo hub SHALL NOT
read the config, a session file, look at a process of a session, or start a helper for that, whatever its environment
says. The hub SHALL start and serve its clients also when no session can be read.

#### Scenario: A session starts
- **WHEN** `claude` is started in a terminal while a real hub runs
- **THEN** a client of the stream gets the session within about two seconds

#### Scenario: A demo hub next to real sessions
- **WHEN** a demo hub is started while sessions of Claude Code run on the machine
- **THEN** its board has only the made-up sessions of its scene, and it has started no other program

#### Scenario: Nothing to read
- **WHEN** a real hub is started on a machine where the folder of Claude Code cannot be read
- **THEN** the hub runs, its board has no session, and its log says once that the reading failed

## ADDED Requirements

### Requirement: The hub takes the profiles from the user config at its start
A real hub SHALL read the profiles of the agents from the user config once, at its start, so a change of them counts
from the next start. It SHALL NOT write the config. Without a config file, and without profiles in it, it SHALL read
the usual folder, and nothing SHALL say that something is wrong.

#### Scenario: No config
- **WHEN** a real hub is started for a user who has no config file
- **THEN** it reads the usual folder, and nothing says that something is wrong

#### Scenario: A profile is added while the hub runs
- **WHEN** the user adds a profile to the config of a hub that runs
- **THEN** its sessions are shown after the hub was started again, and not before

## ADDED Requirements

### Requirement: A config that cannot be used does not stop the hub
When the user config is there and cannot be used, or its profiles cannot, the hub SHALL start, SHALL read the usual
folder of each agent alone, and SHALL say so for as long as it runs: in its log, in its answer to a question for its
status, and in the first message of every event stream of a device with `admin`. What it says SHALL hold no path, no
label and no other value of the config.

#### Scenario: A comma too many
- **WHEN** the user config is no valid JSON, and a real hub is started
- **THEN** the hub runs, the sessions of the usual folder are shown, and the first message of a stream says that the
  config was not used

#### Scenario: One wrong entry
- **WHEN** one of three entries has a relative path
- **THEN** only the usual folder is read, and the same is said

#### Scenario: After it is mended
- **WHEN** the user mends the config and starts the hub again
- **THEN** every profile is read, and nothing is said any more

### Requirement: The log names a profile by its place in the list
A line of the log about a profile SHALL name it by the agent and the number of its entry in the config, and the usual
folder by the agent alone. The log SHALL say at the start, for each profile, where its folder is from, as one of a
fixed list of words. It SHALL hold no label and no path of a profile.

#### Scenario: The second folder fails
- **WHEN** the folder of the second entry cannot be read
- **THEN** the log has one line about that with the number 2, and neither the label nor the path of the entry

### Requirement: The trial of a version tries two profiles
`--check` SHALL run its read of made-up session files for two made-up profiles, one with a label and one without, and
SHALL fail when a session of either does not reach a client of this machine with the label of its profile, or when
the two are refused together. It SHALL read no config file.

#### Scenario: A version that cannot read two profiles
- **WHEN** a version is tried in which a second profile of one agent is refused
- **THEN** `--check` exits with 1, and the installer does not switch to that version

#### Scenario: A trial for a user with a broken config
- **WHEN** a version is tried while the user config is no valid JSON
- **THEN** the trial passes: it has not read the file
