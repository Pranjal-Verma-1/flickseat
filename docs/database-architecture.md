# FlickSeat Database Architecture (Phase 5.5B)

## Migration Strategy

- **Schema Owner:** Flyway (`classpath:db/migration`) owns every DDL change (`V1`, `V3`, `V4`, `V6`, `V7`, `V8`).
- **JPA Setting:** Hibernate runs with `spring.jpa.hibernate.ddl-auto=validate`, guaranteeing entity mappings match applied PostgreSQL tables without implicit schema mutation.
- **Migration Order & Seeds:**
  - Schema migrations: `V1__core_catalog_and_screening_schema.sql`, `V3__users_and_sessions.sql`, `V4__discovery_catalog_constraints_and_metadata.sql`, `V6__showtime_seat_inventory.sql`, `V7__transactional_seat_holds.sql`, `V8__persistent_bookings.sql`.
  - Optional development demo data: `classpath:db/devdata/V2__local_demo_seed.sql`, `classpath:db/devdata/V5__complete_local_catalog_fixtures.sql` (activated only when the `local` Spring profile is active).
  - Applied checksums for `V1` through `V7` remain strictly preserved. Both schema-only (`V1 → V3 → V4 → V6 → V7 → V8`) and upgraded local databases (`V1 → V2 → V3 → V4 → V5 → V6 → V7 → V8`) validate and survive restarts cleanly.

---

## Core Implemented Schema (Through Phase 5.5B)

1. **`movies`** — Film catalog metadata (`public_id UNIQUE`, `slug UNIQUE`, `duration_minutes > 0`, `release_status IN ('NOW_SHOWING', 'COMING_SOON')`, `cast_members`, `supported_formats`).
2. **`cinemas`** — Venue metadata (`public_id UNIQUE`, `slug UNIQUE`, `short_code` unique partial index, `area` index, `amenities`, `timezone` defaulting to `'Asia/Kolkata'`).
3. **`auditoriums`** — Hall configurations scoped to a cinema (`uq_auditoriums_cinema_code (cinema_id, code)` and `uq_auditoriums_cinema_id_id (cinema_id, id)`), storing row/seat geometry and aisle offset.
4. **`auditorium_seats`** — Authoritative physical blueprint seats belonging to an auditorium:
   - Stable non-PK public identifier: `public_id VARCHAR(80) NOT NULL UNIQUE` (e.g., `seat-lumiere-hall-01-a1`).
   - Physical coordinates: `uq_auditorium_seats_coords (auditorium_id, row_label, seat_number)`, `uq_auditorium_seats_code (auditorium_id, seat_code)`, `uq_auditorium_seats_auditorium_id_id (auditorium_id, id)`.
   - Attributes: `category IN ('CLASSIC', 'PREMIUM', 'ROYAL')`, non-negative integer `price_surcharge_inr` (`0`, `70`, `150`), `is_accessible`, `is_active`.
   - Physical seats represent auditorium hardware and never store per-screening availability.
5. **`showtimes`** — Scheduled UTC `TIMESTAMPTZ` screenings referencing `movies`, `cinemas`, and `auditoriums`, enforcing `fk_showtimes_cinema_auditorium (cinema_id, auditorium_id)`, `uq_showtimes_auditorium_id_id (auditorium_id, id)`, `ends_at > starts_at`, and non-negative `base_price_inr`.
6. **`showtime_seat_inventory`** — Authoritative per-showtime seat inventory materialized from the screening's physical auditorium seats (`V6`):
   - **Uniqueness:** `uq_ssi_showtime_seat UNIQUE (showtime_id, auditorium_seat_id)`.
   - **Auditorium Consistency:** Composite foreign keys `fk_ssi_showtime_auditorium (auditorium_id, showtime_id) REFERENCES showtimes (auditorium_id, id)` and `fk_ssi_seat_auditorium (auditorium_id, auditorium_seat_id) REFERENCES auditorium_seats (auditorium_id, id)` make cross-auditorium seat inventory impossible at the PostgreSQL layer.
   - **Deletion Policy (`ON DELETE RESTRICT`):** Every foreign key on `showtime_seat_inventory` (`showtime_id`, `auditorium_id`, `auditorium_seat_id`, `active_hold_id`, and composite FKs) uses `ON DELETE RESTRICT` so screenings, halls, holds, or physical seats cannot be silently cascade-deleted.
   - **Status, Hold Ownership & Booking Transitions (`V6` + `V7` + `V8`):** `status IN ('AVAILABLE', 'BLOCKED', 'HELD', 'BOOKED')`, `active_hold_id` referencing `seat_holds(id)`, `fk_ssi_hold_same_showtime` enforcing hold/inventory same-showtime agreement, `chk_ssi_hold_ownership` enforcing `(status = 'HELD' AND active_hold_id IS NOT NULL) OR (status IN ('AVAILABLE', 'BLOCKED', 'BOOKED') AND active_hold_id IS NULL)`, trigger `trg_ssi_enforce_booked_transitions` enforcing `HELD → BOOKED` only after matching `CONFIRMED` `bookings`/`booking_items` exist and blocking `BOOKED → AVAILABLE/HELD/BLOCKED`, `price_inr >= 0` (`showtimes.base_price_inr + auditorium_seats.price_surcharge_inr`), and `version BIGINT NOT NULL DEFAULT 0`.
   - **Indexes:** `idx_ssi_showtime_status (showtime_id, status)`, `idx_ssi_auditorium_seat (auditorium_seat_id)`, and `idx_ssi_active_hold (active_hold_id) WHERE active_hold_id IS NOT NULL`.
