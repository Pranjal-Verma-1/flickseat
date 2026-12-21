# FlickSeat Backend (Phase 5.5B Persistent Bookings, Holds, Inventory, Discovery & Auth)

Package-by-feature Spring Boot modular monolith backing the FlickSeat cinema platform.

## Stack

- **Runtime:** Java 21 LTS
- **Framework:** Spring Boot `3.4.5`
- **Build Tool:** Maven + Maven Wrapper (`./mvnw`)
- **Modules:** Spring Web, Spring Security (`6.4.x`), Spring Session JDBC (`3.4.x`), Spring Data JPA, Hibernate (`ddl-auto: validate`), Bean Validation, Spring Boot Actuator
- **Database & Migrations:** PostgreSQL `16.6-alpine` + Flyway (`flyway-database-postgresql`)
- **Testing:** Spring Boot Test + Testcontainers PostgreSQL + `java.net.http.HttpClient` + MockMvc

## Package Structure

```text
backend/src/main/java/com/flickseat/
├── FlickSeatApplication.java
├── auth/           # UserEntity, UserRole, UserRepository, AuthController, AuthService, DTOs, UserDetails
├── booking/        # BookingEntity, BookingItemEntity, BookingIdempotencyRecordEntity, BookingService, BookingController
├── catalog/        # MovieEntity, ReleaseStatus, MovieRepository, MovieCatalogService, MovieController
├── cinema/         # CinemaEntity, AuditoriumEntity, AuditoriumSeatEntity, PhysicalSeatInitializationService
├── common/
│   ├── api/        # HealthController (/api/v1/health, /api/v1/version)
│   ├── error/      # ProblemDetailFactory, GlobalExceptionHandler, auth/domain exceptions
│   ├── time/       # CinemaTime (UTC <-> Asia/Kolkata business date helper)
│   └── util/       # CatalogParsers
├── config/         # AppProperties, SchedulingConfig, WebCorsConfig, SecurityConfig, TimeConfig
├── hold/           # SeatHoldEntity, HoldService, HoldExpirationService, HoldController, Idempotency
├── inventory/      # ShowtimeSeatInventoryEntity, initialization, SeatInventoryService, SeatInventoryController
└── showtime/       # ShowtimeEntity, ShowtimeDiscoveryService, ShowtimeController, LocalShowtimeFixtureSeeder
```

## Prerequisites

- Java 21 JDK
- Docker Desktop (for `docker compose` and Testcontainers PostgreSQL integration tests) **or** a native PostgreSQL 16+ instance

## Local PostgreSQL Setup

### Option A: Docker Compose (Recommended)
```bash
cd backend
cp .env.example .env
POSTGRES_PORT=5433 docker compose up -d   # Use 5432 if free on host
```

Check container health and stop cleanly:
```bash
docker compose ps
docker compose down        # Keeps named volume `flickseat_pgdata` intact
```

### Option B: Native PostgreSQL (macOS / Linux without Docker)
```sql
CREATE USER flickseat_dev WITH PASSWORD 'flickseat_dev_local';
CREATE DATABASE flickseat OWNER flickseat_dev;
```

## Running the Backend

