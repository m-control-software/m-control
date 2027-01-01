# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The sessions are read from one config folder of Claude Code`
- TO: `### Requirement: The sessions are read from the config folder of each profile`

## MODIFIED Requirements

### Requirement: The sessions are read from the config folder of each profile
m-control SHALL read the sessions of Claude Code from the folder `sessions` in the config folder of each profile of
Claude Code, and SHALL read no other config folder. While the config names no profile of Claude Code, or cannot be used, there
SHALL be one: the folder that the variable `CLAUDE_CONFIG_DIR` names in the environment of the hub, and `.claude` in the home
folder of the user when the variable is not set or empty.

#### Scenario: The usual place
- **WHEN** `CLAUDE_CONFIG_DIR` is not set, the config names no profile, and a session of Claude Code runs
- **THEN** its session is read from `.claude/sessions` in the home folder

#### Scenario: Another config folder
- **WHEN** the hub was started with `CLAUDE_CONFIG_DIR` set to another folder, and the config names no profile
- **THEN** only the sessions of that folder are read

## ADDED Requirements

### Requirement: Once the config names profiles, the variable does not count
When the config names profiles of Claude Code, the folders SHALL be `.claude` in the home folder and the `dir` of
every entry, and `CLAUDE_CONFIG_DIR` in the environment of the hub SHALL NOT count. A `dir` SHALL mean what
`CLAUDE_CONFIG_DIR` means to Claude Code.

#### Scenario: Two profiles
- **WHEN** the config names one folder for Claude Code, and a session runs there and one in `.claude` of the home
  folder
- **THEN** both sessions are shown, whichever terminal started the hub

#### Scenario: The variable and a list
- **WHEN** the config names a profile, and the hub was started with `CLAUDE_CONFIG_DIR` set to a third folder
- **THEN** the third folder is not read

### Requirement: Each profile is read by itself
Each config folder SHALL be read once a second by itself, with its own time limit and its own state. A folder that
does not exist, cannot be read or does not answer SHALL change nothing for the sessions of another folder. What this spec says of "the folder" SHALL hold for each of them.

#### Scenario: A folder that is not there yet
- **WHEN** the config names a folder that does not exist, and sessions run in the usual folder
- **THEN** those sessions are shown, nothing has failed, and the first session that is started in the named folder
  shows up without a restart of the hub

#### Scenario: A folder that does not answer
- **WHEN** the listing of one folder never ends
- **THEN** the sessions of the other folders are read once a second as before

### Requirement: All profiles share the helper on Windows
However many profiles are read, at most one helper SHALL run for one hub. Two reads that need start times at the same
moment SHALL both be answered, one after the other. No read SHALL wait more than 2 seconds in all for its start
times, also when another read asks before it. While the helper has not given its first answer, no read SHALL wait for
it at all.

#### Scenario: Three profiles
- **WHEN** a hub on Windows has read sessions of three profiles for an hour
- **THEN** one process of PowerShell belongs to it

#### Scenario: Two reads at once
- **WHEN** two profiles are read at the same moment, and the helper answers in time
- **THEN** the sessions of both are verified

#### Scenario: The helper is starting
- **WHEN** a session starts in each of two profiles, and PowerShell needs 5 seconds to start
- **THEN** both are shown within about two seconds, marked as not verified until it answers

#### Scenario: A slow answer and a second read
- **WHEN** the helper needs 3 seconds for the answer to one read, and another profile is read meanwhile
- **THEN** both reads give their sessions marked as not verified within 2 seconds each, and no session ever gets the
  start time of another process
