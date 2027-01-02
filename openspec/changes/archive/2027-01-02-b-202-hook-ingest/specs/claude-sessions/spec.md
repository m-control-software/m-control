# Spec Delta

## ADDED Requirements

### Requirement: Three events of Claude Code are used
Of the hook events of Claude Code, m-control SHALL take `PermissionRequest` as "asks for a permission", which names the
kind of a wait and makes none; `Notification` as "a permission is waited for" with the type `permission_prompt`, and as
"an answer is waited for" with the types `elicitation_dialog` and `agent_needs_input`; and `PermissionDenied` as "has
moved on". Every other event, `Stop`, `StopFailure` and `Interrupt` too, and every other type SHALL change nothing.

#### Scenario: A permission in a terminal
- **WHEN** Claude Code runs the hook for `PermissionRequest` in a session whose file says `dialog open`
- **THEN** the session is `awaiting-permission`

#### Scenario: A question
- **WHEN** Claude Code asks a question, its file says `input needed`, and it runs the hook for `PermissionRequest`
- **THEN** the session is `awaiting-input`

#### Scenario: A question that the file does not name
- **WHEN** Claude Code asks a question, its file says only that something is open, and it runs the hook for
  `PermissionRequest`
- **THEN** the session is `awaiting-permission`: no event of Claude Code says that it is a question

#### Scenario: Nobody can be asked
- **WHEN** `claude -p` runs the hook for `PermissionRequest` and refuses the call by itself, and its file says `busy`
- **THEN** the session is `working`

#### Scenario: A notification that nobody waits for
- **WHEN** Claude Code runs the hook for a `Notification` with the type `idle_prompt` or `auth_success`
- **THEN** no session changes

#### Scenario: A helper asks
- **WHEN** the hook runs for a `PermissionRequest` of a helper of the agent
- **THEN** the session of the helper's chat waits, and there is still one session

#### Scenario: The chat ends its turn while a helper asks
- **WHEN** a session waits for a helper, by the word of a hook or by its file, and Claude Code runs the hook for the
  `Stop` of the chat
- **THEN** the session still waits

### Requirement: The hooks of Claude Code add nothing where they do not run
The status of a session of Claude Code SHALL be the one that its files give whenever no hook event arrives: with no
hook set up, with hooks that a policy blocks, and with no hub reachable from the hook.

#### Scenario: Hooks are blocked
- **WHEN** a managed policy keeps Claude Code from running the hook
- **THEN** every recorded situation of the files gives the status that it gave before this change
