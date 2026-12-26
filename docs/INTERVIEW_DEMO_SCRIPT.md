# FlickSeat — Interview Demo Script & Walkthroughs

Use these structured talking tracks depending on how much time the interviewer gives you.

---

## 1. 60-Second Project Introduction

> "FlickSeat is a full-stack Movie Reservation System I built with **Java 21, Spring Boot 3.4.5, PostgreSQL 16, React 19, and TypeScript**, deployed on **Render Free + Neon Free PostgreSQL** via a single-origin multi-stage Docker build.
>
> Rather than building a generic CRUD template, I focused on two engineering priorities: **transactional concurrency safety** and **security hygiene**. Two customers cannot reserve the same seat—the backend uses PostgreSQL row-level `FOR UPDATE` locking in a strict global lock order (`users -> seat_holds -> showtime_seat_inventory`), 5-minute temporary seat holds with lazy plus scheduled expiration, and `Idempotency-Key` SHA-256 verification to prevent duplicate bookings. Authentication uses Postgres-backed `HttpOnly` sessions (`FLICKSEAT_SESSION`), CSRF tokens, BCrypt hashing, and strict `CUSTOMER` vs `ADMIN` role separation, tested by 75 Spring Boot/Testcontainers integration tests and 101 frontend tests."

---

## 2. 2-Minute Technical Explanation

1. **Architecture (30s):** Modular monolith in Spring Boot (`auth`, `catalog`, `cinema`, `showtime`, `inventory`, `hold`, `booking`, `admin`) serving a single-origin React SPA. Flyway (`V1`–`V8`) manages schema migrations separately from local dev seeds (`db/devdata`).
2. **Core Concurrency Challenge (45s):** Selecting seats creates a 5-minute `ACTIVE` hold in `HoldService` via `TransactionTemplate` (`PROPAGATION_REQUIRES_NEW` + 3-attempt contention retry + 3s `lock_timeout`). Locks always acquire in `users -> seat_holds -> showtime_seat_inventory` (`ORDER BY id ASC`) to prevent deadlocks. Expired holds are reclaimed both by `HoldExpirationService` (`FOR UPDATE SKIP LOCKED`) and lazily inside lock boundaries so correctness holds even on scale-to-zero DB tiers.
3. **Checkout, Idempotency & Security (45s):** Confirming a hold converts seats to `BOOKED` and persists an immutable `DEMO` booking (`No payment collected`), backed by `Idempotency-Key` replay checks (`24h` TTL). Cookies are `HttpOnly`, `Secure`, `SameSite=Lax`, rotated on login alongside CSRF tokens, and `/api/v1/admin/**` strips all customer PII from booking inspections.

---

## 3. Five-Minute Timed Live Demo

*(Tip: Use a local Docker + `local` profile session for instant zero-cold-start responsiveness during live interviews, and keep `https://flickseat.onrender.com` open as the live deployed URL.)*

### `0:00 – 0:45` · Problem & Application Overview
- Show the **Homepage** (`docs/screenshots/home.png`).
- Introduce the stack (`Java 21 / Spring Boot / PostgreSQL / React / TypeScript`) and highlight the tactile paper/ticket editorial design language and single-origin Docker architecture.

### `0:45 – 1:30` · Movie Discovery & Film Details
- Open **`/movies`** (`docs/screenshots/movies.png`): toggle `Now Showing` / `Coming Soon`, type in the title search, and mention request deduplication + `AbortController` stale-response protection in `useDiscoveryQuery`.
- Click a `Now Showing` film -> **`/movies/:slug`** (`docs/screenshots/movie-detail.png`): point out the 16 original 2:3 SVG posters, `Asia/Kolkata` date tabs, and live auditorium availability indicators (`Filling fast`, `Sold out`, `Elapsed`).

### `1:30 – 2:30` · Cinemas, Showtimes & Interactive Seat Selection
- Open **`/cinemas`** (`docs/screenshots/cinemas.png`) -> click an upcoming showtime slot to enter **`/booking/:showId`** (`docs/screenshots/seat-selection.png`).
- Select 2 seats (e.g., `D5`, `D6`), point out the **6 distinct seat states** (`Available`, `Selected`, `Accessible`, `Held`, `Booked`, `Blocked`), backend-computed per-seat INR prices (`base_price_inr + price_surcharge_inr`), and the 6-seat hold cap.
- Mention mobile responsiveness (`docs/screenshots/mobile-seat-selection.png`): internal horizontal scroll + sticky bottom bar.

### `2:30 – 3:30` · Temporary Hold, DEMO Confirmation & My Bookings
- Sign in as a **local `CUSTOMER`** test user -> click **Hold seats (2)** (`POST /api/v1/showtimes/{id}/holds` with `Idempotency-Key` + `X-CSRF-TOKEN`).
- On **`/booking/:showId/review`** (`docs/screenshots/booking-review.png`), highlight the server-synced 5:00 countdown and `DEMO checkout — no payment collected` checkbox.
- Confirm booking -> **`/booking/:showId/confirmation/:bookingId`** (`docs/screenshots/booking-confirmation.png`) -> reload page to prove PostgreSQL persistence -> open **`/my-bookings`** (`docs/screenshots/my-bookings.png`).
- Briefly revisit `/booking/:showId` to show those seats are now disabled as `Booked`.

### `3:30 – 4:30` · Admin Dashboard & Role Separation
- Log out -> sign in as a **local `ADMIN`** user -> open **`/admin`** (`docs/screenshots/admin-dashboard.png`).
- Walk through the 9 aggregate KPI cards (explicitly distinguishing `DEMO ticket subtotal` from real revenue), show Movies / Showtimes overlap validation (`409`), and open **`/admin/bookings`** to demonstrate zero customer PII exposure.

### `4:30 – 5:00` · Engineering Highlight & Wrap-Up
- Summarize the **Level 1 -> 2 -> 3 pessimistic lock ordering** + **lazy hold expiration** + **Testcontainers concurrent integration tests (`75` backend + `101` frontend)** and invite deep-dive questions.

---

## 4. Ten-Minute Deep Technical Walkthrough Outline

1. **Minutes 0–2:** Request lifecycle from browser -> `SecurityConfig` (`spaHtmlNavigationMatcher`, CSRF, `spring-session-jdbc`) -> controller -> `ProblemDetail` error handling.
2. **Minutes 2–5:** Open [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java) and [`BookingService.java`](../backend/src/main/java/com/flickseat/booking/BookingService.java) side-by-side: walk through `TransactionTemplate` retries, `set_config('lock_timeout', ...)`, `Level 1 -> 2 -> 3` lock acquisition order, SHA-256 `Idempotency-Key` checks, and `HoldExpirationService` (`FOR UPDATE SKIP LOCKED`).
3. **Minutes 5–7:** Open Flyway `V1`–`V8` migrations & `SeatInventoryInitializationService` (`ON CONFLICT DO NOTHING`, `Math.addExact`, `open-in-view: false`, `CinemaTime`).
4. **Minutes 7–9:** Open `Phase55SeatHoldIntegrationTest` / `Phase66SecurityHardeningIntegrationTest` (Testcontainers Postgres 16) + frontend `useDiscoveryQuery` / `authClient.ts` / `vite.config.ts`.
5. **Minutes 9–10:** Discuss production trade-offs on Render/Neon Free (HikariCP pool sizing, cold starts, DEMO limitations) and how FlickSeat would scale (Redis session/cache, SSE seat updates, payment state machine).
