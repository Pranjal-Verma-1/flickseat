# FlickSeat

**Your seat. Your story.**

FlickSeat is a full-stack Movie Reservation System combining an independent-cinema React + TypeScript storefront with a Java 21, Spring Boot, and PostgreSQL 16 backend. Built with tactile paper geometry, custom 2:3 vector film posters, pessimistic PostgreSQL seat locking, idempotent temporary holds, and role-gated venue administration, FlickSeat runs at zero hosting cost (`₹0`) as a single-origin containerized application on **Render Free + Neon Free PostgreSQL 16**.

- **Live Portfolio Demo:** [https://flickseat.onrender.com](https://flickseat.onrender.com) *(Hosted on Render Free; initial wake from idle sleep may take ~30–120s.)*
- **Release Tag:** `v1.0.0`
- **Repository:** [https://github.com/Pranjal-Verma-1/flickseat](https://github.com/Pranjal-Verma-1/flickseat)

---

## 60-Second Reviewer Guide

| If you want to... | Start here |
| :--- | :--- |
| **Understand the system design** | [System Architecture & Diagrams](docs/ARCHITECTURE.md) (7 Mermaid diagrams) |
| **Review Java & PostgreSQL engineering** | [Technical Deep Dive](docs/TECHNICAL_DEEP_DIVE.md) (22 architecture & concurrency topics) |
| **Explore database schema & migrations** | [Database Architecture & ERD](docs/database-architecture.md) (`V1`–`V8` Flyway schema) |
| **Prepare or review interview Q&A** | [Interview Preparation](docs/INTERVIEW_PREPARATION.md) & [Demo Script](docs/INTERVIEW_DEMO_SCRIPT.md) |
| **See security & UI audit rigor** | [Security & Reliability Audit](docs/SECURITY_RELIABILITY_AUDIT.md) & [UI/UX Audit](docs/UI_UX_AUDIT.md) |
| **Copy portfolio/resume summary** | [Resume & Portfolio Descriptions](docs/RESUME_PROJECT_DESCRIPTION.md) |

---

## Why This Project Stands Out

- **Deadlock-Free Pessimistic Seat Concurrency:** Prevents double-booking across concurrent hold and confirmation requests by acquiring `PESSIMISTIC_WRITE` (`FOR UPDATE`) row locks in a strict global ascending order (`users` -> `seat_holds` asc `id` -> `showtime_seat_inventory` asc `id`) with bounded contention retries (`HoldService`, `BookingService`).
- **Dual-Layer Hold Expiration:** Expired 5-minute holds are reclaimed both lazily inside transactional lock boundaries and proactively via a `FOR UPDATE SKIP LOCKED` scheduled sweeper (`HoldExpirationService`), guaranteeing inventory accuracy even when free-tier compute scales to zero.
- **Idempotent Checkout & Ownership Enforcement:** Both hold creation and booking confirmation enforce 24-hour SHA-256 request-hash `Idempotency-Key` records (`hold_idempotency_records`, `booking_idempotency_records`) scoped to the authenticated `CUSTOMER`.
- **Single-Origin Session + CSRF Security:** Compiling the React SPA into the Spring Boot JAR (`Dockerfile`) serves UI, `/api/v1/**`, and `/actuator/health` from one HTTPS origin, enabling `HttpOnly`, `Secure` (`prod`), `SameSite=Lax` JDBC sessions with session-fixation rotation and CSRF token binding.
- **Production Craftsmanship & Performance:** 16 bespoke 2:3 SVG posters (`/posters/original/*.svg`) with OMDb metadata attribution, React 19 lazy route splitting, vendor chunk isolation, `Asia/Kolkata` timezone safety (`CinemaTime`), and `ProblemDetail` (RFC 7807) API error contracts.

---

## Application Showcase

| Editorial Home (`1440×900`) | Movie Catalog (`1440×900`) |
| :---: | :---: |
| ![FlickSeat Home](docs/screenshots/home.png) | ![FlickSeat Movies](docs/screenshots/movies.png) |

| Interactive Seat Map (`1440×900`) | Booking Confirmation (`1440×900`) |
| :---: | :---: |
| ![FlickSeat Seat Selection](docs/screenshots/seat-selection.png) | ![FlickSeat Booking Confirmation](docs/screenshots/booking-confirmation.png) |

| Account Bookings (`1440×900`) | Admin Dashboard (`1440×900`) |
| :---: | :---: |
| ![FlickSeat My Bookings](docs/screenshots/my-bookings.png) | ![FlickSeat Admin Dashboard](docs/screenshots/admin-dashboard.png) |

| Mobile Seat Selection (`390×844`) | Mobile Home (`390×844`) |
| :---: | :---: |
| ![FlickSeat Mobile Seat Selection](docs/screenshots/mobile-seat-selection.png) | ![FlickSeat Mobile Home](docs/screenshots/mobile-home.png) |

---

## Architecture Overview

```text
FlickSeat/
├── Dockerfile              # Multi-stage Node 22 + Java 21 single-origin production image
├── .github/workflows/      # Automated CI for frontend tests/build and backend Testcontainers suite
├── frontend/               # React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, React Router 7, Motion
├── backend/                # Java 21, Spring Boot 3.4.5, Spring Security/Session, JPA, Flyway, PostgreSQL 16
│   └── scripts/            # Dry-run-by-default OMDb catalog importer & Indore demo venue/showtime seeder
└── docs/                   # Architecture diagrams, deep dive, interview prep, audits, runbooks & screenshots
```

In production, the root `Dockerfile` builds `frontend/dist` with `VITE_API_BASE_URL=/` and copies the static assets into Spring Boot's classpath (`static/`). Unmatched browser HTML `GET` navigations forward cleanly to `index.html` via `SpaForwardController`, while `/api/**` and `/actuator/**` remain strictly fail-closed.

See [System Architecture](docs/ARCHITECTURE.md) for full component, booking sequence, concurrency, and deployment diagrams.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19.1, TypeScript 5.8, Vite 6.3, Tailwind CSS v4, React Router 7.6, Motion, Lucide React |
| **Backend** | Java 21, Spring Boot 3.4.5, Spring Web, Spring Security, Spring Session JDBC, Spring Data JPA, Actuator |
| **Database** | PostgreSQL 16, Flyway (`V1`–`V8` migrations), HikariCP (`ddl-auto=validate`) |
| **Testing** | Node Test Runner (`node --test`), JUnit 5, Spring Security Test, Testcontainers (PostgreSQL 16) |
| **Deployment** | Multi-stage Docker (Node 22 Alpine + Eclipse Temurin 21 JRE), Render Free Web Service, Neon Free PostgreSQL |

---

## Core Features & User Flows

### Public Discovery (`/`, `/movies`, `/movies/:slug`, `/cinemas`, `/cinemas/:slug`)
- Browse `Now Showing` and `Coming Soon` films with title search, genre/language filters, and runtime/title sorting.
- Inspect venue details, auditorium formats (`2D`, `IMAX`, `Dolby Atmos`), and `Asia/Kolkata` showtime slots.
- Delayed cold-start banner (`ColdStartNotice`) informs visitors gracefully if a free-tier Render instance is waking up.

### Seat Selection, Holds & DEMO Checkout (`/booking/:showId`, `/review`, `/confirmation/:bookingId`, `/my-bookings`)
- Per-showtime seat inventory across Classic, Premium, Royal, and wheelchair-accessible rows with distinct `Available`, `Selected`, `Held`, `Booked`, and `Blocked` states.
- Exclusive 5-minute temporary seat holds (`1–6` seats per hold) backed by PostgreSQL row locks and server-synced countdowns.
- Persistent `DEMO` checkout converting an active hold into a `CONFIRMED` booking (`bookings` + `booking_items`) and ticket passbook history (`/my-bookings`).

### Role-Based Authentication & Admin Console (`/login`, `/register`, `/admin/*`)
- Public registration (`/register`) assigns `ROLE_CUSTOMER` server-side with BCrypt password hashing.
- Protected `/admin/**` routes and `/api/v1/admin/**` endpoints require `ROLE_ADMIN`, supporting KPI overview, movie CRUD (immutable slugs/public IDs), cinema/auditorium geometry setup, overlap-checked showtime scheduling, and privacy-safe read-only booking inspection.

---

## API Surface Summary

| Domain | Endpoints | Access |
| :--- | :--- | :--- |
| **Health & SPA** | `GET /api/v1/health`, `GET /actuator/health` | Public |
| **Public Discovery** | `GET /api/v1/movies`, `GET /api/v1/movies/{slug}`, `GET /api/v1/cinemas`, `GET /api/v1/cinemas/{slug}`, `GET /api/v1/showtimes`, `GET /api/v1/showtimes/{id}`, `GET /api/v1/showtimes/{id}/seats` | Public |
| **Auth & CSRF** | `GET /api/v1/auth/csrf`, `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | Public / Session |
| **Holds & Bookings** | `POST /api/v1/showtimes/{id}/holds`, `GET /api/v1/holds/{holdId}`, `DELETE /api/v1/holds/{holdId}`, `POST /api/v1/holds/{holdId}/confirm`, `GET /api/v1/bookings`, `GET /api/v1/bookings/{bookingId}` | `CUSTOMER` |
| **Admin Console** | `GET /api/v1/admin/overview`, `/api/v1/admin/movies*`, `/api/v1/admin/cinemas*`, `/api/v1/admin/showtimes*`, `/api/v1/admin/bookings*` | `ADMIN` |

All validation, conflict (`409`), auth (`401`/`403`), and missing-resource (`404`) errors return structured RFC 7807 `ProblemDetail` payloads via `GlobalExceptionHandler`.

---

## Local Setup & Running Locally

### Prerequisites
- **Node.js 20+** and `npm`
- **Java 21 JDK** and Maven Wrapper (`./mvnw`)
- **Docker Desktop** (for local PostgreSQL 16 and Testcontainers)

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

> **Note:** The `local` profile loads Flyway demo seeds (`V2`, `V5`) plus local fixture helpers. Production (`prod`) runs schema-only migrations (`V1`–`V8`) with `ddl-auto=validate`.

### 2. Start Frontend (`http://localhost:5173`)
```bash
cd frontend
cp .env.example .env   # Optional; defaults to VITE_API_BASE_URL=http://localhost:8080
npm install
npm run dev
```

### 3. Build & Run Full Single-Origin Docker Image Locally
```bash
docker build -t flickseat:local .
```

---

## Testing & Verification

Run the automated suites from a clean checkout (Docker must be running for backend Testcontainers):

```bash
# Frontend unit tests, TypeScript strict check, and production bundle
cd frontend && npm test && npm run typecheck && npm run build

# Backend unit & PostgreSQL 16 Testcontainers integration suite
cd backend && ./mvnw test
```

---

## Environment Variables (Names Only)

Never commit `.env` files, database passwords, session cookies, or API keys.

### Backend (`application.yml`, `application-prod.yml`, `application-local.yml`)
- `SPRING_PROFILES_ACTIVE`: Active Spring profile (`local` or `prod`).
- `SPRING_DATASOURCE_URL`: PostgreSQL JDBC URL (`sslmode=require` in production).
- `SPRING_DATASOURCE_USERNAME` / `SPRING_DATASOURCE_PASSWORD`: PostgreSQL credentials.
- `FLICKSEAT_CORS_ALLOWED_ORIGINS`: Comma-separated trusted browser origins (required).
- `SERVER_PORT` / `PORT`: HTTP bind port (`PORT` takes precedence in `prod`, defaulting to `8080`).
- `HIKARI_MAX_POOL_SIZE` / `HIKARI_MIN_IDLE`: Conservative HikariCP pool bounds tuned for Neon Free.
- `SESSION_TIMEOUT` / `SESSION_COOKIE_SECURE` / `SESSION_COOKIE_SAME_SITE`: Session TTL and cookie security flags (`prod` enforces `http-only: true` and `secure: true`).
- `SEAT_HOLD_DURATION`, `SEAT_HOLD_CLEANUP_ENABLED`, `SEAT_HOLD_CLEANUP_INTERVAL_MS`, `SEAT_HOLD_CLEANUP_BATCH_SIZE`, `SEAT_HOLD_LOCK_TIMEOUT_MS`: Hold TTL and cleanup sweeper controls.

### Frontend & Tooling Scripts
- `VITE_API_BASE_URL`: Backend API origin (`/` for single-origin Docker/Render builds; `http://localhost:8080` locally).
- `OMDB_API_KEY`: OMDb API key used only when invoking `backend/scripts/import_omdb_movies.mjs` manually.
- `FLICKSEAT_API_BASE_URL` & `ADMIN_SESSION_COOKIE`: Target URL and admin cookie header for dry-run or explicitly approved `--apply` script runs.

---

## Security & Privacy Highlights

- **Fail-Closed Authorization:** Every `/api/v1/admin/**` route requires `ROLE_ADMIN`; customer hold/booking endpoints enforce `ROLE_CUSTOMER` and record ownership.
- **Session & CSRF Protection:** `Spring Session JDBC` stores `FLICKSEAT_SESSION` tokens server-side with `HttpOnly`, `Secure` (`prod`), `SameSite=Lax`, login session-ID rotation, and `XorCsrfTokenRequestAttributeHandler` CSRF validation.
- **Customer Privacy in Admin Views:** `AdminBookingController` and `AdminBookingService` never expose customer emails, password hashes, session tokens, or internal database primary keys.
- **Safe SPA Routing:** `SecurityConfig` permits unmatched non-API browser HTML `GET` requests to reach `SpaForwardController`, while non-HTML requests or unmatched `/api/**` routes fail closed with `401`/`403` JSON.

---

## Demo Maintenance & Showtime Seeding

Production showtimes run on a rolling `Asia/Kolkata` schedule window (verified through **January 1, 2027 IST**). To seed additional future dates **safely and idempotently without deleting historical showtimes or existing bookings**:

1. **Dry run first (zero writes):**
   ```bash
   FLICKSEAT_API_BASE_URL=https://flickseat.onrender.com \
     node backend/scripts/seed_demo_catalog.mjs --days=7
   ```
2. **Apply only with explicit approval and an active `ADMIN` browser session cookie:**
   ```bash
   FLICKSEAT_API_BASE_URL=https://flickseat.onrender.com \
     ADMIN_SESSION_COOKIE="FLICKSEAT_SESSION=<your-admin-cookie>" \
     node backend/scripts/seed_demo_catalog.mjs --days=7 --apply --allow-remote
   ```

---

## DEMO Disclaimer & Known Limitations

- **DEMO Reservations Only:** FlickSeat does not integrate a payment gateway, collect real money, or issue real cinema tickets. Totals represent persisted integer INR ticket subtotals (`No payment collected`).
- **Free-Tier Cold Starts:** Because production runs at `₹0` on Render Free and Neon Free, the first request after ~15 minutes of inactivity can take ~30–120s while the JVM container and PostgreSQL compute wake up.
- **Synthetic Venues & Rolling Schedule:** Cinemas are fictional Indore venues, and upcoming slots depend on periodic rolling showtime refreshes via `seed_demo_catalog.mjs`.

---

## Future Improvements

- **Payment Gateway Webhook Integration:** Add idempotent Stripe/Razorpay webhook handling and `PENDING_PAYMENT` -> `CONFIRMED` state transitions before final seat capture.
- **Real-Time Seat Map Updates:** Broadcast seat hold/release events over Server-Sent Events (SSE) or WebSockets so concurrent viewers see seat changes without manual refresh.
- **Email & QR Ticket Delivery:** Generate signed QR codes on booking confirmation and send asynchronous transactional receipts.

---

## Documentation Index

- [System Architecture & Diagrams](docs/ARCHITECTURE.md)
- [Technical Deep Dive](docs/TECHNICAL_DEEP_DIVE.md)
- [Database Architecture & ERD](docs/database-architecture.md)
- [Interview Preparation Q&A](docs/INTERVIEW_PREPARATION.md)
- [Interview Demo Script](docs/INTERVIEW_DEMO_SCRIPT.md)
- [Resume & Portfolio Descriptions](docs/RESUME_PROJECT_DESCRIPTION.md)
- [Security & Reliability Audit](docs/SECURITY_RELIABILITY_AUDIT.md)
- [UI/UX, Accessibility & Performance Audit](docs/UI_UX_AUDIT.md)
- [Release Readiness](docs/RELEASE_READINESS.md)
- [Deployment Runbook](docs/DEPLOYMENT_RUNBOOK.md)
- [Zero-Cost Hosting Plan](docs/ZERO_COST_DEPLOYMENT_PLAN.md)
- [Backend Guide](backend/README.md)
- [Design System](docs/design-system.md)
- [Asset Licensing & Sources](docs/assets.md)
