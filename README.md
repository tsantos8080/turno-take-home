# USPS Label Desk

A Turno take-home prototype for creating, printing, and reprinting domestic USPS test labels. Each user has a private label history. See [CHALLENGE.md](CHALLENGE.md) for the brief.

![USPS Label Desk sign-in screen with the Test mode badge](docs/images/sign-in.png)

## Quick start

You'll need PHP 8.6 with OpenSSL, mbstring, PDO MySQL, and PDO SQLite, Composer 2, Node.js 24, Docker with Compose, and an EasyPost **test** key. PHP CLI needs `pcntl` to enforce the queue worker's job timeout.

From the repository root, copy the environment templates:

```sh
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

In `backend/.env`, set `DB_PASSWORD` (use alphanumeric characters for the local Compose setup) and `EASYPOST_API_KEY` (test mode). The template provides a public `DEMO_ACCOUNT_PASSWORD` for local demos. If you change it, use at least 12 characters.

**Terminal 1 — MySQL and Laravel**

```sh
docker compose --env-file backend/.env up -d --wait mysql
cd backend
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=127.0.0.1 --port=8000
```

Compose keeps MySQL data in a named volume. If port 3306 is occupied, change `DB_PORT` in `backend/.env` before starting Compose.

**Terminal 2 — Queue worker** (from the repo root)

```sh
cd backend
php artisan queue:work database
```

**Terminal 3 — Next.js** (from the repo root)

```sh
cd frontend
npm ci
npm run dev -- --hostname localhost --port 3000
```

Open [localhost:3000](http://localhost:3000) and sign in as `reviewer.one@example.com` or `reviewer.two@example.com` using `DEMO_ACCOUNT_PASSWORD`. Use `localhost` consistently for both apps so session cookies work across ports. I used two seeded accounts because they cover sign-in and label ownership without a registration flow.

## Try it

The sign-in screen and shipping workspace both show **Test mode**. EasyPost does not purchase real postage in this mode.

Select **Create label**. Use **417 Montgomery St, San Francisco, CA 94104** as the sender and **179 N Harbor Dr, Redondo Beach, CA 90277** as the recipient. Use test names and a package of **8 oz, 8 × 6 × 2 in**. Review the details and generate a test label. In the history, select **Check status** on the pending item. When it is **Ready**, select **Open label**, then **Print label**.

[Watch the asynchronous demo in PR #10](https://github.com/tsantos8080/turno-take-home/pull/10#evidence). It uses simulated EasyPost responses. The [original PDF in PR #2](https://github.com/tsantos8080/turno-take-home/pull/2#demo) came from the earlier browser demo, which used MySQL and the supplied EasyPost test credential against the real API.

## Verification

GitHub Actions runs Laravel tests, Next.js lint and build, and Playwright on PRs to `main` and pushes to `main`. The [CI run for `79e38f0`](https://github.com/tsantos8080/turno-take-home/actions/runs/47953837355) passed all three jobs.

- Backend: run `php artisan test` in `backend/`.
- Frontend: run `npm run lint` and `npm run build` in `frontend/`.
- Browser: with backend and frontend dependencies installed, run `npm ci`, `npx playwright install chromium`, and `npm run test:e2e` in `e2e/`. Playwright starts both apps and uses temporary SQLite storage, a test worker, and simulated EasyPost responses. The scenarios cover the responsive sign-in screen, password visibility, rejected credentials, queued issuance and reprinting, a failed request, and recovery when a submission response is lost. They also verify persistence across sign-ins and label ownership.

## Development approach

I used OpenSpec to keep the business rules and acceptance criteria visible. Turno's vertical-slice approach inspired me to build one complete flow from sign-in through label issuance, private storage, and reprinting. I started with Laravel tests for the business rules and added Playwright for the browser flows.

Laravel owns the session and EasyPost calls. It saves the issuance request and queues the job in one database transaction. The worker picks the cheapest USPS rate and stores the image privately. **Check status** reuses the history endpoint for a short period so the prototype can use the existing setup.

## Limitations and next steps

- The app issues test labels. Address fields are checked for U.S. format.
- Requests stay pending while the worker is stopped. If a purchase response is uncertain, check the history and EasyPost shipment reference before submitting again. Moving the app requires both the database and `backend/storage/app/private`.
- If the session expires while the workspace is open, reload and sign in again.

What I'd do next:

- **Form and browser coverage.** Show field errors when users leave invalid inputs, verify addresses with EasyPost before issuing a label, and wire up the tracking and date filters. Expand Playwright coverage for narrow screens, expired sessions, and network failures during status checks.
- **Issuance and storage.** Move label files to private S3. Scale queue workers horizontally as demand grows. Add API idempotency to prevent duplicate requests, and limit or pause calls when EasyPost is throttled or unavailable.
- **Tracking and notifications.** Use provider webhooks to update shipment tracking and send private WebSocket updates to the browser. Show ready labels in a notification bell and expose status-change webhooks to API clients.
- **Shipping and printing.** Let users compare rates by price and delivery time, find compatible drop-off points, cancel queued requests or request refunds for eligible labels, and print multiple labels in one PDF.
