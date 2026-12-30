## ADDED Requirements

### Requirement: The hub holds its page in memory
The hub SHALL read the page of the dashboard of its own version once, when it starts, and SHALL serve it from memory
from then on. A hub whose version folder is removed while it runs SHALL go on serving the page.

#### Scenario: The version folder is gone
- **WHEN** a hub runs and the folder of its version is deleted
- **THEN** a browser still gets the page and its files from that hub

### Requirement: A hub without a page still runs
A hub that finds no page of its version at its start SHALL start all the same, SHALL write that to its log without a
path, and SHALL answer `/` as `hub-api` says for a hub without a page. Everything under `/api` SHALL work as with a page.

#### Scenario: The page folder was deleted
- **WHEN** the page of a version is missing and its hub is started
- **THEN** the hub runs, its health is answered, its log has one line about the page, and `/` is answered with 503 and
  what to do

### Requirement: The trial of a version tries the page
The trial of a hub before a switch (`--check`) SHALL fail when the page of that version is missing, when a file that
the page names is missing, or when the page is not answered as `hub-api` says. It SHALL read no file outside of its own
version, and SHALL open no port.

#### Scenario: A version with half a page
- **WHEN** a version lacks a file that its page names, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

## MODIFIED Requirements

### Requirement: The trial of a version tries the store without a file
The trial of a hub before a switch (`--check`) SHALL make a store in memory with every change of the layout from the
first one, and SHALL write and read through every part of the hub that uses the store. It SHALL fail when that fails.
It SHALL NOT open, read or change the store of the state folder or any other file outside of its own version.

#### Scenario: A version whose layout cannot be built
- **WHEN** a version has a change of the layout that fails on an empty store, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

#### Scenario: Next to a hub that runs
- **WHEN** the trial runs while a hub of another version uses the store
- **THEN** no file in the state folder was opened or changed by the trial
