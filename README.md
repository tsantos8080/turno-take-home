# USPS Label Desk

A Turno take-home prototype for creating, printing, and reprinting domestic USPS test labels. Each user has a private label history. See [CHALLENGE.md](CHALLENGE.md) for the brief.

## Quick start

You need PHP 8.6 with OpenSSL, mbstring, PDO MySQL, and PDO SQLite, Composer 2, Node.js 24, Docker with Compose, and an EasyPost **test** key. MySQL can also run outside Docker if you already have a database and update the backend connection settings.

1. From the repository root, copy the environment templates.

   ```sh
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   ```

   In `backend/.env`, set `DB_PASSWORD` for the new local database, a `DEMO_ACCOUNT_PASSWORD` of at least 12 characters, and `EASYPOST_API_KEY`. Use alphanumeric characters for the local database password to keep shell and Compose parsing straightforward. The frontend environment contains the public Laravel URL.

2. Start MySQL, then install and run Laravel.

   ```sh
   docker compose --env-file backend/.env up -d --wait mysql
   cd backend
   composer install
   php artisan key:generate
   php artisan migrate --seed
   php artisan serve --host=127.0.0.1 --port=8000
   ```

   Compose creates the database and application user shown in the template and persists data in a named volume. If port 3306 is busy, set `DB_PORT` in `backend/.env` before starting MySQL.

3. In a second terminal, start the queue worker that generates labels.

   ```sh
   cd backend
   php artisan queue:work database
   ```

4. In another terminal at the repository root, start Next.js.

   ```sh
   cd frontend
   npm ci
   npm run dev -- --hostname localhost --port 3000
   ```

   Open [localhost:3000](http://localhost:3000). Sign in as `reviewer.one@example.com` or `reviewer.two@example.com` with your `DEMO_ACCOUNT_PASSWORD`. Use `localhost` in both browser URLs and environment files so the session cookies work across ports.

## Try it

Select **Create label** to open the form. Use **417 Montgomery St, San Francisco, CA 94104** as the sender and **179 N Harbor Dr, Redondo Beach, CA 90277** as the recipient. Use test names and a package of **8 oz, 8 × 6 × 2 in**. Review the details and select **Generate test label**. The request appears as **Pending** in the history. Select **Check status** to look for an update. When the label shows **Ready**, select **Open label**, then **Print label** in the preview dialog. To reprint, select **Open label** in the history. Sign in with the second account to see its separate history.

The [demo in PR #2](https://github.com/tsantos8080/turno-take-home/pull/2#demo) shows label generation, reprinting, and a second account being denied access to the same label. It also includes a sample test label.

## Verification

Verified on PHP 8.6, Laravel 13, MySQL 8.4, Node.js 24, and Next.js 16. GitHub Actions runs the Laravel tests, Next.js lint and build, and the browser test on PRs to `main` and pushes to `main`.

- In `backend/`, run `php artisan test`. The tests use in-memory SQLite and simulated EasyPost responses to cover login, validation, rate selection, ownership, and failure handling.
- In `frontend/`, run `npm run lint` and `npm run build`.
- For the end-to-end test, install the backend and frontend dependencies, then run `npm ci`, `npx playwright install chromium`, and `npm run test:e2e` in `e2e/`. It starts both apps on separate test ports and uses temporary SQLite storage and simulated EasyPost responses.
- The original browser demo was checked with MySQL and the supplied EasyPost test credential. It issued a label, rendered it for printing as PDF, reopened it after signing back in, and returned 404 when a second account requested the same file URL.

## Design decisions

- **Next.js and Laravel run separately.** Next.js handles the UI. Laravel owns the session and label permissions and makes every EasyPost call, keeping the provider key on the server.
- **Label generation runs in the background.** Laravel queues the request in MySQL and returns a pending label immediately. A worker selects the cheapest USPS rate and saves the printable label.
- **Reprints use a private local copy.** EasyPost limits image retention. MySQL stores the owner, EasyPost shipment ID, and relative file path. Laravel checks ownership before serving the file.

## Limitations

The prototype issues test labels and uses two seeded accounts. Keep both MySQL and `backend/storage/app/private` when moving the app. If EasyPost issues a label but the connection drops before local storage succeeds, the app does not recover it automatically.

The label form checks required fields and U.S. address format. Confirming that the sender or recipient address is deliverable requires a separate verification.

## What I'd do next

- **Form feedback.** Show an inline error when the user leaves an invalid field, clear it after correction, and keep step-level validation before advancing.
- **Address verification.** Verify U.S. sender and recipient addresses with EasyPost before issuing a label. Show suggested corrections and let the user review them. [EasyPost Address Verification](https://docs.easypost.com/guides/address-verification-guide)
- **Storage.** Move label files to private S3 so multiple backend instances can serve them.
- **Queue scaling and recovery.** Scale workers based on the age of pending requests. Alert on repeated failures and pause calls during EasyPost outages with a circuit breaker. Reuse requests with the same idempotency key and check the saved shipment ID after a timeout before retrying a purchase.
- **Cancellation and refunds.** Let owners cancel queued requests before purchase and request refunds for eligible issued labels. Show the refund outcome reported by EasyPost. [EasyPost refund policy](https://docs.easypost.com/docs/shipments/shipping-refund)
- **Updates and notifications.** Process EasyPost webhooks once per event to update tracking and refunds. Keep shipment tracking separate from label issuance. Send private WebSocket updates to the browser, show ready labels in the notification bell, and expose label state changes to other integrations via webhooks.
- **History, shipping, and printing.** Paginate each user’s label history on the server, newest first. Compare rates by price and estimated delivery, show compatible drop-off points (PUDO), and print multiple issued labels in a single PDF.
