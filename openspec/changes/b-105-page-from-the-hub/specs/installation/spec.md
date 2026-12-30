## ADDED Requirements

### Requirement: A version brings its page
An installed version SHALL hold the page of the dashboard that was built from its commit, and the hub of that version
SHALL serve that page and no other. A page file that is changed or missing in the current version SHALL be repaired by
the installer as any other file of the version.

#### Scenario: After an install
- **WHEN** the installer has switched to a version and its hub runs
- **THEN** `/` of that hub answers the page, and every file that the page names is answered too

#### Scenario: Back to the version before
- **WHEN** the user rolls back to a version that has a page of its own
- **THEN** the hub of that version serves its own page, and a browser that loads the address again shows it
