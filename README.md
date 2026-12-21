# FlickSeat

**Tagline:** *Your seat. Your story.*

FlickSeat is a full-stack Movie Reservation System combining an editorial React + TypeScript storefront with a Java 21 / Spring Boot / PostgreSQL backend foundation.

## Project Architecture

```text
FlickSeat/
├── frontend/   # React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Motion, Lucide React (Phases 1–5.4B)
├── backend/    # Java 21, Spring Boot 3.4.5, Spring Data JPA, Flyway, PostgreSQL 16 (Phase 5.4A Seat Inventory, Discovery & Auth)
└── docs/       # System architecture, design system, assets, and database ERD
```

### Frontend Integration Boundary (Current State)
- **Live Backend-Backed (Phases 5.2B, 5.3B & 5.4B):** Customer registration/session auth (`/api/v1/auth/*`), movie/cinema/showtime discovery (`/api/v1/movies*`, `/api/v1/cinemas*`, `/api/v1/showtimes*`), and live PostgreSQL auditorium seat layouts, availability, and persisted per-seat INR pricing (`/api/v1/showtimes/{id}/seats`).
- **Local Demo Checkout Boundary:** Seat selection drafts (`Draft v2`, stored with backend public seat IDs and price baselines) and simulated demo confirmations (`sessionStorage` stubs + illustrative ₹25/seat demo fee) remain client-side until Phase 5.5 introduces transactional PostgreSQL `seat_holds`, `bookings`, and `booking_seats`.

## Prerequisites

- **Frontend:** Node.js 20+ & npm
- **Backend:** Java 21 JDK, Docker Desktop (or native PostgreSQL 16+)

## Local Development

### 1. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

Frontend verification:
```bash
cd frontend
npm test
npm run typecheck
npm run build
```

### 2. PostgreSQL & Backend (`http://localhost:8080`)
Start PostgreSQL via Docker Compose (see [Backend README](backend/README.md#postgresql-local-development) for native PostgreSQL setup):
```bash
cd backend
cp .env.example .env
docker compose up -d
```

Run the Spring Boot API with the `local` profile:
```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

Verify endpoints:
```bash
curl http://localhost:8080/api/v1/health
curl http://localhost:8080/api/v1/version
curl http://localhost:8080/actuator/health
```

Backend verification:
```bash
cd backend
./mvnw test
./mvnw verify
```

## Database & Timezone Strategy

- **Migrations:** Flyway (`V1__core_catalog_and_screening_schema.sql`, `V3__users_and_sessions.sql`, `V4__discovery_catalog_constraints_and_metadata.sql`, `V6__showtime_seat_inventory.sql`, `V7__transactional_seat_holds.sql`, `V8__persistent_bookings.sql`) owns schema creation for `movies`, `cinemas`, `auditoriums`, `auditorium_seats`, `showtimes`, `showtime_seat_inventory`, `seat_holds`, `seat_hold_items`, `hold_idempotency_records`, `bookings`, `booking_items`, `booking_idempotency_records`, `users`, `spring_session`, and `spring_session_attributes`. Optional local demo catalog data (`V2__local_demo_seed.sql`, `V5__complete_local_catalog_fixtures.sql`) activates only with `-Dspring-boot.run.profiles=local`. Hibernate runs in `ddl-auto=validate` mode.
- **Timezones:** All timestamps persist in UTC (`TIMESTAMPTZ`). Cinema calendar dates derive explicitly in `Asia/Kolkata`.
- **Money:** All ticket pricing and surcharges are integer INR values (`base_price_inr + price_surcharge_inr`).
- **Schema Diagram:** See [Database Architecture](docs/database-architecture.md) for the Mermaid ERD and Phase 5.5A–5.5B transactional hold and booking strategy.

## Current Security Boundaries

Phase 5.2 implements customer registration, BCrypt password hashing, JDBC-backed `HttpOnly` session cookies with session ID rotation on login, `HttpSessionCsrfTokenRepository` CSRF protection, credentialed CORS for `http://localhost:5173`, `CUSTOMER` / `ADMIN` authorization boundaries, and `ProblemDetail` security error responses. Phases 5.5A–5.5B add authenticated `CUSTOMER`-scoped transactional seat holds (`/api/v1/showtimes/{showtimeId}/holds`, `/api/v1/holds/{holdId}`) and persistent demo booking confirmations (`/api/v1/holds/{holdId}/confirm`, `/api/v1/bookings`, `/api/v1/bookings/{bookingId}`) with pessimistic PostgreSQL locking, expiration, `BOOKED` inventory ownership enforcement, and `Idempotency-Key` protection. Frontend hold/booking checkout wiring, real payment integration, and admin CRUD arrive in Phase 5.6+.

## Documentation

- [System Architecture](docs/architecture.md)
- [Database Architecture & ERD](docs/database-architecture.md)
- [Backend Guide](backend/README.md)
- [Design System](docs/design-system.md)
- [Asset Licensing & Sources](docs/assets.md)
