# Design

## Context

The history action in `backend/app/Http/Controllers/ShippingLabelController.php` filters by user, sorts by descending label ID, and fetches all rows. The workspace in `frontend/app/page.tsx` loads the full array on sign-in and session restoration and prepends a row after issuance.

## Goals / Non-Goals

- Keep the first request bounded and preserve the current ordering and owner filter.
- Keep the prototype's existing issuance and printing flows outside the pagination refactor.

## Decisions

- Use Laravel's `simplePaginate(20, $columns)` on the owner-filtered query and let Laravel resolve the `page` parameter. It fetches up to 21 rows to detect a next page in the same query, then returns at most 20. Serialize the paginator directly and keep the private cache header. Render rows from `data` and the page number from `current_page`. Use `prev_page_url` and `next_page_url` for navigation and disable the corresponding control when the URL is null. Preserve the existing API base URL and credentials when requesting the page indicated by each link.
- Store rows and page metadata together in the client so a failed request leaves a consistent view. Reuse the same loader for authentication, navigation, and refresh. Clear the page on logout and disable navigation while a request is in flight.
- Open the issued label using the creation response and reload page 1 from the server. Keep the preview and surface a history error if the refresh fails, so the user can recover without submitting another issuance request.

## Risks / Trade-offs

- If the user has 21 labels, opens page 2, then issues a label in another tab, a row can move from page 1 to page 2. Numbered pages reflect current data on each request. Reloading page 1 resets the view to recent labels.
- Update the backend and frontend together because the history response changes from an array to an object.

## Migration Plan

Deploy and roll back the backend and frontend together. The existing labels and database schema support this change.
