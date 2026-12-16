# Movie Ticketing System

Node.js + Express + EJS + PostgreSQL movie-ticketing application, built as a team project for CS480 (Database Systems). The app supports client/admin authentication, screening search and booking, payment methods, reward tickets, admin catalog management, analytics, and an extra-credit RAG-style movie recommendation feature backed by pgvector.

## Tech Stack

- Node.js + Express 5
- CommonJS modules
- PostgreSQL with `pg`
- EJS server-rendered pages
- `bcrypt` password hashing
- JWT auth stored in an HTTP-only cookie
- `zod` request validation
- Optional pgvector embeddings for recommendations

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy the environment template:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

3. Edit `.env` so `DATABASE_URL` or the `DB_*` variables match your local PostgreSQL login.

4. Create and initialize the database:

```bash
createdb movie_ticketing
psql "$DATABASE_URL" -f movie_ticketing_schema.sql
```

5. Optional: apply the extra-credit pgvector objects explicitly:

```bash
psql "$DATABASE_URL" -f extra_credit_pgvector.sql
```

The app also attempts to create the pgvector extension and embedding tables when embeddings are rebuilt.

6. Optional: seed demo users:

```bash
npm run seed:demo
```

7. Start the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables

At minimum set either `DATABASE_URL` or all `DB_*` fields:

- `DATABASE_URL`
- `DB_HOST`
- `DB_PORT`
- `DB_USER`
- `DB_PASSWORD`
- `DB_NAME`

Auth settings:

- `JWT_SECRET` is required in production.
- `JWT_EXPIRES_IN` defaults to `8h`.
- `AUTH_COOKIE_NAME` defaults to `auth_token`.
- `BCRYPT_SALT_ROUNDS` defaults to `12` and must be between `10` and `15`.

Recommendation settings:

- `EMBEDDING_PROVIDER=demo` uses deterministic local demo embeddings.
- `EMBEDDING_PROVIDER=openai` uses OpenAI embeddings when `OPENAI_API_KEY` is set.
- `OPENAI_API_KEY` must never be committed.
- `OPENAI_EMBEDDING_MODEL` defaults to `text-embedding-3-small`.
- `EMBEDDING_DIMENSIONS` defaults to `384`.

## Demo Accounts

After `npm run seed:demo`:

- Client: `demo.client@example.com` / `ClientPass123!`
- Admin: `demo.admin@example.com` / `AdminPass123!`

The demo client has interests set to `action, drama`, which can be used for recommendation demos after movie embeddings are built.

## Core Feature Checklist

Implemented:

- Client registration and login.
- Admin registration and login.
- Password hashing with bcrypt.
- Unique email enforcement with `CITEXT`.
- JWT login/logout through an HTTP-only cookie.
- Central client/admin route authorization middleware.
- Client screening search by title, metadata, date, and time.
- Search results include movie metadata, theater, remaining seats, price, 3D, and fancy sound.
- Ticket booking with PostgreSQL transaction usage and a trigger that locks the screening row before capacity checks.
- Registered-client purchases require an owned payment method.
- Payment method CRUD scoped to the logged-in client.
- Credit cards require billing address; debit cards must not include one.
- Reward-ticket accounting based on paid tickets, with used reward tickets subtracted from availability.
- Admin movie, theater, and screening CRUD.
- Theater overlap prevention with a GiST exclusion constraint plus app-level friendly conflict checks.
- Opening-hours enforcement and default opening-hour rows for fresh databases.
- Admin screening list includes sold and remaining capacity.
- Admin movie analytics include revenue and average occupancy.
- Schema support for movies, alternate languages, persons, actors, directors, writers, producers, actor character names, awards, and roles across movies.
- Ticket price calculation follows the required rules: $15 base, +$5 3D, +$3 fancy sound, +$3 major studio, 20% discount after 2 months, 40% discount after 2 years. The 2-year discount overrides the 2-month discount.

Partially implemented or needs manual verification:

- Payment data is demo-grade only and stores card numbers in the project database. Do not use real card numbers.
- Admin CRUD covers core movie/theater/screening entities, but person/role/award management is schema-level only and currently not exposed in the UI.
- Manual browser verification is still recommended for the full UI flow after applying the schema to a local database.

