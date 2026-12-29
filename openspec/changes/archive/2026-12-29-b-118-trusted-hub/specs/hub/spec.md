## ADDED Requirements

### Requirement: The hub proves itself on the local channel
At each start a hub SHALL make a new random proof, SHALL keep it in its record `hub.json` in the state folder from
before it can be asked until it has stopped, and SHALL send it with every answer on the local channel, also with a
refusal. On Linux only the user SHALL be able to read the record.

#### Scenario: Two starts
- **WHEN** a hub is started, stopped and started again
- **THEN** the record has a proof each time, and the second one is another

#### Scenario: A refusal
- **WHEN** a client sends a command that the hub does not know, or asks for a credential while the hub starts
- **THEN** the refusal carries the proof of the record

### Requirement: The proof is nowhere else
The proof SHALL be in no log, in no answer of the HTTP API and in no output of a command, and no client SHALL send it to
the hub. It opens nothing: who knows it can only pass for that one hub.

#### Scenario: Not anywhere else
- **WHEN** a hub has run, answered its health and was asked by `mctl hub status`
- **THEN** the proof is neither in its log, nor in the answer of the health, nor in what the command printed

### Requirement: The record belongs to the hub that runs
A hub that finds its record gone or changed while it runs SHALL write it again. When it cannot, it SHALL go on and say so
in its log once, until the record is there again. A hub that does not become the hub of its state folder SHALL leave no
record of itself.

#### Scenario: The record is deleted while the hub runs
- **WHEN** somebody deletes `hub.json` of a running hub and then runs `mctl hub status`
- **THEN** the command shows the hub as running, and the record is there again with the same proof

#### Scenario: The channel is taken
- **WHEN** another program has the channel of a state folder and a hub is started there
- **THEN** that hub ends, and no record of it is left
