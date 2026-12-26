# FlickSeat

**Tagline:** *Your seat. Your story.*

FlickSeat is an editorial full-stack Movie Reservation System combining an independent cinema React + TypeScript storefront with a Java 21 / Spring Boot / PostgreSQL backend. Designed with tactile paper geometry, perforated ticket cards, bespoke 2:3 vector film posters, transactional temporary seat holds, and role-gated venue/screening administration, FlickSeat is deployed at zero cost (`₹0`) as a single-origin containerized web application on **Render Free + Neon Free PostgreSQL 16**.

- **Live Portfolio Demo:** `https://flickseat.onrender.com` *(Hosted on Render Free; initial wake from idle sleep may take ~30–120s.)*
- **Release Tag:** `v1.0.0`

---

## Project Architecture

```text
FlickSeat/
├── Dockerfile              # Multi-stage Node 22 + Java 21 single-origin production image
├── frontend/               # React 19, TypeScript, Vite, Tailwind CSS v4, React Router 7, Motion, Lucide
├── backend/                # Java 21, Spring Boot 3.4.5, Spring Security/Session, Spring Data JPA, Flyway, PostgreSQL 16
│   └── scripts/            # Dry-run-by-default OMDb catalog importer & Indore demo venue/showtime seeder
└── docs/                   # System architecture, database ERD, security audit, UI/UX audit, deployment runbooks
```

### Runtime Architecture
- **Single-Origin Production Delivery:** The root `Dockerfile` compiles `frontend/dist` with `VITE_API_BASE_URL=/` and embeds the static SPA inside the Spring Boot JAR (`src/main/resources/static`). Serving React UI + `/api/v1/**` + `/actuator/health` from one HTTPS origin avoids third-party cookie restrictions cleanly with `SameSite=Lax` + `HttpOnly` + `Secure` cookies.
- **Database & Timezone Discipline:**
  - Flyway migrations `V1`–`V8` manage `movies`, `cinemas`, `auditoriums`, `auditorium_seats`, `showtimes`, `showtime_seat_inventory`, `seat_holds`, `seat_hold_items`, `hold_idempotency_records`, `bookings`, `booking_items`, `booking_idempotency_records`, `users`, `spring_session`, and `spring_session_attributes`.
  - Hibernate runs with `ddl-auto=validate`; local demo seed fixtures (`V2`, `V5`) load only under `-Dspring-boot.run.profiles=local`.
  - All timestamps persist in UTC (`TIMESTAMPTZ`) while screening dates/windows derive explicitly in `Asia/Kolkata`. Ticket prices and surcharges are integer INR.

---

## Implemented Features

- **Editorial Public Discovery (`/`, `/movies`, `/movies/:slug`, `/cinemas`, `/cinemas/:slug`, `/how-it-works`):**
  - Live `Now Showing` & `Coming Soon` filtering, title search, genre/language facets, sorting, 16 custom bundled 2:3 SVG movie posters (`/posters/original/*.svg`) with OMDb CC BY-NC 4.0 catalog metadata attribution, venue/auditorium breakdowns, and IST showtime slots.
  - Delayed free-tier cold-start notice (`ColdStartNotice`) triggered only after 4.5s of initial loading.
- **Transactional Seat Selection, Holds & DEMO Checkout (`/booking/:showId`, `/review`, `/confirmation/:bookingId`):**
  - Live per-showtime PostgreSQL seat inventory across Classic, Premium, Royal, and wheelchair-accessible spaces with distinct `Available`, `Selected`, `Held`, `Booked`, and `Blocked` states.
  - Exclusive 5-minute temporary seat holds (`1–6` seats) enforced with pessimistic PostgreSQL locking (`FOR UPDATE`, strict Level 1→2→3 lock ordering), server-synced countdown, and `Idempotency-Key` replay safety.
  - Persistent `DEMO` checkout confirmation converting active holds to permanent `CONFIRMED` bookings (`bookings` + `booking_items`) and account passbook history (`/my-bookings`).
- **Role-Based Session Auth (`/register`, `/login`, `/my-bookings`):**
  - Public signup assigns `CUSTOMER` server-side; passwords hashed with BCrypt; JDBC-backed `HttpOnly` sessions (`FLICKSEAT_SESSION`) with session fixation rotation and `HttpSessionCsrfTokenRepository` CSRF tokens on every state-changing request.
