# Spec Delta

## ADDED Requirements

### Requirement: A version brings the program for hooks
An installed version SHALL have the program that an agent runs for a hook, and it SHALL start through the launcher, also
when the checkout is gone.

#### Scenario: Without the checkout
- **WHEN** m-control was installed, the checkout was moved away, and the user runs `mctl hub hooks try`
- **THEN** the hub takes the event