```bash
cd backend
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5433/flickseat ./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

## API Endpoints (Phase 5.1 – 5.5B)

| Method & Path | Access | CSRF Required | Description |
|---|---|---|---|
| `GET /api/v1/health` | Public | No | Service + live JDBC DB connectivity (`200` UP / `503` DOWN) |
| `GET /api/v1/version` | Public | No | API name & version metadata |
| `GET /actuator/health` | Public | No | Spring Actuator `db` component status (`show-details: never`) |
| `GET /api/v1/auth/csrf` | Public | No | Returns `{ token, headerName, parameterName }` & establishes pre-auth session cookie |
| `POST /api/v1/auth/register` | Public | Yes | Registers a `CUSTOMER` account (`201 Created`, normalizes email, hashes password with BCrypt) |
| `POST /api/v1/auth/login` | Public | Yes | Authenticates credentials, rotates session ID & CSRF token, sets `HttpOnly` cookie (`200 OK`) |
| `GET /api/v1/auth/me` | Authenticated | No | Returns signed-in user `{ id, email, role, createdAt }` (`401` if anonymous) |
| `POST /api/v1/auth/logout` | Public / Auth | Yes | Invalidates server PostgreSQL session and clears session cookie (`204 No Content`) |
| `GET /api/v1/movies` | Public | No | List movies (`q`, `status`, `genre`, `language`, `sort`: default `title-asc`) |
| `GET /api/v1/movies/{slug}` | Public | No | Movie details including cast, credits, release status, formats, and starting INR (`404` if missing) |
| `GET /api/v1/cinemas` | Public | No | List cinemas (`q`, `area`, `format`, `sort`: default `name-asc`) with today's IST counts |
| `GET /api/v1/cinemas/{slug}` | Public | No | Venue details, auditoriums list, supported formats, amenities, and today's IST metrics (`404` if missing) |
| `GET /api/v1/showtimes` | Public | No | Public screenings (`date` `YYYY-MM-DD` IST half-open interval, `movie`, `cinema`, `format`) |
| `GET /api/v1/showtimes/{id}` | Public | No | Canonical screening lookup by `public_id` (`404` if unknown or `COMING_SOON`) |
| `GET /api/v1/showtimes/{id}/seats` | Public | No | Authoritative read-only screening seat map (`AVAILABLE`, `BLOCKED`, effective `HELD`, `BOOKED`, ordered `rowIndex ASC, seatNumber ASC`) |
| `POST /api/v1/showtimes/{id}/holds` | `ROLE_CUSTOMER` | Yes | Atomically hold 1–6 unique seats (`Idempotency-Key` required; `201` created / `200` idempotent replay) |
| `GET /api/v1/holds/{holdId}` | `ROLE_CUSTOMER` (owner) | No | Fetch owned hold status/remaining seconds & `bookingId` if confirmed (`404` for unknown or non-owner holds) |
| `DELETE /api/v1/holds/{holdId}` | `ROLE_CUSTOMER` (owner) | Yes | Release active hold (`200` idempotent if `RELEASED`, `409 HOLD_EXPIRED` if expired, `409 HOLD_ALREADY_CONFIRMED` if confirmed, `404` if non-owner) |
| `POST /api/v1/holds/{holdId}/confirm` | `ROLE_CUSTOMER` (owner) | Yes | Atomically confirm an active unexpired hold (`Idempotency-Key` required; `201` created / `200` replay; transitions `HELD → BOOKED` without payment capture) |
| `GET /api/v1/bookings` | `ROLE_CUSTOMER` | No | Paginated owner booking history newest-first (`page`, `size` `1..50`, optional `holdId` timeout-recovery filter) |
| `GET /api/v1/bookings/{bookingId}` | `ROLE_CUSTOMER` (owner) | No | Historical booking snapshot & seat items (`404` for unknown or non-owner booking) |
| `/api/v1/admin/**` | `ROLE_ADMIN` | Yes (mutations) | Protected admin namespace (`401` anonymous, `403` customer) |

### Phase 5.5B Persistent Booking Confirmation & Lifecycle

- **Transactional Lifecycle:** `POST /api/v1/holds/{holdId}/confirm` locks strictly in global order (**Level 1 `users` → Level 2 `seat_holds` → Level 3 `showtime_seat_inventory` `ORDER BY id ASC FOR UPDATE OF inv`**), validates ownership, `ACTIVE` state, `now < expiresAt`, `startsAt > now`, 1–6 hold items, and integer subtotal integrity before persisting immutable `bookings` + `booking_items`, transitioning `HELD → BOOKED`, marking `seat_holds.status = 'CONFIRMED'`, and recording `booking_idempotency_records`.
- **Database Ownership Invariants (`V8`):** `bookings` enforces `UNIQUE (hold_id)`, `booking_items` enforces `UNIQUE (showtime_seat_inventory_id)`, all FKs use `ON DELETE RESTRICT`, and PostgreSQL trigger `trg_ssi_enforce_booked_transitions` ensures seats only become `BOOKED` from an owning `HELD` hold with a matching `CONFIRMED` booking item and cannot revert to `AVAILABLE`, `HELD`, or `BLOCKED`.
- **Demo Checkout Integrity:** Records persist `checkoutMode = DEMO` and `ticketSubtotalInr` directly from persisted seat price snapshots (`paymentCaptured = false`, no client-provided pricing, no frontend ₹25 demo fee stored).
- **Idempotency & Recovery:** Replaying `POST /api/v1/holds/{holdId}/confirm` with the same `Idempotency-Key` and payload returns `200 OK` with the original `bookingId`. Reusing the key on a different request returns `409 IDEMPOTENCY_KEY_REUSED`. Confirming a confirmed hold with a different key returns `409 HOLD_ALREADY_CONFIRMED`. After a network timeout, customers can recover via idempotent replay, `GET /api/v1/holds/{holdId}`, `GET /api/v1/bookings?holdId=...`, or `GET /api/v1/bookings`.

### Phase 5.5A Transactional Seat Holds & Concurrency Control

- **Duration & Business Cap:** Configurable via `SEAT_HOLD_DURATION` (`flickseat.holds.duration`, default `PT5M`), evaluated using the injected UTC `Clock` (`expired <=> now >= expiresAt`), and always capped at `showtimes.starts_at`.
- **Single Active Hold Rule:** Enforced in both service logic and PostgreSQL partial unique index `uq_seat_holds_active_user_showtime` (`(user_id, showtime_id) WHERE status = 'ACTIVE'`). If the customer tries a new hold while holding another unexpired hold on the same screening, the API returns `409 ACTIVE_HOLD_EXISTS` with `{ holdId, showtimeId, expiresAt }`. An already-expired hold belonging to the same customer is reclaimed automatically inside the new transaction.
- **Pessimistic Lock Hierarchy:** Serializes `users` (`FOR UPDATE`) → `seat_holds` (`ORDER BY id ASC FOR UPDATE`, or `FOR UPDATE SKIP LOCKED` during batch cleanup) → `showtime_seat_inventory` (`ORDER BY id ASC FOR UPDATE OF inv`). Transactions apply `SET LOCAL lock_timeout` (`3000ms` default) and bounded retry (up to 3 attempts), returning `503 RESERVATION_CONTENTION` if contended past retries.
- **Effective Read Expiration & Privacy:** Public read endpoints (`GET /api/v1/showtimes/{id}/seats` and discovery endpoints) evaluate `status = HELD && expiresAt > now` as held and `expiresAt <= now` as `AVAILABLE` without performing DB writes or leaking `holdId`/`userId`.
- **Idempotency:** `POST /api/v1/showtimes/{id}/holds` requires a non-blank `Idempotency-Key` header (1–128 chars). Replays compare canonicalized sorted seat IDs + `showtimeId` via SHA-256 (`200 OK` on exact replay without extending `expiresAt`; `409 IDEMPOTENCY_KEY_REUSED` on payload mismatch). Failed requests never persist idempotency entries.

### Phase 5.4A Seat Inventory & Discovery Consistency Rules

- **Physical Seat Geometry (`auditorium_seats`):**
  - `Grand Lumiere` (`HALL_01`, `HALL_02`): `8 × 10 = 80` seats each (`aisleAfterSeat = 5`, Classic `A–C` +₹0, Premium `D–F` +₹70, Royal `G–H` +₹150, accessible `A1` & `A10`).
  - `Metro Picture House` (`SCREEN_A`, `SCREEN_B`): `9 × 12 = 108` seats each (`aisleAfterSeat = 6`, Classic `A–C` +₹0, Premium `D–G` +₹70, Royal `H–I` +₹150, accessible `A1` & `A12`).
  - `Arcade Screening Room` (`ROOM_1`, `ROOM_2`): `7 × 8 = 56` seats each (`aisleAfterSeat = 4`, Classic `A–B` +₹0, Premium `C–E` +₹70, Royal `F–G` +₹150, accessible `A1` & `A8`).
- **Pricing & Selectability:** Every seat's persisted `price_inr` equals `showtimes.base_price_inr + auditorium_seats.price_surcharge_inr`. `startingAvailablePriceInr` equals the cheapest currently `AVAILABLE` seat price when `bookable == true`, or `null` when `!bookable` (elapsed, `SOLD_OUT`, `0` available seats, or missing/incomplete inventory). A seat has `selectable = true` only if `status == AVAILABLE` **and** `bookable == true`.
- **Cross-Endpoint Consistency:** `/api/v1/movies`, `/api/v1/movies/{slug}`, `/api/v1/cinemas`, `/api/v1/cinemas/{slug}`, `/api/v1/showtimes`, `/api/v1/showtimes/{id}`, and `/api/v1/showtimes/{id}/seats` all derive `bookable`, `bookableShowtimeCount`, and advertised starting INR prices from PostgreSQL `showtime_seat_inventory`. Uninitialized or all-blocked screenings are never advertised as bookable.
- **Read-Only Guarantee:** Public `GET` endpoints never create or mutate rows. Initialization happens explicitly in `SeatInventoryInitializationService` / `LocalShowtimeFixtureSeeder` (`local` profile).
- **Local Fixture Startup & Midnight Rollover:** `LocalShowtimeFixtureSeeder` executes deterministically (`Catalog/Auditoriums → Physical Seats → Showtimes → Inventory`) using PostgreSQL `ON CONFLICT DO NOTHING` for safe concurrent startup, seeds deterministic visual `BLOCKED` seats only when initializing brand-new demo inventory, and tops up `today + 3` IST at `00:00:05` IST via `@Scheduled` in `local` profile.

### Phase 5.3A Discovery Query Parameters & Ordering

- **`GET /api/v1/movies`**: `q` (title substring), `status` (`now-showing` / `coming-soon` / enum), `genre`, `language`, `sort` (`title-asc` [default], `title-desc`, `runtime-asc`, `runtime-desc` with deterministic `title` + `publicId` tie-breakers).
- **`GET /api/v1/cinemas`**: `q` (name substring), `area`, `format` (`70mm`, `35mm`, `IMAX`, `2D`), `sort` (`name-asc` [default], `name-desc` with `publicId` tie-breaker).
- **`GET /api/v1/showtimes`**: `date` (strict `YYYY-MM-DD`, filtered `[00:00 IST, next day 00:00 IST)`), `movie` (slug or publicId), `cinema` (slug or publicId), `format` (`70mm`, `35mm`, `IMAX`, `2D`). Ordered chronologically by `startsAt ASC, publicId ASC`. Unmatched valid filters return `200 OK` with empty collections; `basePriceInr` exposes screening base tariff while `startingAvailablePriceInr` / `priceInr` for bookable slots reflect the cheapest selectable inventory seat (`null` when unbookable). Malformed query parameters return `400 INVALID_QUERY_PARAMETER`.

## Cookie & Browser Request Sequence

### Cookie Configuration (Local HTTP vs Deployed HTTPS)
- **Local HTTP (`http://localhost:5173` → `http://localhost:8080`):**
  - `server.servlet.session.cookie.name=FLICKSEAT_SESSION`
  - `server.servlet.session.cookie.http-only=true`
  - `SESSION_COOKIE_SAME_SITE=lax` (`localhost` across ports is same-site, allowing credentialed `fetch`)
  - `SESSION_COOKIE_SECURE=false` (plain HTTP on loopback)
- **Deployed HTTPS (`https://app.example.com` → `https://api.example.com`):**
  - `SESSION_COOKIE_SECURE=true`
  - `SESSION_COOKIE_SAME_SITE=none` (required if frontend & API are on distinct domains) or `lax` if under the same site.

### Required Browser Request Sequence
All browser calls must include `credentials: 'include'`. Every mutating `POST` must send the `X-CSRF-TOKEN` header returned by `GET /api/v1/auth/csrf`:

1. **Fetch initial CSRF token:** `GET /api/v1/auth/csrf` → saves `token` (`T1`) and sets anonymous `FLICKSEAT_SESSION` cookie (`S1`).
2. **Register customer (optional):** `POST /api/v1/auth/register` with header `X-CSRF-TOKEN: T1` and `{ email, password }` → `201 Created` (`role` is always `CUSTOMER`; user is **not** logged in yet).
3. **Login:** `POST /api/v1/auth/login` with header `X-CSRF-TOKEN: T1` and `{ email, password }` → `200 OK`, **rotates** session ID (`S1 → S2` in `SPRING_SESSION`) and **rotates/invalidates** `T1`.
4. **Refresh CSRF token after login:** `GET /api/v1/auth/csrf` (with `S2` cookie) → returns fresh token `T2`. (Reusing `T1` after login returns `403 CSRF_TOKEN_INVALID`.)
5. **Inspect current user:** `GET /api/v1/auth/me` (with `S2` cookie) → `200 OK` `{ id, email, role, createdAt }`.
6. **Logout:** `POST /api/v1/auth/logout` with header `X-CSRF-TOKEN: T2` (and `S2` cookie) → `204 No Content`, deletes `S2` from PostgreSQL and expires `FLICKSEAT_SESSION`.
7. **Post-logout CSRF refresh:** If logging in again in the same tab, call `GET /api/v1/auth/csrf` to obtain a fresh session + `T3` before calling `POST /api/v1/auth/login`.

## Testing & Verification

```bash
cd backend
./mvnw verify    # Runs all unit + Testcontainers PostgreSQL integration + migration tests + packages JAR
```

## Security & Transactional Boundaries

- Public signup always assigns `CUSTOMER`; `ADMIN` accounts are never created via public endpoints.
- Errors from both MVC and Spring Security filters use consistent RFC 9457 `ProblemDetail` responses with no stack traces, password hashes, internal database primary keys, or SQL internals.
- Frontend hold/booking checkout integration (`Phase 5.6`), real payment gateway processing, and admin CRUD endpoints remain deferred to later phases.
