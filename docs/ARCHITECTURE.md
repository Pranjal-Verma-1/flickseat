# FlickSeat System Architecture

FlickSeat is a modular monolith web application built with **React 19 + TypeScript + Vite + Tailwind CSS v4** on the frontend and **Java 21 + Spring Boot 3.4.5 + Spring Security + Spring Data JPA + Flyway + PostgreSQL 16** on the backend.

In production, the root multi-stage [`Dockerfile`](../Dockerfile) builds `frontend/dist` with `VITE_API_BASE_URL=/` and embeds it into the Spring Boot JAR (`src/main/resources/static/`) so browser UI, `/api/v1/**`, and `/actuator/health` are served from a **single HTTPS origin** (`https://flickseat.onrender.com`).

---

## 1. Overall System Architecture

```mermaid
flowchart LR
    Browser["Browser SPA (React 19 + TypeScript)"]
    Proxy["Render HTTPS Reverse Proxy"]

    subgraph App["Spring Boot 3.4.5 Modular Monolith (Java 21)"]
        direction TB
        Sec["SecurityConfig + WebCorsConfig"]
        SPA["SpaForwardController (HTML fallback)"]
        Ctrl["REST Controllers (auth, catalog, cinema, showtime, inventory, hold, booking, admin)"]
        Svc["Transactional Services (HoldService, BookingService, HoldExpirationService)"]
        Repo["Spring Data JPA + JdbcTemplate Repositories"]
    end

    DB[("PostgreSQL 16 (Neon Free / Docker)")]

    Browser -->|"HTTPS + HttpOnly Cookie + X-CSRF-TOKEN"| Proxy
    Proxy -->|"Forwarded Headers"| Sec
    Sec -->|"Permitted HTML GET"| SPA
    Sec -->|"Authenticated / Role-Gated API"| Ctrl
    Ctrl --> Svc
    Svc --> Repo
    Repo -->|"Flyway V1-V8 + FOR UPDATE Locks"| DB
```

### Package & Module Boundaries (`backend/src/main/java/com/flickseat/`)
- **`auth`**: `AuthController`, `AuthService`, `FlickSeatUserDetailsService`, `FlickSeatUserPrincipal`, `UserEntity`, `UserRepository`, `UserRole`
- **`catalog` & `cinema` & `showtime`**: `MovieController`, `MovieCatalogService`, `CinemaController`, `CinemaCatalogService`, `ShowtimeController`, `ShowtimeDiscoveryService`, `PhysicalSeatInitializationService`
- **`inventory`**: `SeatInventoryController`, `SeatInventoryService`, `SeatInventoryInitializationService`, `ShowtimeSeatInventoryEntity`
- **`hold` & `booking`**: `HoldController`, `HoldService`, `HoldExpirationService`, `BookingController`, `BookingService`, `SeatHoldEntity`, `BookingEntity`
- **`admin`**: `AdminOverviewController`, `AdminMovieController`, `AdminCinemaController`, `AdminShowtimeController`, `AdminBookingController` and their service/DTO layers
- **`config` & `common`**: `SecurityConfig`, `WebCorsConfig`, `SpaForwardController`, `TimeConfig`, `SchedulingConfig`, `AppProperties`, `GlobalExceptionHandler`, `ProblemDetailFactory`, `CinemaTime`

---

## 2. Customer Registration & Authentication Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as LoginPage / RegisterPage (React)
    participant AuthCtrl as AuthController
    participant AuthSvc as AuthService
    participant Sec as SecurityConfig / SessionStrategy
    participant DB as PostgreSQL (users, spring_session)

    User->>UI: Submit email & password
    UI->>AuthCtrl: GET /api/v1/auth/csrf
    AuthCtrl-->>UI: 200 CsrfTokenResponse (X-CSRF-TOKEN)

    alt Registration
        UI->>AuthCtrl: POST /api/v1/auth/register + X-CSRF-TOKEN
        AuthCtrl->>AuthSvc: registerCustomer(RegisterRequest)
        AuthSvc->>DB: INSERT users (role='CUSTOMER', BCrypt hash)
        DB-->>AuthSvc: Saved UserEntity
        AuthSvc-->>UI: 201 AuthUserResponse
    else Login
        UI->>AuthCtrl: POST /api/v1/auth/login + X-CSRF-TOKEN
        AuthCtrl->>AuthSvc: authenticate(LoginRequest)
        AuthSvc->>Sec: AuthenticationManager + BCrypt check
        Sec->>Sec: ChangeSessionIdAuthenticationStrategy + CsrfAuthenticationStrategy
        Sec->>DB: Persist session in spring_session & spring_session_attributes
        Sec-->>UI: 200 AuthUserResponse + Set-Cookie FLICKSEAT_SESSION (HttpOnly, Secure)
    end
