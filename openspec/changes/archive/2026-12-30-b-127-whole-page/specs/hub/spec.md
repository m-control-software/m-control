## MODIFIED Requirements

### Requirement: A hub without a page still runs
A hub that finds no page of its version at its start SHALL start all the same, SHALL write that to its log without a
path, and SHALL answer `/` as `hub-api` says for a hub without a page. Everything under `/api` SHALL work as with a page.
A page that has a link in it or in its place, or a file below `api/`, SHALL count as no page, and the hub SHALL read
nothing through that link.

#### Scenario: The page folder was deleted
- **WHEN** the page of a version is missing and its hub is started
- **THEN** the hub runs, its health is answered, its log has one line about the page, and `/` is answered with 503 and
  what to do

#### Scenario: A link that leads out of the version
- **WHEN** the folder of the page has a link to a folder or a file somewhere else, and the hub is started
- **THEN** the hub runs without a page, and what the link leads to is served under no path

#### Scenario: A file where the routes are
- **WHEN** the folder of the page has a file below `api/`, and the hub is started
- **THEN** the hub runs without a page, and that file is served under no path

### Requirement: The trial of a version tries the page
The trial of a hub before a switch (`--check`) SHALL fail when the page of that version is not as it was built, which
means that it or a file of it is missing, changed or added, when it counts as no page, and when it is not answered as
`hub-api` says. The message SHALL say what is wrong, and what to do in a checkout and in an install. The trial SHALL
read no file outside of its own version, and SHALL open no port.

#### Scenario: A version with half a page
- **WHEN** a version lacks a file that its page names, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

#### Scenario: A file that the page does not name
- **WHEN** a version lacks a font, an icon that only the manifest of the app names, or a notice, and it is tried
- **THEN** the trial fails, and the message names that file and says what to do

#### Scenario: No page at all
- **WHEN** a version has no folder with its page, or no `index.html` in it, and it is tried
- **THEN** the trial fails, and the message says so and what to do

#### Scenario: A version from before
- **WHEN** a version was installed before the build recorded the files of the page, and the user rolls back to it
- **THEN** its hub runs with its page
