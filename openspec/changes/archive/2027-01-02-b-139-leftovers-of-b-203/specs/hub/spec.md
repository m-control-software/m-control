## MODIFIED Requirements

### Requirement: A clean stop
On `mctl hub stop`, and in the foreground on Ctrl+C, the hub SHALL accept no new request, finish the ones that run for
at most 3 seconds, close all connections, write that it stopped to its log, and end with exit code 0. A connection
without a request SHALL NOT delay it. All of it SHALL take at most 5 seconds; a hub that needs longer SHALL end with
exit code 1. A file that hangs SHALL NOT keep the hub from ending in that time. Its exit code MAY be another one then.

#### Scenario: A request that runs
- **WHEN** a request takes one second and the hub is stopped meanwhile
- **THEN** the request gets its answer, and then the hub ends

#### Scenario: An open page
- **WHEN** a browser keeps a connection open without a request, and the hub is stopped
- **THEN** the hub ends within a second

#### Scenario: A file that hangs
- **WHEN** a read of a file has not come back for a minute, and the user runs `mctl hub stop`
- **THEN** the log says that the hub stopped, its process is gone within 5 seconds, and nothing is ended by force
