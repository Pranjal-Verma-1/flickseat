# FlickSeat — Technical Interview Preparation Kit (30 Questions)

Every answer below is grounded directly in the FlickSeat codebase (`main` / `v1.0.0`). Each item gives a **concise 15–30 second answer** first, followed by a **deeper technical explanation** and exact source references.

---

## Core Architecture & Stack

### 1. Explain FlickSeat's architecture.
- **Concise:** FlickSeat is a single-origin modular monolith: a React 19 + TypeScript SPA embedded inside a Java 21 Spring Boot 3.4.5 API backed by PostgreSQL 16 and Flyway.
- **Deep Explanation:** Rather than splitting into microservices or separate static + API origins that trigger cross-site cookie issues on free hosting, the root [`Dockerfile`](../Dockerfile) builds `frontend/dist` (`VITE_API_BASE_URL=/`) into Spring Boot's `static/` classpath. The backend groups code by domain (`auth`, `catalog`, `cinema`, `showtime`, `inventory`, `hold`, `booking`, `admin`), uses `SecurityConfig` for session/CSRF + SPA HTML routing (`SpaForwardController`), and persists all state in PostgreSQL 16.

### 2. Why did you choose Spring Boot?
- **Concise:** Spring Boot provides mature dependency injection, production-grade `Spring Security`, declarative/programmatic transaction management, Flyway integration, and Testcontainers support out of the box.
- **Deep Explanation:** In a seat-reservation domain, correctness hinges on transaction boundaries (`TransactionTemplate`), CSRF/session handling (`HttpSessionCsrfTokenRepository`, `spring-session-jdbc`), RFC 9457 `ProblemDetail` errors (`GlobalExceptionHandler`), and Jakarta Bean Validation. Spring Boot 3.4.5 gave a cohesive, type-safe stack without gluing disparate micro-libraries together (`backend/pom.xml`).

### 3. Why PostgreSQL?
- **Concise:** FlickSeat needs strong ACID transactions, row-level `FOR UPDATE` and `FOR UPDATE SKIP LOCKED` locks, `ON CONFLICT DO NOTHING`, and relational constraints that prevent double-booking at the database level.
- **Deep Explanation:** Pessimistic locking in `HoldService` and `BookingService` relies on PostgreSQL row locks ordered deterministically by primary key, plus transaction-scoped `set_config('lock_timeout', ...)` and `INSERT ... ON CONFLICT DO NOTHING` in [`SeatInventoryInitializationService.java`](../backend/src/main/java/com/flickseat/inventory/SeatInventoryInitializationService.java). NoSQL or H2 could not faithfully preserve those guarantees under concurrent contention.

