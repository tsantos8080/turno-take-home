# Spec Delta

## Purpose

Allow signed-in users to generate printable domestic USPS labels and browse and reopen their own labels.

## ADDED Requirements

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

The web app SHALL open history on page 1 after sign-in or session restoration and offer Previous and Next navigation when another page is available.

#### Scenario: Navigate and open an older label

- **WHEN** a user switches to another page and opens one of its labels
- **THEN** the history shows the selected page and the selected label opens for preview and printing

#### Scenario: Navigation request fails

- **WHEN** a page request fails after history has loaded
- **THEN** the last successfully loaded page stays visible and the app shows an error so the user can retry

#### Scenario: Issue a new label from an older page

- **WHEN** a user successfully creates a label while viewing an older page
- **THEN** the app opens the new label for preview and reloads the first page from the server with the new label at the top under normal sequential use
