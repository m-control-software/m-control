# Spec Delta

## MODIFIED Requirements

### Requirement: A removal takes every entry with its id
When several entries of `devices.json` have the id that is removed, the hub SHALL remove all of them but the command line, and
no entry with another id. It SHALL end the streams of what it removed, and no stream that the credential of the command
line has opened.

#### Scenario: Two browsers with one id
- **WHEN** two browsers in the file have the same id, and that id is removed
- **THEN** the credentials of both are refused, and every other device is in the file as before

#### Scenario: A browser with the id of the command line
- **WHEN** a browser in the file has the id of the command line, and that id is removed
- **THEN** the credential of the browser is refused, and the command line is still in the list and works

#### Scenario: A stream of the command line
- **WHEN** a browser in the file has the id of the command line, each of the two has a stream, and that id is removed
- **THEN** the stream of the browser is closed, the one of the command line goes on, and the answer counts one stream
