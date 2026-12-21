# FlickSeat — Release Readiness Guide (Phase 6.6B)

> **Scope:** Operational checklist and configuration contract for deploying FlickSeat safely behind HTTPS. FlickSeat currently uses **DEMO checkout** (no real payment gateway or collected revenue).

---

## 1. Required Production Environment Variables

| Variable | Required | Example / Notes |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | Yes | `prod` |
| `SPRING_DATASOURCE_URL` | Yes | `jdbc:postgresql://<host>:5432/<db>?sslmode=require` |
| `SPRING_DATASOURCE_USERNAME` | Yes | Dedicated least-privilege app DB user |
| `SPRING_DATASOURCE_PASSWORD` | Yes | External secret manager (never committed) |
| `FLICKSEAT_CORS_ALLOWED_ORIGINS` | Yes | Explicit HTTPS origin(s), e.g. `https://flickseat.example.com` (no `*` wildcard) |
| `SESSION_COOKIE_SAME_SITE` | Optional | `lax` (same-site domain/proxy) or `none` (cross-origin HTTPS) |
| `SESSION_TIMEOUT` | Optional | Default `30m` |
| `SERVER_PORT` | Optional | Default `8080` |
| `VITE_API_BASE_URL` | Yes (frontend build) | Public HTTPS backend origin |

## 2. HTTPS & Session Cookie Configuration

- `application.yml` and `application-prod.yml` enforce:
  - `server.servlet.session.cookie.http-only: true`
  - `server.servlet.session.cookie.secure: true`
  - `server.servlet.session.cookie.path: /`
  - `server.servlet.session.cookie.same-site: ${SESSION_COOKIE_SAME_SITE:lax}`
- Local HTTP development uses `SPRING_PROFILES_ACTIVE=local` (`application-local.yml`), which defaults `SESSION_COOKIE_SECURE` to `false`.

## 3. Trusted Reverse-Proxy Requirements

- `application-prod.yml` sets `server.forward-headers-strategy: native`.
- The JVM **must not** be directly exposed to the public internet without a reverse proxy (ALB / Nginx / Cloudflare / Caddy) that strips untrusted client `X-Forwarded-*` headers and sets `X-Forwarded-Proto: https`.

## 4. CORS & CSRF Configuration

