# Spec Delta

## ADDED Requirements

### Requirement: Whoever runs the sources hears when a read has ended
m-control SHALL tell whoever runs the sources after every read of a source that has ended: one that was taken, one
that failed, and one that passed its limit. It SHALL tell nothing else with it: what the sessions are then is asked for
as before. When the one who is told throws, that SHALL count as a failure of that source, and every source SHALL
still be read. The sources SHALL still be read by their timers alone, and no second read of a source SHALL start
while one is open.

#### Scenario: A status changes
- **WHEN** a read finds that a working session waits
- **THEN** whoever runs the sources is told once, right after that read, and finds the session waiting when it asks

#### Scenario: A read fails
- **WHEN** a read of a source throws
- **THEN** whoever runs the sources is told once, and the sessions are as they were

#### Scenario: The one who is told throws
- **WHEN** the function that is told throws
- **THEN** that source counts as failed, the hub does not end, and the next read is started by the timer as before
