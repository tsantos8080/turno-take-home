# Tasks

## 1. Prove the EasyPost integration

- [ ] 1.1 Use the supplied credential through local backend configuration, confirm test mode, and generate and open one printable USPS test label. Use an EasyPost test key if needed.
- [ ] 1.2 Set up the latest stable Laravel/PHP stack in `backend/` and Next.js in `frontend/`. Verify both services start, migrations run against MySQL, and the Next.js build succeeds. Document the startup commands, localhost ports, and URL variables in each service’s environment example.

## 2. Build and verify the label flow

- [ ] 2.1 Implement Laravel session sign-in from the Next.js origin and seed two evaluator accounts. Verify credentialed requests between localhost ports, valid and invalid sign-in, CSRF protection, and guest access restrictions through the browser. Document how to create the evaluator accounts.
- [ ] 2.2 Build the form in Next.js and validate its input in Laravel. Verify non-US addresses and invalid parcel measurements are rejected before EasyPost is called.
- [ ] 2.3 Connect server-side shipment creation and purchase of the cheapest USPS rate. Verify the happy path with a test label and verify the error shown when USPS is unavailable or generation fails.
- [ ] 2.4 Persist the owner ID, required EasyPost shipment ID, and relative file path in MySQL. Verify the shipment ID matches the successful response. Save the printable file through Laravel’s configurable private Storage disk. Verify the owner can reprint after signing back in and a second signed-in account cannot list or open that label, including via the direct URL.

## 3. Deliver by 22:00 BRT

- [ ] 3.1 Finish the English 1–2 page README with quick start for both services, MySQL setup, test key configuration, assumptions, known limitations, and next steps. Verify the instructions from a clean setup and record actual test and build results.
- [ ] 3.2 Prepare a ZIP or public GitHub repository. Inspect the deliverable for secrets and confirm the reviewer can access it before 22:00 BRT.
