# FlickSeat — Phase 7.2A: Budget Hosting & Same-Origin Authentication Verification

**Verification Date:** 2026-12-21  
**Scope:** Local feasibility proof only. No cloud resources were created, purchased, or deployed.

---

## 1. Pricing Sources & Verified Limits

*(Pricing and limits queried from official Railway and Render search results on 2026-12-21; verify directly at checkout before provisioning.)*

| Provider / Tier | Monthly Cost | Included Usage / Limits | Sleep / Lifecycle |
| --- | --- | --- | --- |
| **Railway Trial** | `$0` | One-time `$5` credit (30 days), no card | Trial expires after 30 days |
| **Railway Free** | `$0/mo` | `$5/mo` usage credit, 1 project, up to 3 services, **0.5 GB RAM/service**, **0.5 GB volume**, 1 vCPU, 1 GB ephemeral disk, no card | Sleeps after ~5–10 min idle; wakes on request |
| **Railway Hobby** | `$5/mo` | `$5/mo` usage included, always-on, up to 48 GB RAM/service, 5 GB volume, credit card required | **Always-on** (no sleep) |
| **Railway Overages** | Metered | `$10/GB-mo` RAM, `$20/vCPU-mo` CPU, `$0.15/GB-mo` volume, `$0.05/GB` egress | Builds are free |
| **Render Free** | `$0/mo` | 750 web hrs/mo; free PostgreSQL **1 GB SSD** | Web sleeps after 15 min idle (30–60s cold start); **free Postgres expires after 30 days** (+14-day grace period, then permanently deleted) |
| **Render Paid (min)** | `$13/mo` | Starter web `$7/mo` + paid Postgres compute from `$6/mo` | Always-on, persistent DB |

---

## 2. Architecture Comparison (No Custom Domain)

| Architecture | Cost / Resource Fit | Cookie / CSRF | Complexity | Deep Links | Persistent DB |
| --- | --- | --- | --- | --- | --- |
| **A.** Vercel + Railway backend + Railway Postgres (separate default domains) | Low cost, 3 services | **Cross-site** (`SameSite=None; Secure`) — vulnerable to third-party cookie blocking | Medium | `vercel.json` | Yes (Railway) |
| **B.** Railway frontend proxy + Railway backend + Railway Postgres | Extra proxy RAM/service (hits 3-service Free cap) | **Same-origin** (`SameSite=Lax; Secure`) | Higher | Proxy rules | Yes (Railway) |
| **C. Single-origin Spring Boot serving built React SPA + `/api/v1/**` + Railway Postgres** | **Lowest RAM & 2 services total** | **Same-origin (`SameSite=Lax; Secure; HttpOnly`)** — works in all browsers | **Low** | `SpaForwardController` | Yes (Railway) |
| **D.** Render Free web + Render Free Postgres | `$0/mo` short-term only | Cross-site unless single-origin | Low | Needs SPA serving | **No** (DB expires in 30 days) |

---

## 3. Selected Architecture

**Architecture C — Single-origin Spring Boot (`Dockerfile` at repo root) + managed PostgreSQL 16 on Railway.**

- One HTTPS origin (`https://<app>.up.railway.app`) serves the React SPA, `/api/v1/**`, and `/actuator/health`.
- Zero custom domain required; zero cross-site cookie dependency; zero separate proxy container overhead.
- `FLICKSEAT_SESSION` preserves **`HttpOnly; Secure; SameSite=Lax`**.

---

## 4. Monthly Cost Estimate & Assumptions

- **Railway Free (`$0/mo`, `$5/mo` credit):** Viable for intermittent portfolio demos **only if** JVM memory is trimmed below 0.5 GB (see §5) and idle cold starts are acceptable. **Not guaranteed `$0`** if usage exceeds `$5/mo` credit.
- **Railway Hobby (`$5/mo` base + metered overages):** **Recommended** for a reliable always-on portfolio deployment (`~0.5–1 GB` RAM budget for Spring Boot + `~0.1–0.2 GB` for PostgreSQL). Expect roughly **`$5–$10/mo`** depending on always-on RAM usage (exact invoice depends on active CPU/egress).

---

## 5. Measured RAM, Image Size & Startup Findings

Measured locally on Docker Desktop (`29.9.2`) against an isolated disposable `postgres:16.6-alpine` container, both capped at `--memory=512m`:

- **Docker image size:** `526.5 MB` (`526,532,740` bytes)
- **Container user:** `uid=100(flickseat) gid=101(flickseat)` (non-root)
- **Startup time (fresh empty DB + Flyway V1–V8):** **`14.127s`** (`APP_UP_AT_SECOND=16`)
- **Memory usage (`512m` cgroup cap):**
  - `flickseat-poc-app` (`-XX:MaxRAMPercentage=70.0 -XX:TieredStopAtLevel=1`): **`453.9 MiB / 512 MiB` (88.65%)** — booted and served traffic cleanly without OOM, **but only ~58 MiB headroom** under a strict `0.5 GB` cap.
  - `flickseat-poc-pg`: **`100.4 MiB / 512 MiB` (19.62%)**.
- **Takeaway:** Fits cleanly on **Railway Hobby** (no 0.5 GB cap). On **Railway Free**, `453.9 MiB` is dangerously tight under load spikes — recommend Hobby or tuning `-XX:MaxRAMPercentage=50.0` / `-Xmx224m` if testing Free.

