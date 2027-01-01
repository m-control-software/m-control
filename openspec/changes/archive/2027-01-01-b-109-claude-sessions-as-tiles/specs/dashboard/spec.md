# Spec Delta

## MODIFIED Requirements

### Requirement: The page claims nothing about agents that it cannot read
To a browser that is signed in, while the hub has no session, the lane and the place of the board SHALL say that the
hub sees no session now. They SHALL NOT say that no session runs: the page cannot know whether the hub can read them.
They SHALL NOT say so about a hub that has a session, and SHALL NOT say anything about agents to a browser that is not
signed in. Without a session the page SHALL NOT say that nothing needs the user, and it SHALL NOT offer a setting that
does not exist.

#### Scenario: The first day
- **WHEN** a browser that is signed in opens the page of a hub that has no session
- **THEN** the board says that the hub sees no session now, and that this browser is signed in

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in opens the page
- **THEN** neither the lane nor the board says anything about agents

#### Scenario: The first session starts
- **WHEN** a session of Claude Code starts while that page is open
- **THEN** its tile takes the place of that text, without a reload
