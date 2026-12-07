# Proposal

## Why

The current browser request waits for EasyPost to create a shipment, buy postage, and download the label. Moving those steps to a worker lets users continue using the history while issuance runs and gives them a persistent status if the provider response is lost.

## What Changes

- Accept validated requests immediately and show their status in the private, paginated history.
- Let users check pending entries on demand with a short polling window.
- Track issuance as Pending, Ready, or Failed. Keep the provider shipment reference when available so failures can be investigated.
- **BREAKING** `POST /api/labels` returns HTTP 202 and a pending history entry instead of HTTP 201 with an immediately available label. Update the web client and browser test in the same change.

## Capabilities

### New Capabilities

### Modified Capabilities

- `shipping-labels` gains asynchronous issuance, issuance status, and history updates.

## Impact

- Laravel controller, EasyPost service, shipping-label storage, database queue, and worker setup.
- Next.js submission and history, automated feature and browser tests, and local setup instructions.
