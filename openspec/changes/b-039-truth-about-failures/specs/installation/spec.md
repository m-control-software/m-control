# Spec Delta

## ADDED Requirements

### Requirement: The rest of the PATH stays as it is stored
On Windows, the installer SHALL add the folder of the commands at the end of the user's PATH, unless it is
there already, also when it is written there with a variable such as `%USERPROFILE%`. Everything else in that
PATH SHALL stay as it is stored: variables are not replaced by their values, and the type of the registry value
does not change. When the installer added the folder, a terminal that is opened afterwards SHALL find `mctl`.

#### Scenario: A PATH with variables
- **WHEN** the user's PATH is stored as `%JAVA_HOME%\bin`, in a value that Windows expands, and the installer
  runs for the first time
- **THEN** the stored PATH begins with `%JAVA_HOME%\bin` and ends with the folder of the commands
- **AND** Windows still expands it

#### Scenario: The entry is there
- **WHEN** the user's PATH has `%USERPROFILE%\.m-control` or the same folder in full
- **THEN** the installer does not change the PATH

#### Scenario: No PATH yet
- **WHEN** the user has no PATH of their own
- **THEN** the folder of the commands is the only entry