- Canonical CORS env var: `FLICKSEAT_CORS_ALLOWED_ORIGINS` (standardized across `application.yml`, `application-local.yml`, `application-prod.yml`, and `.env.example`).
- `AppProperties.CorsProperties` rejects empty lists and wildcard `*` origins at startup.
- Credentials (`allowCredentials: true`) are enabled for session cookies; allowed methods include `GET`, `POST`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`.
- CSRF protection (`HttpSessionCsrfTokenRepository`, `X-CSRF-TOKEN`) is required on all mutating requests (`POST`, `PATCH`, `DELETE`) including login and logout.

## 5. PostgreSQL Setup

- PostgreSQL 16+ recommended.
- `spring.jpa.hibernate.ddl-auto: validate` and `spring.jpa.open-in-view: false`.
- Use UTC storage; cinema business date boundaries use `Asia/Kolkata`.
- Keep `trg_ssi_enforce_booked_transitions` and all unique/check constraints enabled at all times.

## 6. Flyway Migration Safety

- Production loads `classpath:db/migration` only (`V1`–`V8`; dev seed `classpath:db/devdata` loads **only** in `local` profile).
- Never edit or delete applied migrations.
- Always take a database backup/snapshot before running a release containing new migrations.

## 7. Health Checks

- Public endpoints: `GET /api/v1/health`, `GET /api/v1/version`, `GET /actuator/health`, `GET /actuator/health/**`.
- `application-prod.yml` sets `management.endpoint.health.show-details: never` and `show-components: never`.
- Non-health actuator endpoints are **not** exposed and fail closed (`401` anonymous).

## 8. Startup Verification

1. Confirm Flyway reports schema version `8` (or latest) with zero checksum mismatches.
2. Confirm `GET /actuator/health` returns `200 {"status":"UP"}`.
3. Confirm `GET /api/v1/unmatched-private-probe` returns `401`.
4. Confirm `GET /api/v1/movies` returns `200`.
5. Confirm `OPTIONS /api/v1/movies` with an untrusted `Origin` omits `Access-Control-Allow-Origin`.

## 9. Customer Booking Smoke Test

1. Register/login as a test customer on a disposable staging DB.
2. Browse movie → cinema → showtime → select seat → acquire hold.
3. Confirm DEMO booking and verify booking appears in `/my-bookings`.
4. Verify `FLICKSEAT_SESSION` cookie carries `HttpOnly` and `Secure` flags over HTTPS.

## 10. ADMIN Access Smoke Test

1. Confirm anonymous `GET /api/v1/admin/overview` returns `401`.
2. Confirm `CUSTOMER` `GET /api/v1/admin/overview` returns `403`.
3. Confirm `ADMIN` can access `/admin`, `/admin/movies`, `/admin/cinemas`, `/admin/showtimes`, and `/admin/bookings`.
4. Confirm `/admin/bookings` displays zero customer email, phone, token, or internal DB ID values.

## 11. Backup & Rollback Considerations

- Take automated daily PostgreSQL snapshots and pre-release snapshots.
- Application rollback: redeploy prior container/JAR compatible with the current Flyway schema.
- Prefer forward-fix migrations over destructive down-migrations.

## 12. QA Data Isolation (OPS-01)

- Run E2E and destructive QA tests exclusively against a **disposable local/Testcontainers PostgreSQL database** (reset by dropping the disposable container volume).
- **Strictly prohibited** on shared, staging, or production databases:
  - `ALTER TABLE ... DISABLE TRIGGER ...`
  - Unscoped `DELETE FROM spring_session`
  - Deleting bookings using broad email prefixes
  - Manually resetting `BOOKED` inventory rows to `AVAILABLE`

## 13. Security Regression Checklist

- [x] Full backend regression (`./mvnw clean verify`): **72 passed, 0 failed, 0 skipped** (`BUILD SUCCESS`)
- [x] Frontend regression (`npm test`, `typecheck`, `build`): **70 passed, 0 failed, 0 skipped**, **0 type errors**
- [x] `Phase66SecurityHardeningIntegrationTest` passing (5/5)
- [x] Unmatched `GET /api/v1/*` returns `401` (fail-closed)
- [x] Non-health `/actuator/*` returns `401`
- [x] Disallowed CORS origin rejected; allowed origin with `PATCH` accepted
- [x] `application.yml` and `application-prod.yml` YAML assertions verify `secure: true`, `http-only: true`, `show-components: never`, and canonical `FLICKSEAT_CORS_ALLOWED_ORIGINS` (note: verified via `YamlPropertiesFactoryBean`, not a booted live cloud HTTPS `prod` deployment)
- [x] Zero secrets committed in repository

## 14. Known Limitations

- **DEMO checkout only:** No payment gateway, cancellation, refund, or invoice receipt workflow exists.
- **No application-level rate limiting:** Configure rate limiting at the reverse proxy / CDN / API gateway for `/api/v1/auth/login` and `/api/v1/auth/register`.
- **Single-status bookings:** Only `CONFIRMED` booking status exists in the current schema.
- **Maven metadata warning (BLD-01):** `flyway-community-db-support` `401` metadata notice from transitive GitHub repo metadata and Surefire 30s JVM shutdown notice after passing tests do not affect build correctness.

## 15. Go / No-Go Release Checklist

- **Portfolio / local demo:** **GO**
- **Public HTTPS production:** **GO** once external secrets (`SPRING_DATASOURCE_*`, `FLICKSEAT_CORS_ALLOWED_ORIGINS`), HTTPS reverse proxy, backups, and gateway rate limiting are provisioned.
