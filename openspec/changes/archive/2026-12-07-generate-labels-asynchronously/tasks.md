# Tasks

## 1. Accept and track requests

- [x] 1.1 Extend shipping labels with compatible request fields and lifecycle status. Verify old rows remain printable and that pending and failed rows are visible only to their owner. Run Laravel feature tests for history pagination, direct file access, and migration compatibility.
- [x] 1.2 Validate and atomically persist each pending request and its database-queue job before responding with HTTP 202. Verify invalid input, a stopped worker, and rollback when enqueueing fails. Assert that accepting a request makes no EasyPost call.

## 2. Issue labels and track failures

- [x] 2.1 Split EasyPost operations and implement the worker's durable purchase claim, private file save, and ready transition. With provider fixtures, verify no duplicate purchase on job replay or overlapping claims and continued rejection of production shipments and invalid downloads.
- [x] 2.2 Mark timeouts, provider errors, and persistence failures as Failed. Verify no printable file is exposed, the shipment reference is retained when available, and a redelivered job cannot buy again or downgrade a ready label.

## 3. Show progress in the workspace

- [x] 3.1 Update submission for HTTP 202. Verify that a lost POST response prompts the user to refresh history without sending another POST. Show statuses and actionable feedback in the existing history. Add Check status with an immediate refresh and a bounded polling window. Verify that polling requires a click, stops after the window expires, and ignores stale refreshes after navigation or logout. Run frontend lint and build.
- [x] 3.2 Update the existing browser test to start the local database worker and use simulated EasyPost responses. Verify that a request is visible as pending before the worker starts, remains pending after a check times out with the worker stopped, becomes ready on a subsequent check without a page reload, opens for printing, survives sign-out, and stays private to its owner.

## Workflow follow-up

- In the PR's Design decisions section, explain that Check status starts bounded polling on demand so reviewers can demonstrate the queue with a local worker that runs only when needed, without idle browser tabs continuously polling. Document provider-side recovery and the idempotency key as future improvements.
