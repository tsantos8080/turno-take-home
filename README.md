# USPS Label Desk

A Turno take-home prototype. Sign in, create a domestic USPS test label, and reprint it from your private history. The Next.js interface calls Laravel, which handles authentication, label generation, and storage. See [CHALLENGE.md](CHALLENGE.md) for the brief.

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

3. In a second terminal at the repository root, start Next.js.

   ```sh
   cd frontend
   npm ci
   npm run dev -- --hostname localhost --port 3000
   ```

   Open [localhost:3000](http://localhost:3000). Sign in as `reviewer.one@example.com` or `reviewer.two@example.com` with your `DEMO_ACCOUNT_PASSWORD`. Use `localhost` in both browser URLs and environment files so the session cookies work across ports.

## Try it

Use **417 Montgomery St, San Francisco, CA 94104** as the sender and **179 N Harbor Dr, Redondo Beach, CA 90277** as the recipient. Use test names and a package of **8 oz, 8 × 6 × 2 in**. Select **Generate test label**, then **Print label**. To reprint, sign out, sign back in, and select **Open label** in the history. Sign in with the second account to see its separate history.

## Verification

Verified with PHP 8.6, Laravel 13, MySQL 8.4, Node.js 24, and Next.js 16.

- In `backend/`, run `php artisan test`. The tests use SQLite in memory and simulated EasyPost responses. They cover login, input validation, cheapest USPS rate selection, label ownership, invalid or missing USPS rates, failed label downloads, storage cleanup after a database error, and blocking live purchases.
- In `frontend/`, run `npm run lint` and `npm run build`.
- The browser flow was checked with MySQL and the supplied EasyPost test credential. It issued a label, rendered it for printing as PDF, reopened it after signing back in, and returned 404 when a second account requested the same file URL.

## Assumptions

Laravel selects the cheapest USPS rate and requires a test-mode shipment before requesting a label. MySQL records the owner, required EasyPost shipment ID, and relative file path. Laravel downloads the label to its private storage disk because EasyPost limits image retention. Keep both MySQL and `backend/storage/app/private` when moving or backing up the prototype.

Two locally seeded accounts are sufficient for evaluation.

## What I'd do next

- **CI and storage.** Run Laravel tests, Next.js lint, and the production build on PRs and pushes to `main`. Move label files to private S3 so multiple backend instances can serve them.
- **Async issuance and recovery.** Use a shared queue and scale workers based on the age of pending requests. Alert on repeated failures and pause calls during EasyPost outages with a circuit breaker. Reuse requests with the same idempotency key and check the saved shipment ID after a timeout before retrying a purchase.
- **Cancellation and refunds.** Let owners cancel queued requests before purchase and request refunds for eligible issued labels. Show the refund outcome reported by EasyPost. [EasyPost refund policy](https://docs.easypost.com/docs/shipments/shipping-refund)
- **Updates and notifications.** Process EasyPost webhooks once per event to update tracking and refunds. Keep shipment tracking separate from label issuance. Send private WebSocket updates to the browser, show ready labels in the notification bell, and expose label state changes to other integrations via webhooks.
- **Shipping and printing options.** Compare rates by price and estimated delivery, show compatible drop-off points (PUDO), and print multiple issued labels in a single PDF.