7. **`seat_holds`**, **`seat_hold_items`**, & **`hold_idempotency_records`** (`V7` + `V8`):
   - `seat_holds`: persistent holds (`public_id UNIQUE`, `user_id`, `showtime_id`, `status IN ('ACTIVE', 'RELEASED', 'EXPIRED', 'CONFIRMED')`, `ticket_subtotal_inr >= 0`, `expires_at > created_at`, mutually exclusive `released_at` / `confirmed_at` via `chk_seat_holds_terminal_timestamps`, partial unique index `uq_seat_holds_active_user_showtime ON seat_holds (user_id, showtime_id) WHERE status = 'ACTIVE'`).
   - `seat_hold_items`: immutable per-seat price snapshots linked via composite FKs to both `seat_holds (showtime_id, id)` and `showtime_seat_inventory (showtime_id, id)` with `ON DELETE RESTRICT`.
   - `hold_idempotency_records`: scoped by `UNIQUE (user_id, operation, idempotency_key)` storing canonical SHA-256 `request_hash` (`64` hex chars) and resulting `hold_id` without storing cookies, passwords, or CSRF tokens.
8. **`bookings`**, **`booking_items`**, & **`booking_idempotency_records`** (`V8`):
   - `bookings`: persistent confirmed demo bookings (`public_id UNIQUE`, `hold_id UNIQUE`, `fk_bookings_hold_showtime`, `status = 'CONFIRMED'`, `checkout_mode = 'DEMO'`, `seat_count BETWEEN 1 AND 6`, `ticket_subtotal_inr >= 0`, historical movie/cinema/auditorium/starts_at/format/language snapshots, `confirmed_at`). Indexed on `(user_id, confirmed_at DESC, id DESC)` for deterministic history pagination.
   - `booking_items`: immutable per-seat snapshots (`UNIQUE (showtime_seat_inventory_id)` guaranteeing at most one confirmed booking item per screening seat, composite FKs to `bookings (showtime_id, id)` and `showtime_seat_inventory (showtime_id, id)`). All FKs enforce `ON DELETE RESTRICT`.
   - `booking_idempotency_records`: scoped by `UNIQUE (user_id, operation, idempotency_key)` (`OPERATION_CONFIRM_HOLD`) storing canonical SHA-256 `request_hash` and `booking_id`.
9. **`users`**, **`SPRING_SESSION`**, & **`SPRING_SESSION_ATTRIBUTES`** — Customer/admin credentials (`V3`) and JDBC HTTP session persistence.

---

## Entity Relationship Diagram

