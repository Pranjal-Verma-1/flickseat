# FlickSeat — Java Backend Technical Deep Dive

This document explains how FlickSeat's Java 21 / Spring Boot 3.4.5 backend is implemented, where key responsibilities live in code, and the engineering trade-offs behind each design choice.

---

## 1. Spring Boot Modular Monolith Architecture
- **What it does:** Organizes all backend domain modules (`auth`, `catalog`, `cinema`, `showtime`, `inventory`, `hold`, `booking`, `admin`, `common`, `config`) inside a single deployable Spring Boot application (`FlickSeatApplication`).
- **Why it is used:** A modular monolith enforces package boundaries and clean service contracts without introducing distributed-transaction complexity, service-discovery overhead, or extra hosting costs on `₹0` infrastructure.
- **Where implemented:** [`FlickSeatApplication.java`](../backend/src/main/java/com/flickseat/FlickSeatApplication.java), package tree under `backend/src/main/java/com/flickseat/`.
- **Trade-offs:** Scales vertically as a single JVM process (configured with `-XX:MaxRAMPercentage=70.0 -XX:TieredStopAtLevel=1` in [`Dockerfile`](../Dockerfile)) and couples deployments of admin and customer APIs, which is reversible if domain traffic ever requires service extraction.

## 2. Controller, Service & Repository Layers
- **What it does:** Separates HTTP transport/validation (`@RestController`), transactional domain orchestration (`@Service`), and persistence (`JpaRepository` / `JdbcTemplate`).
- **Why it is used:** Keeps controllers thin (parsing path/query params and mapping HTTP status codes), keeps database transactions & lock ordering scoped inside services, and isolates SQL/JPQL queries in repositories.
- **Where implemented:** E.g., `HoldController` -> `HoldService` -> `SeatHoldRepository` / `ShowtimeSeatInventoryRepository`; `BookingController` -> `BookingService` -> `BookingRepository`.
- **Trade-offs:** Introduces explicit mapping code between entities and DTOs instead of quick controller-to-repository pass-throughs, which pays off in strict security/PII control and schema stability.

