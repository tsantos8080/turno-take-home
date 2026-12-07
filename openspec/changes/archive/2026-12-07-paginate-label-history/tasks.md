# Tasks

## 1. History endpoint

- [x] 1.1 Use `simplePaginate(20)` for the authenticated user's history in `ShippingLabelController::index`. Update `ShippingLabelsTest` to verify the native paginator JSON and navigation URLs, exact descending order across a 20-row boundary, owner isolation in rows and metadata, empty history, page 1 fallback for `page=0`, and an empty result for a page beyond the available rows. Verify the history query does not issue `COUNT(*)`. Run `php artisan test --filter=ShippingLabelsTest` from `backend`.

## 2. History interface

- [x] 2.1 Update `frontend/app/page.tsx` to load page 1 after sign-in and session restoration, read `data` and `current_page` and drive Previous and Next with `prev_page_url` and `next_page_url`, and clear history on logout. Verify both boundaries and a failed navigation request with a seeded history of 21 labels.
- [x] 2.2 Reload page 1 after successful issuance and keep the issued-label preview available if history refresh fails. In the browser, issue a label from page 2 and verify that the preview opens and the new label leads page 1. Verify that an older label can still be opened and printed. Run the frontend lint and build commands.