```

---

## 3. Movie Discovery & Showtime Flow

```mermaid
flowchart TD
    Visitor["Browser (/movies, /movies/:slug, /cinemas, /cinemas/:slug)"]
    API1["MovieController: GET /api/v1/movies, /api/v1/movies/{slug}"]
    API2["CinemaController: GET /api/v1/cinemas, /api/v1/cinemas/{slug}"]
    API3["ShowtimeController: GET /api/v1/showtimes?date=..."]
    API4["SeatInventoryController: GET /api/v1/showtimes/{id}/seats"]
    CinemaTime["CinemaTime (Asia/Kolkata IST conversion)"]
    Svc["MovieCatalogService / CinemaCatalogService / ShowtimeDiscoveryService / SeatInventoryService"]
    PG[("movies, cinemas, auditoriums, auditorium_seats, showtimes, showtime_seat_inventory")]

    Visitor --> API1 --> Svc
    Visitor --> API2 --> Svc
    Visitor --> API3 --> CinemaTime --> Svc
    Visitor --> API4 --> Svc
    Svc --> PG
```

- On `/movies`, `MoviesPage` fetches `GET /api/v1/movies` once on initial unfiltered load and derives `now-showing` / `coming-soon` tabs cleanly via `deriveTabCatalogFromFullList` (`useMemo`), querying filtered server endpoints only when search, genre, language, or sort options change.
- Public discovery DTOs (`MovieDtos`, `CinemaDtos`, `ShowtimeDtos`, `SeatInventoryDtos`) compute availability (`AVAILABLE`, `FILLING_FAST`, `SOLD_OUT`), `elapsed` status, and `startingAvailablePriceInr` strictly from persisted PostgreSQL records in UTC normalized to `Asia/Kolkata`.

---

## 4. Seat Selection & Temporary Hold Flow

```mermaid
sequenceDiagram
    actor Patron as Customer (ROLE_CUSTOMER)
    participant BookingUI as BookingPage (React)
    participant HoldCtrl as HoldController
    participant HoldSvc as HoldService (TransactionTemplate REQUIRES_NEW)
    participant DB as PostgreSQL (users, seat_holds, showtime_seat_inventory)

    Patron->>BookingUI: Select 1-6 seats & click Hold seats
    BookingUI->>HoldCtrl: POST /api/v1/showtimes/{id}/holds (Idempotency-Key + X-CSRF-TOKEN)
    HoldCtrl->>HoldSvc: createHold(customerPublicId, showtimeId, idempotencyKey, request)
    HoldSvc->>DB: SELECT set_config('lock_timeout', '3000ms', true)
    HoldSvc->>DB: Level 1 - Lock users row (FOR UPDATE)
    HoldSvc->>DB: Check hold_idempotency_records (replay or 409 hash mismatch)
    HoldSvc->>DB: Level 2 - Lock customer ACTIVE holds (if any, expire lapsed or reject 409)
    HoldSvc->>DB: Level 3 - Lock target showtime_seat_inventory rows ORDER BY id ASC (FOR UPDATE OF inv)
    alt All seats AVAILABLE
        HoldSvc->>DB: Update inventory status='HELD', insert seat_holds (ACTIVE, expiresAt=+5m) & hold_idempotency_records
        HoldSvc-->>BookingUI: 201 SeatHoldResponse
    else Seat already HELD, BOOKED, or BLOCKED
        HoldSvc-->>BookingUI: 409 SEAT_UNAVAILABLE (ProblemDetail)
    end
