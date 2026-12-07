# Proposal

## Why

The shipping label history retrieves every label owned by the signed-in user. As the history grows, each visit transfers and renders more rows even when the user only needs recent labels.

## What Changes

- Paginate the signed-in user's label history on the server using 20 labels per page, newest first, using Laravel's simple pagination to avoid a total-count query.
- Add Previous and Next controls and a page indicator. Return to the first page after successful label creation.
- **BREAKING** The history endpoint returns Laravel's native simple paginator JSON object, including the page rows, current page number, and navigation URLs. Update the web client in the same change.

## Capabilities

### New Capabilities

- Add the pagination requirement to `shipping-labels`, the capability defined by the completed USPS label change and pending archival.

### Modified Capabilities

## Impact

- Laravel history endpoint and feature tests.
- Next.js history loading, navigation, and refresh after label creation.
