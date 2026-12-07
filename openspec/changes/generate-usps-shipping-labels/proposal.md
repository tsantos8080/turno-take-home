# Proposal

## Why

The Turno take-home needs a prototype that lets a user generate, retain, and reprint domestic USPS shipping labels.

## What Changes

- Provide sign-in and a form for US origin and destination addresses, parcel weight, and dimensions.
- Generate a printable USPS label through EasyPost from Laravel. Use test mode for the prototype.
- Persist generated labels and let each user view and print their own label history.
- Deliver a public GitHub repository or ZIP by 22:00 BRT with a 1–2 page README covering setup, assumptions, and next steps.

## Capabilities

### New Capabilities

- `shipping-labels` — Authenticated generation, private history, and printing of domestic USPS labels.

### Modified Capabilities

## Impact

One repository with a Laravel/PHP service on the latest stable stack in `backend/` and a Next.js (React) application in `frontend/`. Laravel owns MySQL persistence, private file storage, and the EasyPost integration.
