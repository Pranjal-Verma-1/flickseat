# FlickSeat — Full-Stack Security & Reliability Audit (Phase 6.6A)

**Date:** 2026-12-21  
**Scope:** Audit-only release-readiness review (React 19 + Vite + TypeScript frontend, Java 21 + Spring Boot 3.4.5 backend, PostgreSQL 16 + Flyway V1–V8).  
**Policy:** No production code changes were made in Phase 6.6A. All findings include concrete file evidence and a prioritized Phase 6.6B remediation plan.

---

## 1. Executive Summary

FlickSeat demonstrates strong foundational engineering across authentication, transactional seat reservations, database constraints, and privacy-safe admin APIs. No **CRITICAL** exploitable vulnerabilities or double-booking flaws were found. Two **HIGH** operational/security-hardening risks (session-cookie defaults and CORS environment-variable mismatch for non-local deployments), three **MEDIUM** defense-in-depth/reliability findings (fail-open GET catch-all in Spring Security, unsafe ad-hoc QA cleanup procedures, and a minor `/actuator/*` matcher breadth), and three **LOW** maintainability/performance findings were documented.

- **Frontend tests:** `npm test` — **70 passed, 0 failed, 0 skipped**; `npm run typecheck` — **0 errors**; `npm run build` — **succeeded**.
- **Backend tests (Phase 6.6B.1 final verification):** `./mvnw clean verify` — **72 passed, 0 failed, 0 skipped** (`BUILD SUCCESS`).

---

## 2. Architecture and Security Boundaries

- **Frontend (`frontend/`):** React 19 SPA communicating over credentialed `fetch` (`credentials: 'include'`) using `VITE_API_BASE_URL`. CSRF token is kept strictly in memory (`authClient.ts`) and never persisted to browser storage.
- **Backend (`backend/`):** Spring Boot 3.4.5 modular monolith with Spring Security JDBC-backed sessions (`FLICKSEAT_SESSION`), `BCryptPasswordEncoder`, `HttpSessionCsrfTokenRepository` (`X-CSRF-TOKEN`), and RFC 9457 `ProblemDetail` responses for auth/validation/domain errors.
- **Database (PostgreSQL 16 + Flyway V1–V8):** `spring.jpa.hibernate.ddl-auto: validate`, `open-in-view: false`, UTC timestamp persistence, `Asia/Kolkata` business date boundaries, and PostgreSQL trigger `trg_ssi_enforce_booked_transitions` enforcing `BOOKED` inventory integrity.
- **Authoritative boundary:** Frontend route guards (`AdminAccessGate`) improve UX only; backend Spring Security (`hasRole("ADMIN")`, `hasRole("CUSTOMER")`) is the authoritative enforcement point.

---

## 3. Verified Controls

- **Authentication & session fixation:** Session ID rotation (`ChangeSessionIdAuthenticationStrategy`) + CSRF rotation (`CsrfAuthenticationStrategy`) on login in `SecurityConfig.java` and `AuthController.java`.
- **RBAC:** `/api/v1/admin/**` → `hasRole("ADMIN")`; `/api/v1/showtimes/*/holds` (`POST`), `/api/v1/holds/**`, `/api/v1/bookings/**` → `hasRole("CUSTOMER")`; `/api/v1/auth/me` → `authenticated()`.
- **No spoofed role headers:** Verified zero reads of `X-User-Role` or client-supplied role headers anywhere in `backend/src/main` or `frontend/src`.
- **CSRF protection:** Enabled globally for mutating requests (`POST`, `PATCH`, `DELETE`) with `XorCsrfTokenRequestAttributeHandler`.
- **Error hygiene:** `server.error.include-stacktrace: never`, `include-message: never`, `include-binding-errors: never`.
- **Frontend XSS / storage / secret hygiene:** Grep scan confirmed zero `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function`, `console.log(`, `localStorage`, or committed API/cloud secrets across `frontend/src`.
- **Read-only admin bookings privacy:** `AdminBookingDtos` and `adminBookingsClient.ts` project only allowlisted fields — no `email`, `phone`, `passwordHash`, `sessionId`, `csrfToken`, or internal numeric DB IDs.

---

## 4. Findings Table