```mermaid
erDiagram
    MOVIES ||--o{ SHOWTIMES : schedules
    CINEMAS ||--o{ AUDITORIUMS : houses
    CINEMAS ||--o{ SHOWTIMES : hosts
    AUDITORIUMS ||--o{ AUDITORIUM_SEATS : defines
    AUDITORIUMS ||--o{ SHOWTIMES : screens
    AUDITORIUMS ||--o{ SHOWTIME_SEAT_INVENTORY : scopes
    SHOWTIMES ||--o{ SHOWTIME_SEAT_INVENTORY : initializes
    AUDITORIUM_SEATS ||--o{ SHOWTIME_SEAT_INVENTORY : backs
    USERS ||--o{ SEAT_HOLDS : places
    SHOWTIMES ||--o{ SEAT_HOLDS : scopes
    SEAT_HOLDS ||--o{ SHOWTIME_SEAT_INVENTORY : holds
    SEAT_HOLDS ||--o{ SEAT_HOLD_ITEMS : snapshots
    SHOWTIME_SEAT_INVENTORY ||--o{ SEAT_HOLD_ITEMS : references
    USERS ||--o{ HOLD_IDEMPOTENCY_RECORDS : scopes
    SEAT_HOLDS ||--o{ HOLD_IDEMPOTENCY_RECORDS : resolves
    USERS ||--o{ BOOKINGS : owns
    SHOWTIMES ||--o{ BOOKINGS : fulfills
    SEAT_HOLDS ||--|| BOOKINGS : confirms
    BOOKINGS ||--o{ BOOKING_ITEMS : snapshots
    SHOWTIME_SEAT_INVENTORY ||--o| BOOKING_ITEMS : binds
    USERS ||--o{ BOOKING_IDEMPOTENCY_RECORDS : scopes
    BOOKINGS ||--o{ BOOKING_IDEMPOTENCY_RECORDS : resolves
    SPRING_SESSION ||--o{ SPRING_SESSION_ATTRIBUTES : stores

    MOVIES {
        bigint id PK
        varchar public_id UK
        varchar slug UK
        varchar title
        integer duration_minutes
        varchar release_status
    }

    CINEMAS {
        bigint id PK
        varchar public_id UK
        varchar slug UK
        varchar short_code UK
        varchar name
        varchar area
        varchar timezone
    }

    AUDITORIUMS {
        bigint id PK
        bigint cinema_id FK
        varchar code
        varchar name
        integer total_rows
        integer seats_per_row
        integer aisle_after_seat
    }

    AUDITORIUM_SEATS {
        bigint id PK
        varchar public_id UK
        bigint auditorium_id FK
        varchar seat_code
        varchar row_label
        integer row_index
        integer seat_number
        varchar category
        integer price_surcharge_inr
        boolean is_accessible
        boolean is_active
    }

    SHOWTIMES {
        bigint id PK
        varchar public_id UK
        bigint movie_id FK
        bigint cinema_id FK
        bigint auditorium_id FK
        timestamptz starts_at
        timestamptz ends_at
        varchar format
        integer base_price_inr
        varchar availability_status
    }

    SHOWTIME_SEAT_INVENTORY {
        bigint id PK
        bigint showtime_id FK
        bigint auditorium_id FK
        bigint auditorium_seat_id FK
        bigint active_hold_id FK
        varchar status
        integer price_inr
        bigint version
        timestamptz created_at
        timestamptz updated_at
    }

    SEAT_HOLDS {
        bigint id PK
        varchar public_id UK
        bigint user_id FK
        bigint showtime_id FK
        varchar status
        integer ticket_subtotal_inr
        timestamptz created_at
        timestamptz expires_at
        timestamptz released_at
        timestamptz confirmed_at
    }

    BOOKINGS {
        bigint id PK
        varchar public_id UK
        bigint user_id FK
        bigint showtime_id FK
        bigint hold_id UK
        varchar status
        varchar checkout_mode
        integer seat_count
        integer ticket_subtotal_inr
        varchar movie_title
        varchar cinema_name
        timestamptz showtime_starts_at
        timestamptz confirmed_at
    }

    BOOKING_ITEMS {
        bigint id PK
        bigint booking_id FK
        bigint showtime_id FK
        bigint showtime_seat_inventory_id UK
        varchar seat_public_id
        varchar seat_code
        varchar category
        integer price_inr
    }

    BOOKING_IDEMPOTENCY_RECORDS {
        bigint id PK
        bigint user_id FK
        varchar operation
        varchar idempotency_key
        varchar hold_public_id
        varchar request_hash
        bigint booking_id FK
        timestamptz expires_at
    }

    SEAT_HOLD_ITEMS {
        bigint id PK
        bigint hold_id FK
        bigint showtime_id FK
        bigint showtime_seat_inventory_id FK
        varchar seat_public_id
        varchar seat_code
        varchar category
        integer price_inr
    }

    HOLD_IDEMPOTENCY_RECORDS {
        bigint id PK
        bigint user_id FK
        varchar operation
        varchar idempotency_key
        varchar request_hash
        bigint hold_id FK
        timestamptz expires_at
    }

    USERS {
        bigint id PK
        varchar public_id UK
        varchar email UK
        varchar password_hash
        varchar role
        timestamptz created_at
    }

    SPRING_SESSION {
        char36 primary_id PK
        char36 session_id UK
        bigint creation_time
        bigint last_access_time
        bigint expiry_time
        varchar principal_name
    }

    SPRING_SESSION_ATTRIBUTES {
        char36 session_primary_id PK
        varchar attribute_name PK
        bytea attribute_bytes
    }
```

---

## Inventory Initialization & Concurrency Preparation (Phase 5.5 Roadmap)

