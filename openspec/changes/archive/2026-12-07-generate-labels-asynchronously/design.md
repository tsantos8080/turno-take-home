# Design

## Context

The Laravel controller validates the shipment, calls EasyPost, saves the private file, and creates the history row during one HTTP request. The browser opens that file from the response and reloads page 1. The repository already has a database queue and an automated browser flow for issuance and reprinting.

## Goals / Non-Goals

Keep ownership checks, the existing file route, and native 20-row history pagination. Use the existing database queue for the prototype. Check pending rows on demand through the history endpoint. Cancellation and manual reconciliation screens are outside this change.

## Decisions

1. Extend the existing history row to represent a request. Existing rows default to ready. New rows start pending and may end ready or failed. Allow a missing shipment ID and file path until available. Store validated shipment details encrypted while the worker needs them and clear them on terminal transitions.
2. Put the pending row and the database-queue job in the same database transaction using the same connection. A transaction commits both writes together or rolls both back. Enqueue only the row ID. Configure this queue for transactional insertion before commit on the same connection, and verify that explicitly. Dispatching after commit would let a process crash between saving the request and inserting the job.
3. Save the EasyPost shipment ID before the buy call and atomically record that a purchase was attempted. Allow only one buy call for that history row. Use a bounded worker timeout shorter than the database queue's retry interval. Make ready rows terminal and let the worker failure path mark unresolved pending rows Failed when the job exhausts its attempts.
4. Mark Ready only after the private file has been saved and linked. Mark Failed for provider, timeout, or persistence errors and preserve the shipment reference when available. For an error at or after the buy call, use wording that says the label could not be completed and that purchase may have occurred.
5. Return HTTP 202 after acceptance. Add status and a safe error message to history entries while retaining the paginator's response fields. The browser submits a regular POST. If acceptance is unclear, ask the user to refresh history before submitting again and avoid automatic POST retries. After acceptance it loads page 1. Check status replaces Open label on pending rows. It refreshes the current page immediately and checks again every two seconds for up to ten seconds while the selected entry is pending. Stop when the entry reaches a terminal state, disappears from the page, the window expires, or the user navigates or signs out. Ignore late responses and keep the check read-only. This lets reviewers start the worker when needed and avoids repeated requests from idle browser tabs. The user opens a ready label through the existing preview action.

## Risks / Trade-offs

- A timeout can occur after postage was purchased. Failed describes local issuance, so a provider shipment may still have a purchased label. Keep its reference so an operator can check it before submitting a new request.
- A worker may stop immediately after recording the purchase attempt. The durable marker prevents a redelivered job from repeating a buy whose outcome is unknown.

## Migration Plan

Add compatible columns and preserve all existing ready labels. Deploy the updated API and web client together and start the database worker on the same database with `php artisan queue:work database` from `backend/`. For rollback, pause intake and resolve in-flight purchases before reverting the application. Preserve the added data and provider references until all ambiguous requests are reconciled.

## Future improvements

Recover an ambiguous purchase or interrupted file save by looking up the original shipment at EasyPost and downloading the existing label. Consider a separate review status when the outcome remains uncertain.

Add an owner-scoped idempotency key so the browser can safely repeat a submission after losing the response. Reusing a key with the same shipment details would return the existing request. Reusing it with different shipment details would return HTTP 409.

## References

- [Laravel database queues and transaction behavior](https://laravel.com/docs/13.x/queues)
- [EasyPost shipment purchase and lookup](https://docs.easypost.com/docs/shipments)