| ID | Severity | Area | Affected Location | Summary |
| --- | --- | --- | --- | --- |
| **SEC-01** | **HIGH** | Config / Cookies | `backend/src/main/resources/application.yml:44`, `application-prod.yml` | **RESOLVED (Phase 6.6B):** Default & `prod` enforce `secure: true`; `local`/`test` override to `false` for HTTP dev/tests. |
| **SEC-02** | **HIGH** | Config / CORS | `backend/src/main/resources/application.yml:79`, `application-local.yml`, `application-prod.yml` | **RESOLVED (Phase 6.6B):** Standardized on `FLICKSEAT_CORS_ALLOWED_ORIGINS` with no localhost fallback outside `local`/`test`. |
| **SEC-03** | **MEDIUM** | Spring Security | `backend/src/main/java/com/flickseat/config/SecurityConfig.java:140-163` | **RESOLVED (Phase 6.6B):** Replaced fail-open `GET /api/v1/**` `permitAll()` with explicit public GET allowlists; unmatched routes return `401`. |
| **SEC-04** | **MEDIUM** | Spring Security | `backend/src/main/java/com/flickseat/config/SecurityConfig.java:150-163` | **RESOLVED (Phase 6.6B):** Removed broad `/actuator/*` matcher; only `GET /actuator/health` and `/actuator/health/**` remain public. |
| **OPS-01** | **MEDIUM** | QA / Data Safety | `docs/RELEASE_READINESS.md` §12 | **RESOLVED (Phase 6.6B):** Documented disposable-DB-only QA strategy and explicitly prohibited `DISABLE TRIGGER` / unscoped session deletes on shared DBs. |
| **PERF-01** | **LOW** | Admin Performance | `backend/src/main/java/com/flickseat/admin/AdminMovieService.java` | **RESOLVED (Phase 6.6B):** Replaced per-movie `fetchActivityCounts` loop with one batched `ANY (?)` SQL query. |
| **CFG-01** | **LOW** | Dev Config | `backend/src/main/resources/application-local.yml:1`, `backend/docker-compose.yml:11` | **DOCUMENTED (Phase 6.6B):** Clearly labeled local dev credentials as dev-only; non-local/prod requires external secrets. |
| **BLD-01** | **LOW** | Build / Tests | Maven / Surefire log | **OPEN (Non-blocking):** Harmless `flyway-community-db-support` `401` metadata warning and Surefire 30s JVM shutdown notice; no dependency upgrade performed solely to silence warnings. |

### Detailed Findings

#### SEC-01 — Session Cookie `Secure` Flag Defaults to `false` (**HIGH**)
- **File:** `backend/src/main/resources/application.yml:44`
- **Evidence:** `secure: ${SESSION_COOKIE_SECURE:false}`
- **Impact:** If deployed over HTTPS without explicitly setting `SESSION_COOKIE_SECURE=true`, session cookies could be transmitted over accidental HTTP requests.
- **Recommended fix:** Add a dedicated `application-prod.yml` (or fail-fast startup check) requiring `SESSION_COOKIE_SECURE=true` outside `local`/`test` profiles; document `SESSION_COOKIE_SAME_SITE` for cross-origin deployments.
- **Regression test:** Spring profile config test asserting `secure=true` in `prod` profile.

#### SEC-02 — CORS Environment Variable Name Mismatch (**HIGH**)
- **Files:** `backend/src/main/resources/application.yml:79` (`FLICKSEAT_CORS_ALLOWED_ORIGIN`), `backend/src/main/resources/application-local.yml:14` & `backend/.env.example:16` (`FLICKSEAT_CORS_ALLOWED_ORIGINS`).
- **Impact:** In non-local deployments configured from `.env.example`, setting `FLICKSEAT_CORS_ALLOWED_ORIGINS` is silently ignored and CORS falls back to `http://localhost:5173`.
- **Recommended fix:** Standardize on `FLICKSEAT_CORS_ALLOWED_ORIGINS` in `application.yml` and remove the inconsistent singular variable name.
- **Regression test:** Extend `ApplicationConfigurationValidationTest` to verify binding from `FLICKSEAT_CORS_ALLOWED_ORIGINS`.

#### SEC-03 — Fail-Open `GET /api/v1/**` Catch-All (**MEDIUM**)
- **File:** `backend/src/main/java/com/flickseat/config/SecurityConfig.java:156`
- **Evidence:** `.requestMatchers(HttpMethod.GET, "/api/v1/**").permitAll()`
- **Impact:** Currently all private namespaces (`/api/v1/admin/**`, `/api/v1/holds/**`, `/api/v1/bookings/**`, `/api/v1/auth/me`) appear earlier and remain protected. However, any future private `GET /api/v1/...` endpoint added without an explicit matcher above line 156 would silently default to `permitAll()`.
- **Recommended fix:** Replace line 156 with explicit public GET allowlists (`/api/v1/movies/**`, `/api/v1/cinemas/**`, `/api/v1/showtimes/**`, etc.) so `anyRequest().authenticated()` fails closed.
- **Regression test:** Security integration test verifying unknown/new `GET /api/v1/private-probe` returns `401`.