### Initialization Lifecycle (Phase 5.4A)
1. **Deterministic Seed Order (`local` profile):** Catalog & Auditoriums (`V2`, `V5`) → Physical seats (`PhysicalSeatInitializationService`, `ON CONFLICT (auditorium_id, row_label, seat_number) DO NOTHING`) → Rolling `[today..today+3]` IST Showtimes (`ON CONFLICT (public_id) DO NOTHING`) → Showtime Inventory (`SeatInventoryInitializationService`, `INSERT INTO showtime_seat_inventory (...) SELECT ... ON CONFLICT (showtime_id, auditorium_seat_id) DO NOTHING`).
2. **Idempotency & Price Stability:** Re-running initialization preserves existing row states and prices without overwriting prior rows or resetting `BLOCKED` seats.
3. **Read-Only Public Reads:** `GET /api/v1/showtimes/{id}/seats` executes strictly in a `@Transactional(readOnly = true)` transaction and never lazily inserts rows. Incomplete or missing inventory fails explicitly with HTTP `409 Conflict` (`SEAT_INVENTORY_UNAVAILABLE`).

### Implemented Transactional Hold & Booking Confirmation Strategy (Phase 5.5A – 5.5B)
1. **Strict Global Pessimistic Lock Order:** Every write path across holds, releases, cleanup, and confirmations acquires PostgreSQL row locks strictly in global order: **Level 1 (`users` row `FOR UPDATE`)** → **Level 2 (`seat_holds` rows `ORDER BY id ASC FOR UPDATE` or `FOR UPDATE SKIP LOCKED` during batch cleanup)** → **Level 3 (`showtime_seat_inventory` rows via a single `ORDER BY id ASC FOR UPDATE OF inv` query)**. Bounded `SET LOCAL lock_timeout` (`3000ms` default) + up to 3 attempts return `503 RESERVATION_CONTENTION` if lock waits remain saturated.
2. **Atomic Multi-Seat Hold Creation (`POST /api/v1/showtimes/{showtimeId}/holds`):** Inside `PROPAGATION_REQUIRES_NEW`, expired candidate holds touching the customer or requested seats are reclaimed first, then all 1–6 unique requested seats are validated under `FOR UPDATE OF inv`. Any `BLOCKED`, `BOOKED`, or active `HELD` seat aborts atomically with `409 SEAT_UNAVAILABLE` (`conflictingSeats`), leaving zero holds or partial locks.
3. **Expiration & Read-Only Effective Expiry:** Hold duration defaults to `PT5M` capped at `showtimes.starts_at`. Public read queries (`GET /api/v1/showtimes/{id}/seats`, discovery APIs, and `GET /api/v1/holds/{holdId}`) treat `now >= expiresAt` on `ACTIVE` holds as effectively `EXPIRED` / `AVAILABLE` without issuing database writes. Scheduled batch cleanup (`HoldExpirationService`, `FOR UPDATE SKIP LOCKED`) transitions lapsed `ACTIVE` holds cleanly and never reverts `CONFIRMED` holds or `BOOKED` inventory.
4. **Atomic Booking Confirmation (`POST /api/v1/holds/{holdId}/confirm`):** Inside `PROPAGATION_REQUIRES_NEW` under Level 1 → Level 2 → Level 3 locks, validates owner, `ACTIVE` status, `now < expiresAt`, `startsAt > now`, 1–6 items, and persisted price/subtotal consistency; inserts `bookings` + `booking_items`, transitions all held inventory rows `HELD → BOOKED` (enforced by PostgreSQL trigger `trg_ssi_enforce_booked_transitions`), marks `seat_holds.status = 'CONFIRMED'` with `confirmed_at`, and persists `booking_idempotency_records`. Modeled as demo checkout (`checkout_mode = 'DEMO'`, no payment gateway captured, no frontend ₹25 demo fee stored).

---

## Timezone & Money Conventions
- **Timestamps:** PostgreSQL persists all timestamps in UTC (`TIMESTAMPTZ`); Hibernate binds `hibernate.jdbc.time_zone: UTC`. Indian cinema business dates derive explicitly via `CinemaTime.toBusinessDate(instant, ZoneId.of("Asia/Kolkata"))`.
- **Money:** All monetary fields (`base_price_inr`, `price_surcharge_inr`, `price_inr`) are non-negative `INTEGER` INR amounts with zero floating-point drift. Seat prices equal `showtimes.base_price_inr + auditorium_seats.price_surcharge_inr` (`+₹0` Classic, `+₹70` Premium, `+₹150` Royal). Convenience/demo fees and tax calculations remain outside persisted inventory rows.
