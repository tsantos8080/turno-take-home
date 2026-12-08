# Spec Delta

## Purpose

Allow signed-in users to generate printable domestic USPS labels and retrieve their own labels later.

## ADDED Requirements

### Requirement: Authenticated label access
The application SHALL require valid application credentials to access label features.

#### Scenario: Guest accesses a label route
- **WHEN** a guest requests a creation, history, or file route
- **THEN** the application requires sign-in and returns no label data

### Requirement: Domestic shipping input
The application SHALL accept only US origin and destination addresses and require positive parcel weight and dimensions.

#### Scenario: Invalid input
- **WHEN** either address is outside the US or a parcel measurement is missing or nonpositive
- **THEN** the application identifies the invalid input and does not request a label

### Requirement: Printable USPS label
The application SHALL make all EasyPost calls on the server and provide a printable label issued for a USPS rate.

#### Scenario: Successful generation
- **WHEN** a signed-in user submits valid shipment details and EasyPost issues a USPS label
- **THEN** the user can open and print that label

#### Scenario: Provider error
- **WHEN** EasyPost returns no USPS rate or label generation fails
- **THEN** the user receives an actionable error and no incomplete label appears as available

### Requirement: Persistent private history
The application SHALL retain each generated label under its creator's account and restrict both history and file access to the owner.

#### Scenario: Owner returns later
- **WHEN** the creator signs out and back in
- **THEN** the label remains in history and can be opened and printed again without issuing another label

#### Scenario: Another user tries a direct link
- **WHEN** another signed-in user checks their history and requests the direct label URL
- **THEN** the label is absent from their history and its contents are inaccessible by URL