#### SEC-04 — Broad `/actuator/*` Matcher (**MEDIUM**)
- **File:** `backend/src/main/java/com/flickseat/config/SecurityConfig.java:155`
- **Evidence:** `.requestMatchers("/api/v1/health", "/api/v1/version", "/actuator/*").permitAll()`
- **Impact:** Low immediate risk because `management.endpoints.web.exposure.include: health` exposes only `health`, but widening exposure in the future would expose newly enabled actuator endpoints without auth.
- **Recommended fix:** Restrict `/actuator/health` and `/actuator/health/**` to `HttpMethod.GET` only (already present on lines 145–146) and remove `/actuator/*` from line 155.
- **Regression test:** Assert non-health actuator paths return `401` or `404`.

#### OPS-01 — Unsafe Ad-Hoc QA Cleanup Procedures (**MEDIUM**)
- **Evidence:** Manual QA cleanup in local verification phases used `ALTER TABLE showtime_seat_inventory DISABLE TRIGGER trg_ssi_enforce_booked_transitions` and unscoped `DELETE FROM spring_session`.
- **Impact:** Running similar SQL on a shared or staging database would temporarily weaken DB integrity guarantees and log out real users.
- **Recommended fix:** See Section 8 for the safe, disposable-DB-only QA strategy. Never disable triggers or run unscoped session deletes on shared/production databases.

#### PERF-01 — N+1 Activity Count Query in Admin Movie Listing (**LOW**)
- **File:** `backend/src/main/java/com/flickseat/admin/AdminMovieService.java:114-116`
- **Evidence:** Calls `fetchActivityCounts(movie.getId(), now)` per movie inside a stream (capped by `MAX_PAGE_SIZE = 50`).
- **Recommended fix:** Batch activity counts in one grouped SQL query keyed by `movie_id = ANY (?)` (matching `AdminShowtimeService.SEAT_COUNTS_BY_SHOWTIME_SQL`).

#### CFG-01 — Local Dev Password Defaults (**LOW**)
- **Files:** `backend/src/main/resources/application-local.yml:5`, `backend/docker-compose.yml:11`, `backend/.env.example:9,13`
- **Impact:** Safe for local ephemeral Docker containers only; must never be used in deployed environments. (Variable names reported only; no production secrets exist or are printed.)
- **Recommended fix:** Keep non-local `application.yml` strictly env-driven with no default password (already done on line 7).

#### BLD-01 — Build Warnings (**LOW**)
- **Evidence:** `./mvnw clean verify` logged a `401` metadata transfer warning from `flyway-community-db-support` GitHub Maven repo and a Surefire 30s JVM shutdown kill notice after reporting `Tests run: 67, Failures: 0, Errors: 0, Skipped: 0`.
- **Recommended fix:** Investigate the unused repo/plugin metadata and lingering Testcontainers/Hikari shutdown hooks during Phase 6.6B polish.

---

## 5. Booking and Inventory Integrity Assessment

- **Global lock ordering verified** in `HoldService.java` and `BookingService.java`:
  1. `users` row (`FOR UPDATE`) — serializes same-account mutations.
  2. `seat_holds` rows (ascending `id`, `FOR UPDATE`).
  3. `showtime_seat_inventory` rows (ascending `id`, `FOR UPDATE`).
- **Idempotency:** SHA-256 request payload hash checks with `IdempotencyKeyReusedException` on mismatched replay and `200` replay on identical key/payload.
- **Double-booking prevention:** Enforced both in application logic and in PostgreSQL via unique constraints (`uq_booking_items_inventory`, `uq_booking_items_booking_inv`) and `trg_ssi_enforce_booked_transitions`.
- **Immutable snapshots:** Confirmed bookings persist movie, cinema, auditorium, screening time, seat code, category, and price snapshots independently of future catalog edits.
- **Contention resilience:** Retry loops (`MAX_CONTENTION_ATTEMPTS = 3`) on `PessimisticLockingFailureException` with `PROPAGATION_REQUIRES_NEW`.
- **Assessment:** **Strong.** No double-booking or duplicate-booking paths identified.

---

## 6. Admin API Assessment

