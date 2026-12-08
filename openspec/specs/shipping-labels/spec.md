# shipping-labels Specification

## Purpose

Allow signed-in users to generate printable domestic USPS labels and retrieve their own labels later.

## Requirements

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

### Requirement: Persistent private history
The application SHALL retain each generated label under its creator's account and restrict both history and file access to the owner.

#### Scenario: Owner returns later
- **WHEN** the creator signs out and back in
- **THEN** the label remains in history and can be opened and printed again without issuing another label

#### Scenario: Another user tries a direct link
- **WHEN** another signed-in user checks their history and requests the direct label URL
- **THEN** the label is absent from their history and its contents are inaccessible by URL

### Requirement: Paginated private label history

The history endpoint SHALL return up to 20 labels owned by the signed-in user per page, newest first by descending label ID. The response SHALL include the rows in `data`, the page number in `current_page`, and navigation URLs in `prev_page_url` and `next_page_url`, with null when the corresponding page is unavailable.

#### Scenario: Browse multiple pages

- **WHEN** a signed-in user with 21 labels requests history without a page number, then requests page 2
- **THEN** the first response contains the 20 newest labels and the second response contains the remaining label
- **AND** Next is available on page 1 and unavailable on page 2
- **AND** labels belonging to other users are excluded from both rows and navigation metadata

#### Scenario: Empty history

- **WHEN** a signed-in user without labels requests their history
- **THEN** page 1 has no rows and Next is unavailable

#### Scenario: Invalid page number

- **WHEN** the page parameter is zero, negative, or not an integer
- **THEN** the endpoint returns page 1

#### Scenario: Page beyond available results

- **WHEN** the user requests a positive page number beyond the available results
- **THEN** the endpoint returns the requested page number with an empty list and Next unavailable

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
