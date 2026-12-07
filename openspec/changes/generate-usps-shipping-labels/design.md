# Design

## Context

This is a new project with a 22:00 BRT delivery deadline. The supplied EasyPost credential has not been verified. Test labels satisfy the brief.

## Goals / Non-Goals

**Goals:** One reproducible path from sign-in to generation, private history, and print.

**Non-Goals:** Rate comparison UI, live postage purchase, and shipment tracking workflows.

## Decisions

- Run Laravel from `backend/` and Next.js (React) from `frontend/`, with one repository and a README at the root.
- Run Next.js at `http://localhost:3000` and Laravel at `http://localhost:8000`. Set `NEXT_PUBLIC_API_URL` in the frontend environment and `APP_URL` and `FRONTEND_URL` in the backend environment. Browser requests go directly to Laravel. Allow the configured frontend origin through CORS with credentials enabled. Send session cookies with requests and initialize Laravel CSRF protection before submitting state-changing requests. Use `localhost` consistently for both services. Laravel owns authentication, authorization, and EasyPost calls.
- Read the EasyPost key from backend environment configuration. Start with the supplied credential and confirm test mode before buying postage. Use an EasyPost test key if the supplied credential is unsuitable.
- Validate both addresses and parcel measurements in Laravel. Use inches and ounces as the form units. Create the EasyPost shipment, select the cheapest USPS rate, and request its label. The automatic rate is an assumption for the prototype.
- Store the owner ID, required EasyPost shipment ID (`shp_…`), and relative label file path in MySQL. Use Laravel’s Storage API with a configurable private disk. Fetch the printable file on the backend and keep it on Laravel’s private local disk, backed by a persistent volume if containerized. Serve it through an owner-checked route. EasyPost lists 180 days for label image retention and 30 days for test-mode objects, so persist the downloaded file when issued. Keep S3 as a deployment option if storage needs to be shared across instances. [EasyPost retention policy](https://support.easypost.com/hc/en-us/articles/360042847591-Data-Retention)
- Seed two local evaluator accounts and document their setup. This covers sign-in and ownership checks without a registration or password recovery flow.

## Risks / Trade-offs

- The supplied credential may be unusable for test labels. Prove a test-mode USPS label before building the full interface.
- EasyPost can issue a label before local persistence succeeds. Keep the provider shipment ID for diagnosis, make history entries available only after the file is stored, and avoid blind retries of the purchase.
