# Sweety – Blood Glucose Tracker

Sweety is a small, personal glucose tracker. Patients can record up to four mg/dl readings per day and review daily, month-to-date, and previous-month reports.

## Stack and decisions

- **React + Vite** for the browser app, with a **Node.js + Express** API and **PostgreSQL** storage. The brief says “MERN + PostgreSQL”; MERN conventionally uses MongoDB, so this project uses the explicitly requested PostgreSQL database (the resulting stack is commonly called PERN).
- **JWT bearer tokens** authenticate API requests. The browser keeps the token in `localStorage` for this small assignment app; protected API routes verify it and associate every reading query with the authenticated user.
- **bcrypt** hashes passwords. Plain-text passwords are never stored.
- Dates are calendar dates (`YYYY-MM-DD`) interpreted in the user's local browser calendar. The API rejects future dates according to the server's local date.
- Reports use the selected date for daily and month-to-date periods, and the entire preceding calendar month for the monthly report.
- Redis, charts, Docker and doctor accounts are out of scope until the required features are complete.

## Requirements

- Node.js 20 or newer and npm
- PostgreSQL 14 or newer

## Database setup

1. Start PostgreSQL and create a database named `sweety` (owner `postgres` is fine for local development).
2. Copy `server/.env.example` to `server/.env` and set `DATABASE_URL` to your local PostgreSQL connection string.
3. Set `JWT_SECRET` to a long random value. For example, in PowerShell run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and copy the result into `server/.env`.
4. Copy `client/.env.example` to `client/.env` if you need to set a non-default API URL. Leave `VITE_API_URL` empty for local development.

The root `.env.example` lists every variable used by both applications. Never commit real `.env` files or secrets.

The API creates its tables on startup. To load demo data, run `npm run seed -w server`. This creates or refreshes the demo account `demo@sweety.local` with password `SweetyDemo2026!`, three readings for today, and three readings from the previous month. The credentials are for local demonstration only.

## Install and run

From the project root, install dependencies:

```sh
npm install
```

Run both applications together:

```sh
npm run dev
```

Or run the server and client separately in two terminals:

```sh
npm run dev -w server
npm run dev -w client
```

The API listens on port 4000 and Vite serves the UI on port 5173. Open `http://localhost:5173`, create an account, or use the seeded demo account.

## Tests and build

Run the server validation, report-boundary, and reading-lifecycle API tests (the lifecycle test uses an isolated in-memory pool and does not change your PostgreSQL data):

```sh
npm test
```

Build the production frontend bundle:

```sh
npm run build
```

The Vite development proxy defaults API requests to `http://localhost:4000`.

## Features

- Signup and login with hashed passwords and JWT-protected routes.
- Create, view, edit, and delete readings for Morning (fasting), After breakfast, After lunch, and After dinner.
- Validation for required values, integer values from 40 to 600 mg/dl, duplicate daily slots, four readings per day, and future dates.
- Daily, month-to-date, and previous-month reports with high, low, average (1 decimal), and count. The daily report also lists slot details.
- Data ownership is enforced in API queries, so a user cannot access another user's readings by changing an ID.
- Bonus: `GET /api/readings` supports `?page=1&limit=20` (maximum limit 100) and returns pagination metadata.

## API overview

- `POST /api/auth/register` and `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/readings?date=YYYY-MM-DD`, `POST /api/readings`
- `PUT /api/readings/:id`, `DELETE /api/readings/:id`
- `GET /api/reports?date=YYYY-MM-DD`
- `GET /api/health`

Protected routes require `Authorization: Bearer <token>`. API errors include a human-readable `error` field.

## Screenshots

These screenshots were captured from the running app using the seeded demo account. The dashboard images show the daily report and entry form, plus the month-to-date and previous-month summaries.

![Sweety dashboard and daily report](docs/screenshots/dashboard-top.png)

![Sweety month-to-date and previous-month reports](docs/screenshots/dashboard-reports.png)

The sign-in and account creation screens are included as well:

![Sweety sign-in screen](docs/screenshots/sign-in.png)

![Sweety account creation screen](docs/screenshots/sign-up.png)

Start PostgreSQL and seed the database to explore the authenticated dashboard and reports locally.

## Notes