- **Secure Admin Console (`/admin`, `/admin/movies*`, `/admin/cinemas*`, `/admin/showtimes*`, `/admin/bookings*`):**
  - Strict server-enforced `ROLE_ADMIN` endpoints returning `401` anonymous / `403` customer.
  - Aggregate KPI overview, movie CRUD (immutable slugs/public IDs), cinema & auditorium geometry provisioning, overlap-checked IST showtime scheduling, and privacy-safe read-only booking inspection (no customer emails, tokens, or internal DB IDs exposed).

---

## Prerequisites & Local Setup

- **Frontend:** Node.js 20+ & npm
- **Backend:** Java 21 JDK, Maven Wrapper (`./mvnw`), Docker Desktop (or PostgreSQL 16+)

### 1. Start PostgreSQL & Backend (`http://localhost:8080`)
```bash
cd backend
cp .env.example .env
docker compose up -d
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```
Verify backend health:
```bash
curl http://localhost:8080/api/v1/health
curl http://localhost:8080/actuator/health
```

### 2. Start Frontend (`http://localhost:5173`)
```bash
cd frontend
cp .env.example .env   # Optional; defaults to VITE_API_BASE_URL=http://localhost:8080
npm install
npm run dev
```

### 3. Tests, Typecheck & Production Build
```bash
# Frontend tests (101 passed), TypeScript strict check, Vite build
cd frontend && npm test && npm run typecheck && npm run build

# Backend unit & PostgreSQL 16 Testcontainers integration suite (75 passed across 15 suites)
cd backend && ./mvnw test

# Full single-origin multi-stage production container build
docker build -t flickseat:local .
```

---

## Environment Variables (Names Only)

Never commit `.env` files, database passwords, session cookies, or third-party API keys.

### Backend (`application.yml`, `application-prod.yml`, `application-local.yml`)
- `SPRING_PROFILES_ACTIVE`: Active Spring profile (`local` or `prod`).
- `SPRING_DATASOURCE_URL`: PostgreSQL JDBC URL (with SSL enabled in production).
- `SPRING_DATASOURCE_USERNAME` / `SPRING_DATASOURCE_PASSWORD`: PostgreSQL credentials.
- `FLICKSEAT_CORS_ALLOWED_ORIGINS`: Explicit comma-separated trusted browser origins (required).
- `SERVER_PORT` / `PORT`: HTTP bind port (`PORT` takes precedence in `prod`, defaulting to `8080`).
- `HIKARI_MAX_POOL_SIZE` / `HIKARI_MIN_IDLE`: Conservative HikariCP pool bounds tuned for Neon Free scale-to-zero.
- `SESSION_TIMEOUT` / `SESSION_COOKIE_SECURE` / `SESSION_COOKIE_SAME_SITE`: Session duration and cookie security flags (`prod` enforces `http-only: true` and `secure: true`).
- `SEAT_HOLD_DURATION`, `SEAT_HOLD_CLEANUP_ENABLED`, `SEAT_HOLD_CLEANUP_INTERVAL_MS`, `SEAT_HOLD_CLEANUP_BATCH_SIZE`, `SEAT_HOLD_LOCK_TIMEOUT_MS`: Transactional hold TTL and expiration cleanup configuration.

### Frontend & Tooling Scripts
- `VITE_API_BASE_URL`: Backend API origin (`/` for single-origin Docker/Render builds; `http://localhost:8080` locally).
- `OMDB_API_KEY`: OMDb API key used only when invoking `backend/scripts/import_omdb_movies.mjs` manually.
- `FLICKSEAT_API_BASE_URL` & `ADMIN_SESSION_COOKIE`: Target URL and admin cookie header for dry-run / explicitly approved `--apply` script runs.

---

## Security & DEMO Checkout Limitations

- **DEMO Reservations Only:** FlickSeat does not collect payments, integrate a payment gateway, or issue real cinema tickets. Totals reflect persisted ticket subtotals in integer INR (`No payment collected`).
- **Role Boundaries:** Public registration creates `CUSTOMER` accounts only. `ADMIN` accounts are never auto-seeded in production migrations (`V1`–`V8` contain schema only).
- **Fail-Closed Routing:** `/api/**` and restricted `/actuator/**` endpoints enforce strict authentication/role checks (`401`/`403` `ProblemDetail`), while unmatched non-API browser HTML `GET` requests forward safely to the React SPA `NotFoundPage`.

