# Spec Delta

## ADDED Requirements

### Requirement: A stop ends every stream
On a stop, the hub SHALL close every event stream with the code 1001 before it finishes its requests, and SHALL cut a
stream whose client does not answer. Streams SHALL NOT make a stop take longer than its 5 seconds.

#### Scenario: Open dashboards
- **WHEN** three clients have a stream, one of them does not answer any more, and the hub is stopped
- **THEN** the two that answer see the code 1001, and the hub ends within its limit with exit code 0

### Requirement: Every start of the hub begins a new history of changes
The hub SHALL keep the changes that it sends on its streams in memory only. After a restart, no cursor from before SHALL
be good, and every client SHALL get a snapshot.

#### Scenario: A restart
- **WHEN** the hub is stopped and started while a dashboard is open
- **THEN** the dashboard gets a snapshot when it connects again, and no file of the state folder holds a change or a
  cursor