```

---

## 5. Booking Confirmation Flow (`DEMO` Checkout)

```mermaid
sequenceDiagram
    actor Patron as Customer (ROLE_CUSTOMER)
    participant ReviewUI as BookingReviewPage (React)
    participant BookingCtrl as BookingController
    participant BookingSvc as BookingService (TransactionTemplate REQUIRES_NEW)
    participant DB as PostgreSQL (users, seat_holds, showtime_seat_inventory, bookings)

    Patron->>ReviewUI: Acknowledge DEMO notice & confirm
    ReviewUI->>BookingCtrl: POST /api/v1/holds/{holdId}/confirm (Idempotency-Key + X-CSRF-TOKEN)
    BookingCtrl->>BookingSvc: confirmHold(customerPublicId, holdId, idempotencyKey, request)
    BookingSvc->>DB: Check booking_idempotency_records (replay or 409 hash mismatch)
    BookingSvc->>DB: Level 1 - Lock users row
    BookingSvc->>DB: Level 2 - Lock seat_holds row (verify ownership & ACTIVE & expiresAt > now)
    BookingSvc->>DB: Level 3 - Lock showtime_seat_inventory rows ORDER BY id ASC (FOR UPDATE)
    BookingSvc->>DB: Mark inventory status='BOOKED', hold status='CONFIRMED'
    BookingSvc->>DB: Insert bookings (checkoutMode='DEMO', paymentCollected=false) & booking_items
    BookingSvc-->>ReviewUI: 201 BookingResponse (bkg-...)
```

---

## 6. Database Relationship Overview

```mermaid
erDiagram
    users ||--o{ seat_holds : owns
    users ||--o{ bookings : places
    movies ||--o{ showtimes : screens
    cinemas ||--o{ auditoriums : contains
    auditoriums ||--o{ auditorium_seats : defines
    auditoriums ||--o{ showtimes : hosts
    showtimes ||--o{ showtime_seat_inventory : initializes
    auditorium_seats ||--o{ showtime_seat_inventory : maps
    showtimes ||--o{ seat_holds : reserves
    seat_holds ||--o{ seat_hold_items : includes
    showtime_seat_inventory ||--o{ seat_hold_items : locks
    seat_holds ||--o| bookings : converts_to
    showtimes ||--o{ bookings : records
    bookings ||--o{ booking_items : snapshots
```

See [Database Architecture & ERD](database-architecture.md) for exact column types, constraints, and Flyway migration history (`V1`–`V8`).

---

## 7. Admin Authorization Flow

```mermaid
flowchart TD
    Req["HTTP Request to /api/v1/admin/**"]
    SecFilter["SecurityConfig FilterChain: .requestMatchers('/api/v1/admin/**').hasRole('ADMIN')"]
    AuthCheck{"Authenticated Session?"}
    RoleCheck{"Has ROLE_ADMIN?"}
    EntryPoint["AuthenticationEntryPoint -> 401 AUTHENTICATION_REQUIRED (ProblemDetail)"]
    Denied["AccessDeniedHandler -> 403 ACCESS_DENIED / CSRF_TOKEN_INVALID"]
    AdminCtrl["AdminOverviewController / AdminMovieController / AdminCinemaController / AdminShowtimeController / AdminBookingController"]

    Req --> SecFilter --> AuthCheck
    AuthCheck -->|"No"| EntryPoint
    AuthCheck -->|"Yes"| RoleCheck
    RoleCheck -->|"No (ROLE_CUSTOMER)"| Denied
    RoleCheck -->|"Yes (ROLE_ADMIN)"| AdminCtrl
```

- Frontend routes under `/admin/*` use `AdminAccessGate` (`AuthContext`) solely as a UX guard; `SecurityConfig` is the authoritative enforcement boundary on every `/api/v1/admin/**` endpoint.
- `AdminBookingController` / `AdminBookingService` exposes strictly read-only `GET /api/v1/admin/bookings` and `GET /api/v1/admin/bookings/{bookingId}` endpoints, omitting customer emails, tokens, and numeric primary keys.