---

## 6. Authentication Proof Results (`prod` Profile)

Verified against `flickseat-single-origin:local` on `http://localhost:8090` with `SPRING_PROFILES_ACTIVE=prod`:
- `GET /api/v1/auth/csrf` → `200`, `Set-Cookie: FLICKSEAT_SESSION=...; Path=/; Secure; HttpOnly; SameSite=Lax`
- Missing/invalid CSRF cookie on `POST /api/v1/auth/register` & `/login` → `403 CSRF_TOKEN_INVALID`
- `POST /api/v1/auth/register` → `201` (`CUSTOMER` role)
- `POST /api/v1/auth/login` → `200`, **session ID rotated**, `Secure; HttpOnly; SameSite=Lax`
- `GET /api/v1/auth/me` → `200` (`ADMIN`)
- `GET /api/v1/admin/overview` → `200` (`totalMovies: 0`, `totalConfirmedDemoBookings: 0` — confirms `db/devdata` did NOT run in `prod`)
- `POST /api/v1/auth/logout` → `204`
- `GET /api/v1/auth/me` after logout → `401`
- `GET /api/v1/unmatched-private-probe` → `401` (fail-closed `SEC-03` preserved)
- `GET /actuator/env` → `401` (fail-closed `SEC-04` preserved)

---

## 7. Critical Bug Caught & Fixed During Local Verification

- **Bug:** `normalizeBaseUrl()` in all 7 API clients (`authClient.ts`, `checkoutClient.ts`, `adminClient.ts`, `adminMoviesClient.ts`, `adminCinemasClient.ts`, `adminShowtimesClient.ts`, `adminBookingsClient.ts`) treated `""` (empty string returned by `getApiBaseUrl()` when `VITE_API_BASE_URL=/`) as falsy and fell back to `http://localhost:8080`.
- **Fix:** Updated all 7 clients to preserve explicit `""` / `"/"` / `"same-origin"` as `""` (relative same-origin `/api/v1/...`), falling back to `http://localhost:8080` only when `baseUrl === undefined`.
- **Verification:** `npm test` **70/70**, `npm run typecheck` **0 errors**, `VITE_API_BASE_URL=/ npm run build` **succeeded**.

---

## 8. Local Browser Verification (One Origin: `http://localhost:8090`)

*(Note: Local HTTP testing is **not** cloud HTTPS verification.)*
- `/` (Home), `/movies`, `/cinemas` direct reload → **PASS** (`200`, SPA renders, no server 404).
- All API calls (`auth/me`, `auth/csrf`, `auth/login`, `auth/logout`, `movies`, `cinemas`, `admin/*`) hit `http://localhost:8090` (**0** requests to `http://localhost:8080`) → **PASS**.
- `CUSTOMER` login → full reload persistence (`GET /api/v1/auth/me` `200`) → `/admin/bookings` shows `403 · Access Denied` → logout (`204`) → **PASS**.
- `ADMIN` login → `/admin` (`200`) → `/admin/bookings` (`200`, `0 bookings`) → logout (`204`) → **PASS**.
- Mobile `390x844` and `360x800` on `/` and `/movies` → **PASS** (zero horizontal overflow).
- Runtime JS errors → **0**.

---

## 9. Known Limitations

- Local HTTP `http://localhost:8090` was tested; **live cloud HTTPS / `X-Forwarded-Proto: https`** remains to be verified during Phase 7.2B deployment.
- Fresh `prod` database starts empty (`0` movies) because `db/devdata` runs only in `local`.
- Railway Free `0.5 GB` RAM cap leaves only ~58 MiB headroom for the Spring Boot JVM under default `-XX:MaxRAMPercentage=70.0`.
- Note: the `flickseat-single-origin:local` Docker image built earlier contains the pre-fix frontend bundle; rebuild it (`docker build -t flickseat-single-origin:local .`) before pushing/deploying in Phase 7.2B (the browser re-verification mounted the freshly rebuilt `frontend/dist` via `SPRING_WEB_RESOURCES_STATIC_LOCATIONS`).

---

## 10. Cloud Provisioning Prerequisites (Phase 7.2B)

1. Rebuild `Dockerfile` image on Railway/CI (includes the fixed `normalizeBaseUrl()` clients).
2. Provision Railway PostgreSQL 16 service with persistent volume.
3. Set backend env vars: `SPRING_PROFILES_ACTIVE=prod`, `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `FLICKSEAT_CORS_ALLOWED_ORIGINS=https://<app>.up.railway.app`, `SESSION_COOKIE_SAME_SITE=lax`.
4. Configure health check path: `/actuator/health`.
5. Plan how initial production catalog data (movies, cinemas, auditoriums, showtimes) will be seeded/created via Admin UI or a dedicated non-destructive seed script.

---

## 11. GO / NO-GO Recommendation

- **GO** for **Phase 7.2B** cloud deployment on **Railway Hobby (`$5/mo` credit, always-on)** using **Architecture C** (single-origin Spring Boot + React SPA + managed PostgreSQL 16).
- **Caution on Railway Free:** Viable only for quick demos due to `453.9 MiB / 512 MiB` RAM tightness and idle sleeping.
- **NO-GO on Render Free:** 30-day PostgreSQL expiration makes it unsuitable for persistent portfolio demos.
