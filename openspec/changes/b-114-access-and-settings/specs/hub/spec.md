# Spec Delta

## ADDED Requirements

### Requirement: The hub remembers its devices without their credentials
The hub SHALL keep the devices that it issued a lasting credential to in the file `devices.json` in its state folder,
and SHALL know them again after a restart, an update and a rollback. Neither that file nor any other file of the hub
SHALL hold a credential or a one-time code: of a credential the hub keeps a digest. The installed hub and the hub of a
checkout SHALL each have their own devices, and a credential of one SHALL NOT work for the other.

#### Scenario: After a restart
- **WHEN** a browser has signed in, and the hub is stopped and started
- **THEN** a request with the credential of that browser is answered as the same device

#### Scenario: Reading the file
- **WHEN** somebody reads every file in the state folder after a browser has signed in
- **THEN** neither the credential nor the code is in any of them

#### Scenario: The other hub
- **WHEN** a credential of the installed hub is sent to the hub of a checkout
- **THEN** the answer is 401

### Requirement: No device is lost while another one is saved
A change of `devices.json` SHALL be whole or not there at all, also when the hub crashes meanwhile and when the disk is
full. The devices from before SHALL stay known.

#### Scenario: A crash while a device is saved
- **WHEN** the hub is killed after it has written the new list, and before that took the place of the old one
- **THEN** the next hub knows every device from before, and what was left over does no harm

#### Scenario: Another program has the file for a moment
- **WHEN** a scanner has `devices.json` open while the hub reads or replaces it, which Windows refuses then
- **THEN** the hub tries again for a second or two, and no device is lost

### Requirement: Versions share the file of devices
A hub SHALL keep in `devices.json` what it does not know: a field, a kind of client, a scope. A scope that it does not
know SHALL allow nothing. A credential that one version issued SHALL work with every other version that reads the same
file.

#### Scenario: Back to an older version
- **WHEN** a newer hub has written a field and a scope that an older hub does not know, and the older hub adds a device
- **THEN** the field and the scope are still in the file, and the newer hub finds them again

### Requirement: A file of devices that cannot be read does not stop the hub
When `devices.json` cannot be read, the hub SHALL start without devices, SHALL keep that file under another name, and
SHALL say so in its log. Every client then has to get a new credential.

#### Scenario: A file that was cut off
- **WHEN** `devices.json` ends in the middle and the hub is started
- **THEN** the hub runs, the old file is kept next to the new one, and a credential from before is answered with 401

### Requirement: The local channel hands out the first credential
Over the channel that only the user's own account can use, the hub SHALL hand out the credential of `mctl` and a
one-time code for a browser, and SHALL hand out neither in any other way. The credential of `mctl` SHALL be valid until
that hub stops and SHALL be in no file. A hub that starts or stops SHALL hand out neither. A hub that does not know these
commands SHALL answer as for any unknown command.

#### Scenario: mctl asks
- **WHEN** `mctl` asks a running hub for its credential, and sends a request with it
- **THEN** the request is answered as the device of the command line

#### Scenario: After a restart of the hub
- **WHEN** the hub is stopped and started, and a request carries the credential that `mctl` got before
- **THEN** the answer is 401, and `mctl` gets a new one by asking again

#### Scenario: Another user
- **WHEN** another user of the machine, who is no administrator, asks the channel for a credential or a code
- **THEN** that user gets neither
