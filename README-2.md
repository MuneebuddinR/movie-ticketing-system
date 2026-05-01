# Movie Ticketing System (Person 1: Auth + Shared Foundation)

This repository now includes Person 1's responsibilities only:
- shared app/database foundation
- client/admin registration
- login/logout
- password hashing
- JWT session handling
- role-based authorization middleware
- role-based navigation + dashboard placeholders

Non-Person-1 features (booking, payments/rewards, scheduling/analytics) are placeholders only.

## Person 3 implementations

- Implemented client payment and reward features: payment method management page, payment CRUD APIs, reward status API, and booking linkage using paymentMethodId.
- Added client-only access and validation for card data (credit_card requires billing address, debit_card must not include one), with ownership checks scoped by client_id.

## Tech Stack

- Node.js + Express
- PostgreSQL (`pg`)
- Server-rendered EJS pages
- `bcrypt` for password hashing
- JWT in HTTP-only cookie for auth session
- `zod` for request validation

## Prerequisites

- Node.js 20+
- PostgreSQL 16+ (or compatible)

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy env template:

```bash
cp .env.example .env
```

3. Create database and apply schema:

```bash
createdb movie_ticketing
psql "$DATABASE_URL" -f movie_ticketing_schema.sql
```

4. (Optional) seed demo users:

```bash
npm run seed:demo
```

5. Start app:

```bash
npm run dev
```

Then open `http://localhost:3000`.

## Required Environment Variables

At minimum set either `DATABASE_URL` **or** all `DB_*` fields:

- `DATABASE_URL` (example: `postgres://postgres:postgres@localhost:5432/movie_ticketing`)
- `DB_HOST`
- `DB_PORT`
- `DB_USER`
- `DB_PASSWORD`
- `DB_NAME`

Auth/security settings:

- `JWT_SECRET` (required in production)
- `JWT_EXPIRES_IN` (default: `8h`)
- `AUTH_COOKIE_NAME` (default: `auth_token`)
- `BCRYPT_SALT_ROUNDS` (default: `12`, allowed `10-15`)

## Auth API Routes

- `POST /auth/register/client`
- `POST /auth/register/admin`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`

### Example payloads

Client registration:

```json
{
  "email": "client@example.com",
  "password": "ClientPass123!",
  "fullName": "Client Name",
  "address": "123 Main St",
  "interests": "action, drama",
  "rewardProgramEnrolled": true
}
```

Admin registration:

```json
{
  "email": "admin@example.com",
  "password": "AdminPass123!"
}
```

Login:

```json
{
  "email": "client@example.com",
  "password": "ClientPass123!"
}
```

## Demo Accounts

After running `npm run seed:demo` (or with custom `DEMO_*` env vars):

- Demo client
  - Email: `demo.client@example.com`
  - Password: `ClientPass123!`
- Demo admin
  - Email: `demo.admin@example.com`
  - Password: `AdminPass123!`

## Person 1 Auth Helpers for Teammates

Auth middleware is in `src/middleware/auth.js`:

- `requireAuth`
- `requireClient`
- `requireAdmin`
- `getCurrentUser`

Route protection examples:

```js
router.get('/client-only', authMiddleware.requireClient, handler);
router.get('/admin-only', authMiddleware.requireAdmin, handler);
router.get('/needs-login', authMiddleware.requireAuth, handler);
```

Pattern for other teammates:

1. Person 2 client routes should use `requireClient`.
2. Person 3 payment/reward routes should use `requireClient`.
3. Person 4 admin routes should use `requireAdmin`.

## Current Placeholder Pages (No feature logic)

- `/movies/search` (Person 2 area)
- `/payments/methods` (Person 3 area)
- `/admin/screenings` (Person 4 area)

## Validation and Security Behavior

- Emails are required and validated.
- Password is required (registration minimum 8 chars).
- Passwords are stored as hashes (`bcrypt`), never plaintext.
- Duplicate emails return `409 Conflict`.
- Invalid login always returns a safe error message.
- Role checks enforce client/admin route boundaries.
- JWT is stored in an HTTP-only cookie.

## Test + Lint

```bash
npm test
npm run lint
```

Tests include:
- client registration
- admin registration
- login success
- login failure
- duplicate email rejection
- unauthenticated user blocked from protected route
- client blocked from admin-only route
