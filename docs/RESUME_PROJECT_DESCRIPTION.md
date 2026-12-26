# FlickSeat — Resume & Portfolio Descriptions

All claims below reflect verified features, architecture, and test results from `v1.0.0`.

---

## 1. Concise Resume Entry

**FlickSeat — Full-Stack Movie Reservation System** | *Java 21, Spring Boot, PostgreSQL, React, TypeScript, Docker*  
Live: `https://flickseat.onrender.com` · GitHub: `https://github.com/Pranjal-Verma-1/flickseat`

- Architected a modular monolith reservation platform with Spring Boot 3.4.5 and PostgreSQL 16 (Flyway `V1`–`V8`), preventing double-booking across concurrent seat holds and `DEMO` confirmations using deterministic `FOR UPDATE` row locking, `lock_timeout` bounds, and SHA-256 `Idempotency-Key` replay protection.
- Implemented stateful session authentication (`spring-session-jdbc`), BCrypt password hashing, `HttpOnly`/`Secure` cookies, CSRF token rotation, `CUSTOMER`/`ADMIN` role boundaries, and privacy-safe admin management endpoints returning RFC 9457 `ProblemDetail` responses.
- Built a responsive React 19 + TypeScript UI (`AbortController` query cancellation, vendor chunk splitting, accessible seat charts) and verified the system with 75 Testcontainers PostgreSQL integration tests, 101 frontend unit tests, and single-origin Docker deployment on Render Free + Neon Free.

---

## 2. LinkedIn Project Description

**FlickSeat — Editorial Movie Reservation System (Java 21 · Spring Boot · PostgreSQL · React · TypeScript)**

FlickSeat is a full-stack cinema reservation platform engineered around production-oriented concurrency safety, session security, and clean frontend/backend separation—deployed at zero infrastructure cost (`₹0`) as a single-origin Docker container on Render Free + Neon Free PostgreSQL 16.

**Key Engineering Highlights:**
- **Concurrency & Idempotency:** Per-showtime PostgreSQL seat inventory (`showtime_seat_inventory`), 5-minute exclusive temporary seat holds, strict `users -> seat_holds -> showtime_seat_inventory` (`ORDER BY id`) pessimistic lock ordering to eliminate deadlocks, lazy + `FOR UPDATE SKIP LOCKED` scheduled expiration, and `24h` SHA-256 `Idempotency-Key` verification for hold and confirmation retries.
- **Security & Privacy:** `HttpSessionCsrfTokenRepository` CSRF protection, session ID rotation on login, `HttpOnly`/`Secure`/`SameSite=Lax` cookies behind reverse-proxy header forwarding, strict `CUSTOMER` vs `ADMIN` isolation, and PII-redacted admin booking audits.
- **Quality & Testing:** Verified by 75 Spring Boot + Testcontainers PostgreSQL 16 integration tests (including multi-threaded seat-contention tests), 101 frontend tests, TypeScript strict checks, and 5-viewport responsive QA (`360px`–`1440px`).
- **Disclaimer:** Uses fictional Indore demo cinemas and `DEMO` checkout mode (`No payment collected`, not valid for real cinema admission).

Live Demo: `https://flickseat.onrender.com`  
Source Code: `https://github.com/Pranjal-Verma-1/flickseat`

---

## 3. GitHub Repository Short Description (About Box)

> Full-stack Movie Reservation System built with Java 21, Spring Boot, PostgreSQL, React & TypeScript — featuring pessimistic `FOR UPDATE` seat holds, idempotent DEMO checkout, session+CSRF security, and Testcontainers integration tests.

**Suggested GitHub Topics:** `java` `spring-boot` `postgresql` `react` `typescript` `flyway` `spring-security` `testcontainers` `docker` `fullstack`

---

## 4. "Tell Me About Your Project" (Spoken Answer)

> "FlickSeat is a full-stack movie reservation system I built with Java 21, Spring Boot, PostgreSQL, and React/TypeScript. The hardest engineering problem in ticket booking is preventing two patrons from grabbing the same seat at the exact same millisecond while staying safe on retries and timeouts.
>
> To solve that, I pre-materialize per-screening seat rows in PostgreSQL and use `HoldService` and `BookingService` with programmatic `TransactionTemplate` retries and pessimistic `FOR UPDATE` locks acquired in a strict global lock order (`users -> seat_holds -> showtime_seat_inventory`) to eliminate deadlocks. I also enforce `Idempotency-Key` SHA-256 hashes on holds and confirmations, use PostgreSQL-backed `HttpOnly` sessions with CSRF protection instead of `localStorage` tokens, and test the concurrency and security boundaries against real PostgreSQL 16 containers via Testcontainers."
