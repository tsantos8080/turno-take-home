# Spec Delta

## ADDED Requirements

### Requirement: Asynchronous label requests

The application SHALL acknowledge a valid, durably queued request with HTTP 202 and a private history entry.

#### Scenario: Submit while the worker is stopped
- **WHEN** a signed-in user submits a valid request while the worker is stopped
- **THEN** the user sees a pending entry and can continue using the workspace
- **AND** the request can be processed once the worker starts

#### Scenario: The submission response is lost
- **WHEN** the browser cannot confirm whether the server accepted the submission
- **THEN** the app prompts the user to refresh the history and look for the request before submitting again
- **AND** the app performs no automatic resubmission

## MODIFIED Requirements

### Requirement: Printable USPS label

The application SHALL make all EasyPost calls on the server and provide a printable label issued for a USPS rate. Only a successfully saved label SHALL be available for preview or printing.

#### Scenario: Successful generation
- **WHEN** a signed-in user submits valid shipment details and EasyPost issues a USPS label that the application saves
- **THEN** the history shows the label is ready and the user can open and print it

#### Scenario: Provider error
- **WHEN** generation fails, times out, or the worker cannot save the printable label
- **THEN** the history shows Failed with an actionable message and provides no printable file
- **AND** the provider shipment reference is retained when available

#### Scenario: The same job is delivered again
- **WHEN** the same accepted request is processed again after the purchase attempt was recorded
- **THEN** processing does not repeat that purchase or downgrade a ready label

### Requirement: Label history navigation

The web app SHALL open history on page 1 after sign-in or session restoration, offer Previous and Next navigation when another page is available, and show Check status for pending entries. A check SHALL fetch the current status immediately and retry for a limited time while the entry is pending.

#### Scenario: Navigate and open an older label
- **WHEN** a user switches to another page and opens one of its labels
- **THEN** the history shows the selected page and the selected label opens for preview and printing

#### Scenario: Navigation request fails
- **WHEN** a page request fails after history has loaded
- **THEN** the last successfully loaded page stays visible and the app shows an error so the user can retry

#### Scenario: Issue a new label from an older page
- **WHEN** a user submits a valid new label request while viewing an older page
- **THEN** the app returns to page 1 and shows the accepted entry under normal sequential use

#### Scenario: A pending entry becomes ready
- **WHEN** a user selects Check status and the request becomes ready during that check
- **THEN** the app updates the entry on the current page and replaces Check status with Open label

#### Scenario: The worker is still stopped
- **WHEN** a status check reaches its time limit while the entry is still pending
- **THEN** the app stops refreshing and lets the user check again without enqueueing or purchasing another label