- **Movies (`AdminMovieService`):** Validates slug format/uniqueness, safe poster URL schemes, supported formats, and protects `NOW_SHOWING` movies with active bookings/holds/upcoming screenings from unsafe status transitions.
- **Cinemas & Auditoriums (`AdminCinemaService`):** Immutable cinema slugs and cinema-scoped auditorium codes; atomic physical seat initialization via `PhysicalSeatInitializationService`.
- **Showtimes (`AdminShowtimeService`):** Row-level `SELECT id FROM auditoriums WHERE id = ? FOR UPDATE` lock + half-open overlap check (`starts_at < ? AND ends_at > ?`) + atomic seat inventory initialization.
- **Bookings (`AdminBookingService`):** Strictly read-only `JdbcTemplate` queries with bound parameters, IST half-open date conversion, zero N+1, and strict PII exclusion.

---

## 7. Frontend Reliability Assessment

- **Request safety:** All admin and discovery clients pass `AbortController` signals and guard state updates with sequence counters to prevent stale-response overwrites.
- **Account isolation:** `AdminAccessGate` + `key={user.id}` immediately unmounts and clears private admin data on logout or account switch.
- **Storage hygiene:** `sessionStorage` is used only for legacy demo tickets, screening draft selection (`bookingDraft.ts`), and hold recovery pointers (`activeHoldStorage.ts`); CSRF tokens stay in memory; admin bookings are never cached in browser storage.
- **UX & accessibility:** Loading, empty, error, Retry, and branded `404`/`403` states are present across all admin and booking screens; responsive layouts verified at `1440px`, `390px`, and `360px`.

---

## 8. Database and QA Cleanup Assessment

- **Flyway V1–V8:** Immutable, validated on startup (`ddl-auto: validate`), zero destructive schema migrations observed.
- **Safe QA cleanup strategy (recommended):**
  1. Run destructive QA and E2E tests against a **disposable local or Testcontainers PostgreSQL database** (reset by dropping/recreating the container volume — never against shared or production DBs).
  2. If a smoke test must run against a persistent dev DB, use unique synthetic email prefixes (`qa-<phase>-*`) and never disable triggers or delete `spring_session` globally (scope session deletes to the synthetic user's session ID or let sessions expire naturally).
  3. Do not delete or mutate bookings/inventory rows belonging to non-QA accounts; verify `WHERE` predicates match exact QA public IDs inside a transaction and inspect row counts before `COMMIT`.

---

## 9. Test Results

- **Frontend (`frontend/`):**
  - `npm test`: **70 passed, 0 failed, 0 skipped**
  - `npm run typecheck`: **0 errors**
  - `npm run build`: **Succeeded** (`vite build` in `4.17s`)
- **Backend (`backend/`):**
  - `./mvnw clean verify`: **67 passed, 0 failed, 0 skipped** (`BUILD SUCCESS`)

---

## 10. Release Blockers

No **CRITICAL** blockers exist for local/portfolio demo use. Before **public HTTPS deployment**, resolve:
1. **SEC-01:** Enforce `SESSION_COOKIE_SECURE=true` in production profile.
2. **SEC-02:** Fix `FLICKSEAT_CORS_ALLOWED_ORIGIN` vs `FLICKSEAT_CORS_ALLOWED_ORIGINS` mismatch.
3. **SEC-03:** Replace fail-open `GET /api/v1/**` `permitAll()` with explicit public GET allowlists.

---

## 11. Prioritized Phase 6.6B Remediation Plan

1. **Priority 1 (Deploy safety):** Fix `SEC-02` (standardize CORS env var) and `SEC-01` (add `application-prod.yml` with `secure: true` default and documented `same-site` guidance).
2. **Priority 2 (Security hardening):** Fix `SEC-03` (explicit public GET allowlists in `SecurityConfig.java`) and `SEC-04` (remove broad `/actuator/*` matcher). Add regression tests for both.
3. **Priority 3 (Performance & hygiene):** Fix `PERF-01` (batch `AdminMovieService` activity counts) and clean up `BLD-01` (Flyway repo warning / test shutdown hook).
4. **Priority 4 (Docs):** Add a brief `docs/RELEASE_CHECKLIST.md` referencing the safe disposable-DB QA strategy from `OPS-01`.

---

## 12. Explicitly Unverified Areas

- Production TLS/HTTPS termination, reverse-proxy `X-Forwarded-*` headers, and cross-origin `SameSite=None; Secure` cookie behavior in a live cloud environment.
- Load/stress testing under high concurrent traffic beyond the existing Testcontainers concurrency tests.
- Automated accessibility audit (e.g., axe-core / screen-reader walkthrough) beyond semantic ARIA checks and keyboard verification.
- Rate limiting / brute-force protection on `/api/v1/auth/login` and `/api/v1/auth/register` (no application-level rate limiter currently configured; typically handled at API gateway/proxy or deferred to future hardening).