- Readings use calendar dates and one of four fixed time slots; there is no separate time-of-day field.
- Dates are rejected if they are in the future according to the API server's local date.
- JWTs expire after seven days and are stored in browser local storage for this assignment.
- Given more time, I would add database migrations, stronger automated API/integration tests, pagination controls in the UI, and secure cookie-based authentication for production.

## Known limitations

- For a production deployment, serve the app over HTTPS, use secure cookie-based token storage or a carefully managed refresh-token flow, add rate limiting and email verification, and configure database backups and migrations.
- The development setup expects PostgreSQL to be installed and running separately; Docker is an optional bonus task and is not included.

## Portfolio demo branch (post-submission improvements)

The original submitted assignment remains available in Git history at commit `e669539`. This portfolio update adds a custom date-range report (up to 366 inclusive days) with highest, lowest, average, count and matching readings; improved date/edit form state, offline fonts, keyboard focus, and retryable report errors. The range endpoint is `GET /api/reports/range?start=YYYY-MM-DD&end=YYYY-MM-DD`, requires JWT, and limits data to the requesting user. A report must be refreshed after edits to reflect changes; it never silently presents outdated range statistics as current.

### 3-minute walkthrough

1. Explain the problem: this is a personal log for keeping glucose readings organized, not a diagnostic or treatment tool.
2. Use the synthetic demo account (see seed instructions above). Explain how a newly registered account is separate.
3. Add a reading in a free slot; try the same slot again to show the API's duplicate check. Edit/delete the synthetic entry and verify the report updates.
4. Open the monthly reports and select dates in the custom range report, showing that high, low and average describe entered data only.
5. Describe the flow: React form -> Express API -> validation/auth -> PostgreSQL -> JSON response -> updated UI. Explain why backend validation still matters even with HTML input bounds.
6. Explain limitations: the project is a learning/demo application; JWT is kept in localStorage and production would need safer authentication, rate limiting, migrations/backups and privacy review. It is not a production healthcare system.
7. Describe your contribution honestly, including AI assistance and the code/tests you personally understand or verify; avoid claiming unsupervised authorship.

The server suite includes an isolated in-memory pool: it checks reading CRUD, duplicate and invalid values, date boundaries and cross-user access. These tests do not establish production PostgreSQL concurrency behavior.

A possible truthful résumé bullet once you personally run/review this branch:

> Built and tested an AI-assisted PERN glucose tracking demo featuring authenticated CRUD, server-side validation, user-scoped data access, daily/monthly/custom range reports, and automated API regression tests.

### Verification evidence for this branch

- `npm test`: 8 passing test cases; no failures.
- `npm run build`: production Vite bundle succeeds.
- Isolated PostgreSQL 19 pre-release test cluster, **not a production service**: real HTTP smoke checks passed registration, login, account identity, reading create/edit/delete, duplicate and out-of-range rejection, cross-account update/delete/read isolation, report/date validation, and pagination.
- Headless Chromium + real application + same isolated database type: login, create/edit/delete, custom-range report, session persistence on reload, logout, isolated registration, empty report and mobile width were checked successfully, with no uncaught JavaScript errors.
- For repeat testing, use a **fresh disposable PostgreSQL database only**. Start the API and Vite, seed once, and run `python docs/verification/api_smoke.py` or `python docs/verification/browser_smoke.py` separately against a newly seeded database. The latter needs Python Playwright and Chromium (install locally, or set `CHROMIUM_EXECUTABLE`).
- New screenshots show synthetic data only: [custom range](docs/screenshots/portfolio-custom-range.png), [empty mobile](docs/screenshots/portfolio-empty-mobile.png). No public deployment was made.

## Hosted synthetic portfolio demo

The separate hosted demo branch runs the real Vite UI and Express API against a dedicated PostgreSQL database. The hosted `app.mjs` exports Express for Vercel and rejects startup without `DEMO_MODE=true`, an isolated `DATABASE_URL`, and a strong unique `JWT_SECRET`. Never use an existing medical or production database.
Run `npm run build:demo` to build static demo assets into `public`. Normal `npm run dev` continues to use the regular local login/register workflow.

Demo visitors do not provide names, passwords or email addresses. A server-created synthetic account starts with one fictional reading, receives a 24-hour token, and uses the existing user-scoped CRUD and report routes. The hosted demo disables normal login/register. Up to 150 active demo sessions and 60 readings per session are allowed; expired synthetic accounts are removed on later session creation. Do not enter real biometric or health data. This is not a healthcare service or production-security certification.
