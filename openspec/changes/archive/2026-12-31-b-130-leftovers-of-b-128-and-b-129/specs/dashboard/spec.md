# Spec Delta

## MODIFIED Requirements

### Requirement: A page that is shown again does not show old data as current
When a tab is shown again, a frozen tab runs again or the machine wakes up, the page SHALL ask the hub at that moment.
When that question gets no answer, the page SHALL say so, with the time of the last answer, within three seconds, and
within one second when that answer is older than seven seconds.

#### Scenario: Back to the tab
- **WHEN** a tab with a signed-in page is hidden, the hub is stopped, and ten minutes later the tab is shown
- **THEN** the page says that the hub does not answer, and since when, as soon as it is shown

#### Scenario: A tab that the browser froze
- **WHEN** the browser freezes the tab of a signed-in page, a second browser signs in meanwhile, and the tab runs again
- **THEN** the page counts that device within ten seconds

#### Scenario: Back after a moment
- **WHEN** a tab with a signed-in page is hidden, the hub begins to hang, and three seconds later the tab is shown
- **THEN** within three seconds the page says that the hub does not answer