---

## Ongoing Showtime Schedule Maintenance

Demo showtimes in production use a rolling `Asia/Kolkata` schedule window (currently refreshed through **January 1, 2027 IST**). Once upcoming slots pass (`GET /api/v1/showtimes?date=YYYY-MM-DD` returns `0` upcoming screenings), the public catalog will display movies and cinemas with no upcoming bookable slots until new screenings are scheduled.

To reseed fresh future slots **safely and idempotently without deleting historical showtimes or existing customer bookings**:

1. **Dry run first with live conflict detection (zero database writes):**
   ```bash
   FLICKSEAT_API_BASE_URL=https://flickseat.onrender.com \
     node backend/scripts/seed_demo_catalog.mjs --days=7
   ```
   Review the per-date conflict summary (`existing`, `netNew`, `skippedConflict`) across the 3 demo cinemas and 6 auditoriums.
2. **Apply only with explicit approval and an active `ADMIN` browser session cookie:**
   ```bash
   FLICKSEAT_API_BASE_URL=https://flickseat.onrender.com \
     ADMIN_SESSION_COOKIE="FLICKSEAT_SESSION=<your-admin-cookie>" \
     node backend/scripts/seed_demo_catalog.mjs --days=7 --apply --allow-remote
   ```
   `seed_demo_catalog.mjs` skips existing cinemas and auditoriums (`409`), filters out pre-existing overlapping slots, creates only future overlap-free showtimes (`>= now + 30 min`), and preserves all existing historical showtimes, bookings, and seat inventory rows cleanly.

---

## Interview-Ready Technical Summary

- **Transactional Seat Concurrency:** Prevents double-booking across concurrent hold/confirm requests by initializing per-showtime rows in `showtime_seat_inventory` and acquiring pessimistic PostgreSQL row locks (`PESSIMISTIC_WRITE`) in deterministic ascending lock order (`Level 1` hold -> `Level 2` showtime -> `Level 3` sorted seat inventory IDs) to prevent deadlocks. Reclaiming expired holds happens lazily inside lock boundaries as well as on scheduled cleanup, guaranteeing correctness even on zero-cost DB plans when background cleanup is paused or scaled to zero.
- **Idempotent Checkout & Ownership:** Both `/holds` and `/holds/{holdId}/confirm` enforce server-persisted idempotency records (`hold_idempotency_records`, `booking_idempotency_records`) tied to authenticated user ownership (`CUSTOMER`), rejecting unauthorized replays cleanly.
- **Single-Origin Session + CSRF Security:** Serving the React SPA from the Spring Boot container eliminates third-party cookie blockers while preserving `HttpOnly`, `Secure` (`prod`), `SameSite=Lax` cookies, session-rotation on login, and CSRF token binding via `/api/v1/auth/csrf`.
- **Frontend Engineering & Performance Polish:** Fixed a React 19 + React Router 7 transition starvation bug caused by un-memoized derived filter state in `MoviesPage`, eliminated duplicate catalog fetches, split `motion` and `lucide-react` into async vendor chunks (trimming initial JS bundle from `515.12 kB` to `374.78 kB` in prod), excluded dev showcase routes from production output, and added delayed free-tier cold-start UX notices.

---

## Documentation Index

- [System Architecture](docs/architecture.md)
- [Database Architecture & ERD](docs/database-architecture.md)
- [Security & Reliability Audit](docs/SECURITY_RELIABILITY_AUDIT.md)
- [UI/UX, Accessibility & Performance Audit](docs/UI_UX_AUDIT.md)
- [Release Readiness](docs/RELEASE_READINESS.md)
- [Deployment Runbook](docs/DEPLOYMENT_RUNBOOK.md)
- [Zero-Cost Hosting Plan](docs/ZERO_COST_DEPLOYMENT_PLAN.md)
- [Backend Guide](backend/README.md)
- [Design System](docs/design-system.md)
- [Asset Licensing & Sources](docs/assets.md)