## Extra Credit: RAG Recommendations

The recommendation feature embeds movie metadata and compares it with the logged-in client’s saved movie-interest description. It returns the top three closest movies in embedding space.

Client routes:

- `GET /recommendations` renders the recommendations page.
- `GET /client/recommendations` returns the top 3 recommendations for the logged-in client.

Admin/dev rebuild options:

- `POST /admin/recommendations/rebuild-embeddings` rebuilds movie embeddings and is admin-only.
- `npm run rebuild:embeddings` rebuilds embeddings from the command line.

Movie embedding text includes title, original language, alternate languages, studio flag, release date, length, directors, actors and character names, writers, producers, and awards.

### pgvector Setup

Install pgvector in PostgreSQL before using the feature. Then either run:

```bash
psql "$DATABASE_URL" -f extra_credit_pgvector.sql
```

or let the rebuild route/script create the extension and tables.

If your database does not have pgvector installed, the rebuild and recommendation endpoints return a safe setup error instead of exposing internal exception details.

### Embedding Provider Setup

For a no-secret demo, keep:

```bash
EMBEDDING_PROVIDER=demo
EMBEDDING_DIMENSIONS=384
```

This local fallback is deterministic and useful for demonstrations, but it is not production-quality RAG.

To use OpenAI embeddings, set:

```bash
EMBEDDING_PROVIDER=openai
OPENAI_API_KEY=your_api_key_here
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIMENSIONS=384
```

Never commit `.env` or API keys.

### Recommendation Demo Steps

1. Apply `movie_ticketing_schema.sql`.
2. Ensure pgvector is installed and apply `extra_credit_pgvector.sql`, or let the rebuild command create the objects.
3. Add movies and metadata through SQL or the admin UI. Richer metadata gives better recommendations.
4. Register or seed a client with non-empty interests.
5. Rebuild embeddings with `npm run rebuild:embeddings` or `POST /admin/recommendations/rebuild-embeddings` as an admin.
6. Log in as the client and open `/recommendations`.

## API Summary

Auth:

- `POST /auth/register/client`
- `POST /auth/register/admin`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`

Client:

- `GET /client/screenings/search`
- `GET /client/screenings/:id`
- `POST /client/tickets/book`
- `GET /client/payments`
- `POST /client/payments`
- `PUT /client/payments/:id`
- `DELETE /client/payments/:id`
- `GET /client/rewards/status`
- `GET /client/recommendations`

Admin:

- `GET /admin/movies`
- `POST /admin/movies`
- `PUT /admin/movies/:id`
- `DELETE /admin/movies/:id`
- `GET /admin/theaters`
- `POST /admin/theaters`
- `PUT /admin/theaters/:id`
- `DELETE /admin/theaters/:id`
- `GET /admin/screenings`
- `POST /admin/screenings`
- `PUT /admin/screenings/:id`
- `DELETE /admin/screenings/:id`
- `GET /admin/analytics/movies`
- `POST /admin/recommendations/rebuild-embeddings`

## Test and Lint

```bash
npm test
npm run lint
```

Tests cover auth, role protection, payment/reward endpoints, screening search, booking validation, recommendation client auth, top-3 recommendation route behavior, and admin-only embedding rebuild protection.

## Repository Hygiene

- `.gitignore` includes `.env` and `node_modules/`.
- Do not commit `.env` or API keys.
- Do not edit files inside `node_modules`.
- If `node_modules` is tracked in git, remove it from the index without deleting local dependencies:

```bash
git rm -r --cached node_modules
```

## Known Limitations

- The local demo embedding fallback is deterministic and secret-free, but not semantically strong enough for production recommendations.
- The recommendation SQL file uses `vector(384)` to match the default `EMBEDDING_DIMENSIONS`. If you change dimensions after tables exist, recreate the embedding tables or use a fresh database.
- Person, role, and award data are supported by the schema but do not yet have admin UI forms.
- Payment card handling is for classroom/demo use only and should not be used with real card numbers.
- The optional scheduling-with-occupancy-prediction extra credit is not implemented; RAG recommendations are the completed extra-credit feature.