### 4. How does dependency injection work in your backend?
- **Concise:** Every controller, service, and config class uses Spring constructor injection with `final` fields—zero field `@Autowired`.
- **Deep Explanation:** Constructor injection ensures required collaborators (`UserRepository`, `ShowtimeSeatInventoryRepository`, `Clock`, `TransactionTemplate`) cannot be null at runtime, enforces explicit dependency graphs (visible in [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java#L85-L120)), and allows deterministic unit testing (e.g., `CinemaTimeTest`) with injected `Clock` beans (`TimeConfig.java`).

---

## Authentication, Sessions & Security

### 5. How does customer authentication work?
- **Concise:** Customers register via `POST /api/v1/auth/register` (BCrypt password hash, server-enforced `CUSTOMER` role) and sign in via `POST /api/v1/auth/login`, creating a JDBC-backed `HttpOnly` session cookie (`FLICKSEAT_SESSION`).
- **Deep Explanation:** `AuthService.registerCustomer` normalizes email (`trim().toLowerCase(Locale.ROOT)`), enforces uniqueness via DB constraint (`DataIntegrityViolationException` -> `409`), encodes the password with `BCryptPasswordEncoder`, and hardcodes `UserRole.CUSTOMER`. Login authenticates through `AuthenticationManager` + `FlickSeatUserDetailsService`, rotates the session ID (`ChangeSessionIdAuthenticationStrategy`) and CSRF token (`CsrfAuthenticationStrategy`), and persists the session in `spring_session` (`AuthController.java`, `SecurityConfig.java`).

### 6. Why did you use session authentication instead of JWT?
- **Concise:** Server-side JDBC sessions with `HttpOnly` cookies give instant logout invalidation, keep tokens unreadable by JavaScript (XSS mitigation), and work cleanly with Spring Security's session fixation protection.
- **Deep Explanation:** Revoking a stateless JWT before expiry requires extra token-blacklist storage anyway—losing JWT's "stateless" benefit. Storing sessions in PostgreSQL via `spring-session-jdbc` (`application.yml#L20-L25`) lets `POST /api/v1/auth/logout` invalidate sessions immediately while avoiding `localStorage` token theft.

### 7. What is CSRF and why is it needed?
- **Concise:** Cross-Site Request Forgery tricks a victim's browser into sending authenticated session cookies to an API from a malicious origin; FlickSeat stops it by requiring a synchronized `X-CSRF-TOKEN` header on mutations.
- **Deep Explanation:** Because browsers attach `FLICKSEAT_SESSION` cookies automatically on requests, `SecurityConfig` configures `HttpSessionCsrfTokenRepository` (`X-CSRF-TOKEN` / `_csrf`) with `XorCsrfTokenRequestAttributeHandler`. The React client (`authClient.ts`) fetches `/api/v1/auth/csrf`, caches the token strictly in memory, attaches it to `POST`/`PATCH`/`DELETE`, refreshes it after login, and clears it on `204` logout or `403 CSRF_TOKEN_INVALID`.

### 8. How are `ADMIN` and `CUSTOMER` roles handled?
- **Concise:** Spring Security enforces URL role authorization (`/api/v1/admin/**` requires `ROLE_ADMIN`; `/holds/**`, `/bookings/**`, `/showtimes/*/holds` require `ROLE_CUSTOMER`), and `AuthService` never accepts client-supplied roles.
- **Deep Explanation:** `SecurityConfig` rejects unauthenticated calls with `401 AUTHENTICATION_REQUIRED` and wrong-role calls with `403 ACCESS_DENIED` (`ProblemDetail`). On the frontend, `AdminAccessGate` only gates UI visibility—backend authorization remains authoritative (`Phase66SecurityHardeningIntegrationTest.java`).

---

## Concurrency, Transactions & Idempotency

### 9. How do you prevent two customers from reserving the same seat?
- **Concise:** `HoldService` acquires PostgreSQL pessimistic write locks (`FOR UPDATE OF inv`) on `showtime_seat_inventory` rows in ascending `id` order, verifies every seat is `AVAILABLE` (after reclaiming any expired holds), and fails overlapping requests with `409 SEAT_UNAVAILABLE`.
- **Deep Explanation:** Under PostgreSQL's `READ COMMITTED` isolation, two concurrent transactions requesting seat `D5` wait on the row lock in `showtime_seat_inventory`. The first commits `status='HELD'`; the second then sees `status='HELD'`, rolls back cleanly, and returns a `409` conflict list (`ConflictingSeatDetail`). Multi-threaded concurrent race tests in `Phase55SeatHoldIntegrationTest` verify exactly one winner.

### 10. Explain transaction management in your booking flow.
- **Concise:** Read queries use `@Transactional(readOnly = true)`, while `HoldService` and `BookingService` use programmatic `TransactionTemplate` with `PROPAGATION_REQUIRES_NEW` inside a 3-attempt contention retry loop.
- **Deep Explanation:** Programmatic `TransactionTemplate` ensures each retry starts in a brand-new database transaction after a transient `PessimisticLockingFailureException` or `RetryableHoldRaceException` rolls back, whereas outer `@Transactional` methods cannot safely catch and retry after a Hibernate rollback-only exception. A 3-second local `lock_timeout` prevents indefinite waiting (`HoldService.java#L118-L154`).

### 11. What is idempotency?
- **Concise:** An operation is idempotent if repeating the exact same request multiple times produces the same server state and logical response without creating duplicate side effects.
- **Deep Explanation:** In payment/reservation flows, flaky mobile networks or double-clicks can resend `POST /holds` or `POST /confirm`. FlickSeat requires an `Idempotency-Key` header, hashes the canonical request (`SHA-256`), and stores it in `hold_idempotency_records` / `booking_idempotency_records` (`24h` TTL).

### 12. How do you prevent duplicate bookings?
- **Concise:** Three layers enforce it: `booking_idempotency_records` replays matching `Idempotency-Key` retries, `seat_holds` transitions atomically to `CONFIRMED` under a `FOR UPDATE` lock (`bookings` has unique `source_hold_id`), and consumed holds reject re-confirmation with `409`.
- **Deep Explanation:** Inside `BookingService.confirmHold`, once a hold transitions from `ACTIVE` to `CONFIRMED` and inventory seats transition to `BOOKED`, any subsequent attempt with a new key sees the hold is no longer `ACTIVE` and fails cleanly without touching bookings.

### 13. What happens when a seat hold expires?
- **Concise:** Holds expire 5 minutes (`PT5M`) after creation; expired holds cannot be confirmed (`409 HOLD_EXPIRED`) and their `HELD` seats return to `AVAILABLE` via both scheduled cleanup (`FOR UPDATE SKIP LOCKED`) and lazy reclamation inside `HoldService`.
- **Deep Explanation:** `HoldExpirationService.scheduledCleanup` runs every `30s` (when `SEAT_HOLD_CLEANUP_ENABLED=true`) in bounded batches using `FOR UPDATE SKIP LOCKED`. Crucially, if background cleanup hasn't run yet—or is disabled on scale-to-zero hosting—`HoldService` and `BookingService` check `expiresAt <= clock.instant()` inside the lock boundary and reclaim expired seats on demand.

### 14. How is the database schema versioned?
- **Concise:** Flyway manages immutable schema migrations `V1`–`V8` in `classpath:db/migration`, while optional local demo data (`V2`, `V5`) lives separately under `classpath:db/devdata` for the `local` profile only, with Hibernate `ddl-auto: validate`.
- **Deep Explanation:** Separating `db/migration` from `db/devdata` guarantees Neon production never receives fake demo users or local fixtures during migration, and `MigrationCompatibilityTest` verifies both empty-schema and existing-V1+V2 upgrade paths cleanly.

### 15. How do you handle concurrent requests cleanly without deadlocks?
- **Concise:** Every locking transaction (`HoldService`, `BookingService`, `HoldExpirationService`) acquires locks in one strict global order: `users` -> `seat_holds` (ascending `id`) -> `showtime_seat_inventory` (ascending `id`).
- **Deep Explanation:** Deadlocks happen when Transaction 1 locks `A` then `B` while Transaction 2 locks `B` then `A`. Sorting seat inventory locks by ascending `id` in a single `FOR UPDATE OF inv` query and always locking `seat_holds` before `showtime_seat_inventory` eliminates lock-order cycles, while `lock_timeout` (`3000ms`) bounds wait time (`HoldService.java#L54-L62`).

---

## Testing, Frontend, Deployment & Java Fundamentals

### 16. How do you test backend APIs?
- **Concise:** 75 integration and unit tests across 15 suites run against real PostgreSQL 16 via Testcontainers, `MockMvc`, and multi-threaded `ExecutorService` concurrency harnesses.
- **Deep Explanation:** Testcontainers (`postgres:16.6-alpine`) ensures `FOR UPDATE SKIP LOCKED`, Flyway SQL constraints, and `ON CONFLICT DO NOTHING` behave identically to production PostgreSQL (`Phase55SeatHoldIntegrationTest`, `Phase55BBookingConfirmationIntegrationTest`, `Phase66SecurityHardeningIntegrationTest`).

### 17. How does the React application communicate with Spring Boot?
- **Concise:** Typed clients (`authClient.ts`, `discoveryClient.ts`, `checkoutClient.ts`, `admin*Client.ts`) send `fetch` calls with `credentials: 'include'`, `X-CSRF-TOKEN` on mutations, `AbortController` cancellation, and runtime DTO validation adapters.
- **Deep Explanation:** In production, `VITE_API_BASE_URL=/` routes same-origin requests through `/api/v1/**`, while local dev points to `http://localhost:8080` with explicit CORS (`WebCorsConfig`). Stale async responses on rapid search typing are discarded via monotonic `seqRef` tracking in `useDiscoveryQuery`.

### 18. How does Docker deployment work?
- **Concise:** A 3-stage [`Dockerfile`](../Dockerfile) builds React (`node:22-alpine`), embeds `dist/` into Spring Boot JAR (`eclipse-temurin:21-jdk-alpine`), and runs as non-root `flickseat` on `eclipse-temurin:21-jre-alpine`, deployed on Render Free + Neon Free PostgreSQL.
- **Deep Explanation:** `application-prod.yml` binds `${PORT:8080}`, enables `forward-headers-strategy: native`, restricts `/actuator` to `/actuator/health`, and tunes HikariCP (`maximum-pool-size: 5`, `minimum-idle: 0`) so Neon Free scales to zero cleanly when idle.

### 19. What are the limitations of your current demo?
- **Concise:** Checkout is strictly `DEMO` (no payment gateway or real tickets), Render/Neon Free tiers experience 30–120s cold starts after idle sleep, and demo showtimes cover a rolling IST window requiring periodic admin reseeding.
- **Deep Explanation:** Also, each customer is restricted to one active hold at a time, and email notifications / WebSocket live seat-map push updates are intentionally omitted to stay within a zero-cost portfolio scope.

### 20. What would you improve at production scale?
- **Concise:** Add payment gateway webhooks + `PENDING_PAYMENT` state machine, WebSocket/SSE seat-map broadcasts, Redis session/cache offload, and automated rolling showtime scheduling.
- **Deep Explanation:** At scale, read-heavy discovery (`GET /movies`, `/cinemas`, `/showtimes`) would sit behind Redis/CDN caching with cache invalidation on admin edits; `spring_session` would move from PostgreSQL to Redis; and `SeatInventory` hold updates would broadcast seat diffs over STOMP/SSE instead of manual `Refresh seats` clicks.

---

## Additional Java, OOP, SQL & Frontend Deep-Dive Questions (21–30)

### 21. Why did you use Java `record`s for DTOs (`MovieDtos`, `BookingDtos`)?
- **Concise:** Java `record`s provide concise, immutable value carriers with built-in equals/hashCode/toString and zero mutation surface.
- **Deep Explanation:** DTOs represent wire snapshots (`BookingDtos.BookingResponse`), not mutable JPA state; combining `record`s with Jakarta Validation annotations guarantees controllers pass immutable validated data down to services.

### 22. How does `LocalDate` / timezone handling avoid off-by-one date bugs around midnight?
- **Concise:** All DB timestamps persist in UTC (`TIMESTAMPTZ`), while `CinemaTime` explicitly projects `Instant` to `Asia/Kolkata` (`CinemaTime.BUSINESS_ZONE`) when computing `istDate` and cutoff boundaries.
- **Deep Explanation:** Depending on `ZoneId.systemDefault()` breaks whenever containers run in UTC (`Render`) while local laptops run in IST (`+05:30`). Injecting `Clock` (`TimeConfig`) and using `ZonedDateTime.ofInstant(utcInstant, businessZone)` keeps date filters consistent everywhere (`CinemaTime.java`).

### 23. How does `GlobalExceptionHandler` protect sensitive error details?
- **Concise:** `@RestControllerAdvice` translates exceptions into RFC 9457 `ProblemDetail` payloads with domain `errorCode`s while `application.yml` disables stack traces and raw binding messages.
- **Deep Explanation:** Unhandled exceptions log server-side and return generic sanitized `500` details, while validation (`MethodArgumentNotValidException`) returns only safe field-level messages (`GlobalExceptionHandler.java`).

### 24. How do you ensure `AdminBookings` never exposes customer PII?
- **Concise:** `AdminBookingDtos` omits customer emails, phones, session IDs, and numeric primary keys, and frontend validators (`adminBookingsClient.ts`) verify the response contract at runtime.
- **Deep Explanation:** Operators can audit `bookingId`, movie, cinema, seat codes, subtotal (`DEMO`), and `paymentCollected: false` without seeing patron identities (`AdminBookingService.java`).

### 25. Why use `BigDecimal` vs integer INR (`int` / `Integer`) for money here?
- **Concise:** FlickSeat prices tickets strictly in whole Indian Rupees (`basePriceInr`, `priceSurchargeInr`), so `int` avoids floating-point rounding bugs while keeping SQL arithmetic exact with `Math.addExact` overflow checks.
- **Deep Explanation:** If fractional paise or multi-currency tax calculations were introduced later, migrating to minor-unit integers (paise `long`) or `BigDecimal` with explicit `RoundingMode` would be straightforward.

### 26. How do you prevent stale search responses on rapid typing in React?
- **Concise:** `useDiscoveryQuery` pairs `AbortController` request cancellation with a monotonic `seqRef` counter so any superseded response is dropped before `setState`.
- **Deep Explanation:** Even if an earlier slow `fetch` resolves after a newer fast `fetch` completes (race condition on search typing), `controller.signal.aborted || seqRef.current !== requestSeq` prevents out-of-order UI flicker (`useDiscovery.ts#L62-L98`).

### 27. Explain the React Router transition starvation bug you solved in `MoviesPage`.
- **Concise:** Creating an un-memoized `derivedTabData` object on every render alongside an unconditional `setTabTotals` spread caused an infinite effect loop that starved React Router 7's `React.startTransition` URL state updates.
- **Deep Explanation:** Wrapping `derivedTabData` in `useMemo` and returning `prev` in `setTabTotals` when `prev[activeTab] === nextCount` eliminated the render loop so client-side tab switching, search, and sorting commit immediately (`MoviesPage.tsx#L117-L143`).

### 28. Why keep `open-in-view: false` in `application.yml`?
- **Concise:** Disabling Open Session In View forces all database fetching to finish inside explicit `@Transactional` service boundaries rather than triggering lazy N+1 SQL queries during JSON serialization.
- **Deep Explanation:** It surfaces accidental lazy-loading bugs immediately in tests (`LazyInitializationException`) instead of silently holding DB connections open while streaming HTTP responses (`application.yml#L10`).

### 29. How does `SeatInventoryInitializationService` stay safe if called concurrently?
- **Concise:** It executes PostgreSQL `INSERT INTO showtime_seat_inventory ... ON CONFLICT DO NOTHING` inside `@Transactional`, making duplicate seat-row initialization impossible.
- **Deep Explanation:** Even if two admin/seeder calls initialize inventory for the same screening simultaneously, PostgreSQL's unique constraint `(showtime_id, auditorium_seat_id)` plus `ON CONFLICT DO NOTHING` ensures existing rows and prices are never overwritten (`SeatInventoryInitializationService.java#L76-L100`).

### 30. Why does `SpaForwardController` work alongside fail-closed `/api/**` security?
- **Concise:** `SecurityConfig` permits extensionless `GET` requests accepting `text/html` via `spaHtmlNavigationMatcher()` while keeping `/api/**`, non-HTML probes, and `/actuator/*` fail-closed `401`.
- **Deep Explanation:** Unknown frontend URLs (e.g. `/does-not-exist`) reach `SpaForwardController` and render FlickSeat's React `NotFoundPage`, whereas `curl /api/v1/unknown` or `/actuator/env` returns `401 ProblemDetail` JSON (`SecurityConfig.java#L165-L215`).
