## MODIFIED Requirements

### Requirement: The shell shows the logo, the version and the time in every layout
The desktop and the ultrawide SHALL have a bar on top with the full logo, the version of the hub, a way to the
settings and the time of day. The strip SHALL have these in the foot of its lane, with the symbol in place of the full
logo. A browser that is not signed in SHALL see the same shell, and in the place of the board what the page says about
its sign-in. A time of day SHALL have 24 hours and look the same in every language of the browser, here and wherever the
page names one.

#### Scenario: Not signed in
- **WHEN** a browser that was never signed in opens the page
- **THEN** it sees the shell with the version, and in the place of the board that it is not signed in and the command
  that signs it in

#### Scenario: A browser in a language with 12 hours
- **WHEN** a browser in the English of the United States shows the page at half past two in the afternoon
- **THEN** the clock says "14:30", and a hub that is gone since then is told with "14:30" too
