# Spec Delta

## ADDED Requirements

### Requirement: Six events of Claude Code are used
Of the hook events of Claude Code, m-control SHALL take `PermissionRequest` as "asks for a permission";
`Notification` as "asks for a permission" with the type `permission_prompt` and as "asks for an answer" with the types
`elicitation_dialog` and `agent_needs_input`; and `PermissionDenied`, `Stop`, `StopFailure` and `Interrupt` as "has
moved on". Every other event and every other type of a notification SHALL change nothing.

#### Scenario: A permission in a terminal
- **WHEN** Claude Code runs the hook for `PermissionRequest` in a session whose file says `dialog open`
- **THEN** the session is `awaiting-permission`

#### Scenario: A notification that nobody waits for
- **WHEN** Claude Code runs the hook for a `Notification` with the type `idle_prompt` or `auth_success`
- **THEN** no session changes

#### Scenario: A helper asks
- **WHEN** the hook runs for a `PermissionRequest` of a helper of the agent
- **THEN** the session of the helper's chat waits, and there is still one session

### Requirement: The hooks of Claude Code add nothing where they do not run
The status of a session of Claude Code SHALL be the one that its files give whenever no hook event arrives: with no
hook set up, with hooks that a policy blocks, and with no hub reachable from the hook.

#### Scenario: Hooks are blocked
- **WHEN** a managed policy keeps Claude Code from running the hook
- **THEN** every recorded situation of the files gives the status that it gave before this change
