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
the one folder of a version without profiles, and nothing SHALL say that something is wrong.

#### Scenario: No config
- **WHEN** a real hub is started for a user who has no config file
- **THEN** it reads one folder, as before, and nothing says that something is wrong

#### Scenario: A profile is added while the hub runs
- **WHEN** the user adds a profile to the config of a hub that runs
- **THEN** its sessions are shown after the hub was started again, and not before

### Requirement: A config that cannot be used does not stop the hub
When the user config cannot be opened, is no JSON object or has another `configVersion`, or when a list of profiles in
it breaks a rule, the hub SHALL start, and SHALL read each agent whose list cannot be used as without one. A mistake in
another section SHALL be no reason for that.

#### Scenario: A comma too many
- **WHEN** the user config is no valid JSON, and a real hub is started
- **THEN** the hub runs, the sessions of the one folder of before are shown, and the first message of a stream says
  that the config was not used

#### Scenario: One wrong entry
- **WHEN** one of three entries has a relative path
- **THEN** none of the three counts, and the same is said

#### Scenario: A mistake in the part of the tools
- **WHEN** `runtimes` is a text, and the list of profiles is right
- **THEN** every profile is read, and the hub says nothing of it

#### Scenario: After it is mended
- **WHEN** the user mends the config and starts the hub again
- **THEN** every profile is read, and nothing is said any more

### Requirement: The hub says for as long as it runs that it could not use the config
A hub that could not use the config SHALL say so in its log, in its answer to a question for its status, and in the
first message of every event stream of a device with `admin`. What it says SHALL hold no path, no label and no other
value of the config.

#### Scenario: A secret in a broken file
- **WHEN** the user config is no valid JSON because a token in it has no quotes, and a real hub is started
- **THEN** nothing that the hub says, answers or logs has a part of the token, of a path or of a label

### Requirement: The log names a profile by its place in the list
A line of the log about a profile SHALL name it by the agent and the number of its entry in the config, and the usual
folder by the agent alone. The log SHALL say at the start, for each profile, where its folder is from, as one of a
fixed list of words. It SHALL hold no label and no path of a profile.

#### Scenario: The second folder fails
- **WHEN** the folder of the second entry cannot be read
- **THEN** the log has one line about that with the number 2, and neither the label nor the path of the entry