## 3. Dependency Injection
- **What it does:** Uses Spring constructor injection exclusively across controllers, services, and configuration components (no field `@Autowired`).
- **Why it is used:** Guarantees immutable (`final`) dependencies, fail-fast startup wiring validation, and straightforward instantiation in unit/integration tests.
- **Where implemented:** Across all `@Service` and `@RestController` classes (e.g., [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java#L85-L120), [`AuthService.java`](../backend/src/main/java/com/flickseat/auth/AuthService.java#L21-L29)).
- **Trade-offs:** Slightly more constructor boilerplate for orchestration-heavy services (`HoldService` takes 10 collaborators), which also makes dependency fan-out immediately visible during code review.

## 4. REST API Design
- **What it does:** Exposes versioned JSON endpoints under `/api/v1/**` with noun-oriented resources (`/movies`, `/cinemas`, `/showtimes`, `/holds`, `/bookings`, `/admin/*`), explicit pagination (`page`, `size`), and RFC 9457 `ProblemDetail` error payloads.
- **Why it is used:** Gives the TypeScript client predictable response envelopes, stable opaque public IDs (`mov-...`, `cin-...`, `fs-...`, `hold-...`, `bkg-...`), and machine-readable `errorCode` values.
- **Where implemented:** `*Controller.java` classes, `ProblemDetailFactory.java`, `application.yml` (`spring.mvc.problemdetails.enabled: true`).
- **Trade-offs:** Exposes public string identifiers rather than auto-increment primary keys (`Long id`), adding an index lookup per request in exchange for preventing enumeration of database row counts or internal sequences.

## 5. DTO and Entity Separation
- **What it does:** Never returns JPA `@Entity` objects from controllers; every API request and response uses dedicated Java `record` DTOs (`MovieDtos`, `BookingDtos`, `AdminBookingDtos`, etc.).
- **Why it is used:** Prevents accidental lazy-loading serialization issues (`spring.jpa.open-in-view: false`), blocks mass-assignment vulnerabilities, and ensures internal numeric IDs or private customer fields never leak in admin or public JSON.
- **Where implemented:** `*Dtos.java` across each domain package, alongside [`application.yml`](../backend/src/main/resources/application.yml#L10) (`open-in-view: false`).
- **Trade-offs:** Requires explicit `from(...)` mapper methods when schema columns change.

## 6. Spring Security Architecture
- **What it does:** Configures stateful session security via a custom `SecurityFilterChain`, `BCryptPasswordEncoder`, `AuthenticationManager`, custom JSON `AuthenticationEntryPoint` (`401`), and `AccessDeniedHandler` (`403`).
- **Why it is used:** Disables default Spring `formLogin` / `httpBasic` redirects so SPA API requests always receive structured `ProblemDetail` JSON instead of HTML login redirects.
- **Where implemented:** [`SecurityConfig.java`](../backend/src/main/java/com/flickseat/config/SecurityConfig.java).
- **Trade-offs:** Requires browser clients to fetch CSRF tokens and send credentials rather than stateless bearer headers.

## 7. Session-Based Authentication
- **What it does:** Stores authenticated `SecurityContext` server-side in PostgreSQL via `spring-session-jdbc` (`spring_session`, `spring_session_attributes`) and rotates session IDs on login via `ChangeSessionIdAuthenticationStrategy`.
- **Why it is used:** Supports immediate server-side logout/invalidation, prevents session fixation attacks, and keeps credentials/tokens completely inaccessible to JavaScript (`HttpOnly` cookie `FLICKSEAT_SESSION`).
- **Where implemented:** [`SecurityConfig.java`](../backend/src/main/java/com/flickseat/config/SecurityConfig.java#L60-L82), [`AuthController.java`](../backend/src/main/java/com/flickseat/auth/AuthController.java), [`application.yml`](../backend/src/main/resources/application.yml#L20-L45).
- **Trade-offs:** Each authenticated request triggers a PostgreSQL session lookup, whereas stateless JWTs avoid DB reads at the cost of complex revocation.

## 8. CSRF Protection
- **What it does:** Enforces `HttpSessionCsrfTokenRepository` (`X-CSRF-TOKEN` header / `_csrf` parameter) with `XorCsrfTokenRequestAttributeHandler` and rotates CSRF tokens on login (`CsrfAuthenticationStrategy`).
- **Why it is used:** Essential protection whenever authentication relies on browser cookies (`FLICKSEAT_SESSION`), blocking cross-site forged mutations (`POST`, `PATCH`, `DELETE`).
- **Where implemented:** [`SecurityConfig.java`](../backend/src/main/java/com/flickseat/config/SecurityConfig.java#L47-L87) and `/api/v1/auth/csrf` in `AuthController`.
- **Trade-offs:** Frontend clients must keep the CSRF token in memory (`authClient.ts`) and refresh it on login/logout or `403 CSRF_TOKEN_INVALID`.

## 9. Secure Session Cookies & Reverse Proxy Handling
- **What it does:** Production profile forces `http-only: true`, `secure: true`, `same-site: lax`, and `server.forward-headers-strategy: native` while local HTTP profile sets `SESSION_COOKIE_SECURE=false`.
- **Why it is used:** Render terminates TLS at its edge proxy before forwarding HTTP to container port `10000`; `forward-headers-strategy: native` lets Tomcat recognize `X-Forwarded-Proto: https` so `Secure` session cookies work reliably without weakening production defaults.
- **Where implemented:** [`application-prod.yml`](../backend/src/main/resources/application-prod.yml#L18-L30), [`application-local.yml`](../backend/src/main/resources/application-local.yml#L13-L18).
- **Trade-offs:** Assumes `prod` runs behind a trusted TLS-terminating proxy; local HTTP tests use the `local` profile.

## 10. CUSTOMER and ADMIN Authorization
- **What it does:** Enforces coarse-grained URL role rules in `SecurityConfig` (`/api/v1/admin/**` -> `ADMIN`, `/api/v1/showtimes/*/holds`, `/api/v1/holds/**`, `/api/v1/bookings/**` -> `CUSTOMER`) and always hardcodes `UserRole.CUSTOMER` inside `AuthService.registerCustomer`.
- **Why it is used:** Prevents privilege escalation via client payloads (`role` field ignored/absent in `RegisterRequest`) and blocks `ADMIN` accounts from mixing operator privileges into customer booking endpoints.
- **Where implemented:** [`SecurityConfig.java`](../backend/src/main/java/com/flickseat/config/SecurityConfig.java#L130-L135), [`AuthService.java`](../backend/src/main/java/com/flickseat/auth/AuthService.java#L41-L49).
- **Trade-offs:** Strict separation means an operator testing booking UX signs into a separate `CUSTOMER` account rather than booking as `ADMIN`.

## 11. PostgreSQL Data Model
- **What it does:** Models movies, cinemas, auditoriums, physical seats (`auditorium_seats`), screenings (`showtimes`), per-screening seat inventory (`showtime_seat_inventory`), holds (`seat_holds`, `seat_hold_items`), confirmed bookings (`bookings`, `booking_items`), idempotency tables, and Spring Session tables with foreign keys, unique constraints, and check constraints.
- **Why it is used:** Enforces referential integrity, normalized email uniqueness, and single-active-hold / seat-uniqueness invariants directly in the database rather than only in application memory.
- **Where implemented:** `backend/src/main/resources/db/migration/V1`–`V8` and `@Entity` classes.
- **Trade-offs:** Relational schema changes require forward-only Flyway migrations (`ddl-auto: validate`).

## 12. Flyway Migrations
- **What it does:** Versions all schema changes (`V1`–`V8`) in `classpath:db/migration`, while optional local development demo fixtures (`V2`, `V5`) live separately under `classpath:db/devdata` and load only on the `local` profile.
- **Why it is used:** Guarantees clean schema-only production initialization (`Hibernate` validates schema checksums and columns at boot without `ddl-auto=update`).
- **Where implemented:** [`application.yml`](../backend/src/main/resources/application.yml#L12-L19), [`application-local.yml`](../backend/src/main/resources/application-local.yml#L7-L11), `backend/src/main/resources/db/`.
- **Trade-offs:** Applied Flyway migrations are immutable; fixes must be delivered as new versioned scripts.

## 13. Transaction Management
- **What it does:** Uses `@Transactional(readOnly = true)` for read queries and programmatic `TransactionTemplate` with `PROPAGATION_REQUIRES_NEW` inside `HoldService`, `BookingService`, and `HoldExpirationService`.
- **Why it is used:** `TransactionTemplate` enables wrapping an isolated fresh transaction inside a bounded retry loop (`MAX_CONTENTION_ATTEMPTS = 3`) when transient pessimistic locking contention occurs, which declarative `@Transactional` on the outer method cannot cleanly retry after rollback.
- **Where implemented:** [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java#L118-L154), [`BookingService.java`](../backend/src/main/java/com/flickseat/booking/BookingService.java), [`HoldExpirationService.java`](../backend/src/main/java/com/flickseat/hold/HoldExpirationService.java#L44-L74).
- **Trade-offs:** Slightly more explicit transaction demarcation code in write paths for predictable rollback and retry behavior.

## 14. Seat Inventory Initialization
- **What it does:** Materializes `showtime_seat_inventory` rows from `auditorium_seats` with server-computed `price_inr = showtimes.base_price_inr + auditorium_seats.price_surcharge_inr` using PostgreSQL `INSERT ... SELECT ... ON CONFLICT DO NOTHING`.
- **Why it is used:** Prevents race conditions if initialization runs concurrently and ensures seat pricing is frozen per screening at creation time (`AdminShowtimeService` + `LocalShowtimeFixtureSeeder`).
- **Where implemented:** [`SeatInventoryInitializationService.java`](../backend/src/main/java/com/flickseat/inventory/SeatInventoryInitializationService.java#L41-L100).
- **Trade-offs:** Uses a PostgreSQL-specific `ON CONFLICT DO NOTHING` native SQL statement rather than pure JPQL.

## 15. Concurrent Seat Reservation Protection
- **What it does:** Uses default PostgreSQL `READ COMMITTED` transactions combined with explicit pessimistic row locks (`FOR UPDATE`), transaction-local `lock_timeout` (`3000ms`), and deterministic lock ordering:
  1. `users` row for the requesting customer
  2. `seat_holds` rows ordered by ascending `id` (or `FOR UPDATE SKIP LOCKED` in batch cleanup)
  3. `showtime_seat_inventory` rows ordered by ascending `id` (`FOR UPDATE OF inv`)
- **Why it is used:** Serializes concurrent requests competing for the same physical seats at the database row level without risking cross-transaction deadlocks (`A -> B` vs `B -> A`) or long lock stalls (`lock_timeout` triggers retryable `PessimisticLockingFailureException`).
- **Where implemented:** [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java#L54-L62), [`BookingService.java`](../backend/src/main/java/com/flickseat/booking/BookingService.java#L57-L65), [`ShowtimeSeatInventoryRepository.java`](../backend/src/main/java/com/flickseat/inventory/ShowtimeSeatInventoryRepository.java).
- **Trade-offs:** Pessimistic locking holds row locks for the duration of the short write transaction rather than using optimistic `@Version` retries across high contention, which avoids wasted rollbacks when two patrons pick the same hot seats simultaneously.

## 16. Temporary Seat Holds & Lazy + Scheduled Expiration
- **What it does:** Grants exclusive 5-minute `ACTIVE` holds (`SEAT_HOLD_DURATION: PT5M`) for up to `6` seats (`MAX_SEATS_PER_HOLD`), storing `expires_at` in UTC. Expired holds are reclaimed both periodically (`HoldExpirationService.scheduledCleanup` using `FOR UPDATE SKIP LOCKED`) and lazily when touched by `createHold` or `confirmHold`.
- **Why it is used:** Guarantees an expired hold can never be confirmed and its seats become immediately reclaimable even if scheduled cleanup is paused (`SEAT_HOLD_CLEANUP_ENABLED=false`) on serverless/scale-to-zero databases.
- **Where implemented:** [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java), [`HoldExpirationService.java`](../backend/src/main/java/com/flickseat/hold/HoldExpirationService.java), [`BookingService.java`](../backend/src/main/java/com/flickseat/booking/BookingService.java).
- **Trade-offs:** Only one `ACTIVE` hold per customer is permitted at a time (`ActiveHoldExistsException` `409`) to simplify inventory recovery and prevent seat hoarding.

## 17. Booking & Hold Idempotency
- **What it does:** Requires client-generated `Idempotency-Key` headers (up to `128` chars) on `/holds` and `/confirm`, stores a SHA-256 request hash in `hold_idempotency_records` / `booking_idempotency_records` (`24h` TTL), replays the existing resource on safe network retries (`200`), and throws `409 IDEMPOTENCY_KEY_REUSED` if the same key is reused with a different payload.
- **Why it is used:** Protects against double-clicks, mobile browser retries, and timeout recovery replays without creating duplicate holds or duplicate bookings.
- **Where implemented:** [`HoldService.java`](../backend/src/main/java/com/flickseat/hold/HoldService.java#L127-L140), [`BookingService.java`](../backend/src/main/java/com/flickseat/booking/BookingService.java).
- **Trade-offs:** Adds an idempotency lookup/insert per write and requires clients to generate fresh keys per distinct attempt (`activeHoldStorage.ts`).

## 18. Exception Handling
- **What it does:** Centralizes domain, validation, security, and HTTP binding errors in `@RestControllerAdvice` (`GlobalExceptionHandler`), returning uniform RFC 9457 `ProblemDetail` responses with custom `errorCode`, `timestamp`, and sanitized field errors.
- **Why it is used:** Prevents stack traces or raw SQL messages from leaking (`server.error.include-stacktrace: never`) and gives the React UI deterministic error codes (`SEAT_UNAVAILABLE`, `HOLD_EXPIRED`, `SHOWTIME_SCHEDULE_CONFLICT`, etc.).
- **Where implemented:** [`GlobalExceptionHandler.java`](../backend/src/main/java/com/flickseat/common/error/GlobalExceptionHandler.java), [`ProblemDetailFactory.java`](../backend/src/main/java/com/flickseat/common/error/ProblemDetailFactory.java).
- **Trade-offs:** Every new domain exception must be registered explicitly in `GlobalExceptionHandler`.

## 19. Input Validation
- **What it does:** Combines Jakarta Bean Validation annotations (`@NotBlank`, `@Email`, `@Size`, `@Min`, `@Max`, `@Valid`) on request DTOs with domain-service invariant checks (seat cap `1..6`, email normalization, slug uniqueness, auditorium format compatibility, integer overflow `Math.addExact`, and overlap validation).
- **Why it is used:** Treats all client input and `sessionStorage` drafts as untrusted.
- **Where implemented:** `*Dtos.java`, `RegisterRequest.java`, `LoginRequest.java`, and `*Service.java`.
- **Trade-offs:** Duplicates simple format rules across client UX feedback and server authoritative validation.

## 20. Timezone & Clock Handling
- **What it does:** Injects a Spring `Clock` bean (`TimeConfig`) so all timestamps persist in UTC (`TIMESTAMPTZ`, `hibernate.jdbc.time_zone: UTC`) while cinema calendar dates (`istDate`) and cutoff checks derive explicitly in `Asia/Kolkata` via `CinemaTime`.
- **Why it is used:** Decouples business calendar boundaries from host JVM timezone settings and allows deterministic time-progression tests (`HoldExpiration`, `Elapsed` screenings).
- **Where implemented:** [`TimeConfig.java`](../backend/src/main/java/com/flickseat/config/TimeConfig.java), [`CinemaTime.java`](../backend/src/main/java/com/flickseat/common/time/CinemaTime.java).
- **Trade-offs:** Currently assumes a single business timezone (`Asia/Kolkata`) across all cinemas, though `CinemaEntity` also carries a `timezone` field for future multi-region support.

## 21. Integration Testing Strategy
- **What it does:** Tests real PostgreSQL 16 behavior (Flyway migrations, `FOR UPDATE` locking, concurrency races, CSRF/session security, role checks, idempotency) using **Testcontainers (`postgres:16.6-alpine`)**, `MockMvc`, and multi-threaded `ExecutorService` concurrency assertions (`75` tests across `15` suites).
- **Why it is used:** H2 in-memory databases cannot faithfully emulate PostgreSQL `FOR UPDATE SKIP LOCKED`, `ON CONFLICT DO NOTHING`, or `set_config('lock_timeout', ...)`.
- **Where implemented:** `backend/src/test/java/com/flickseat/**/*Test.java`.
- **Trade-offs:** Running `./mvnw test` requires Docker locally and takes ~2 minutes due to Testcontainers startup, trading speed for production-faithful confidence.

## 22. Docker & Single-Origin Deployment
- **What it does:** Uses a 3-stage [`Dockerfile`](../Dockerfile) (`node:22-alpine` builds React with `VITE_API_BASE_URL=/` -> `eclipse-temurin:21-jdk-alpine` embeds `dist/` into `static/` and runs `./mvnw package` -> `eclipse-temurin:21-jre-alpine` runs non-root user `flickseat`) deployed on **Render Free** + **Neon Free PostgreSQL 16** (with conservative HikariCP settings `maximum-pool-size: 5`, `minimum-idle: 0` so Neon scales to zero when idle).
- **Why it is used:** Eliminates paid static hosting/CORS cookie friction at `₹0` cost while keeping container size minimal.
- **Where implemented:** [`Dockerfile`](../Dockerfile), [`application-prod.yml`](../backend/src/main/resources/application-prod.yml), [`.dockerignore`](../.dockerignore).
- **Trade-offs:** Render Free sleeps after 15 minutes of inactivity (~30–120s cold JVM + DB wake), mitigated in the React UI via `ColdStartNotice` after `4.5s`.
