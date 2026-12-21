# FlickSeat — Phase 7.2B: Strictly ₹0 Hosting Plan

**Verification Date:** 2026-12-21  
**Budget Hard Constraint:** **₹0** — no paid plan, no credit-card billing activation, no metered overages, no automatic charges.  
**Status:** Preparation & research only. No cloud resources were provisioned or deployed.

---

## 1. Provider Comparison (Strict ₹0 Rules)

| Provider | Card Required? | Billing Activation? | Permanently Free or Trial? | RAM / CPU / Storage | Persistent DB? | Idle Sleep / Expiry | Auto-Charge Risk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Render Free (Web)** | **No** | **No** | Permanently free (750 hrs/mo) | 512 MB RAM (shared CPU) | N/A (app tier) | Sleeps after 15 min idle (30–60s cold start) | **None** |
| **Render Free (Postgres)** | **No** | **No** | **30-day expiry only** | 1 GB SSD | **No** (deleted 14 days after expiry) | Expires after 30 days | **None** |
| **Neon Free (Postgres)** | **No** | **No** | **Permanently free** | **1 GB/project** (20 GB total), 100 CU-hrs/mo, up to 2 CU (~8 GB RAM) | **Yes** (data not deleted if full; writes pause) | Scales to zero after 5 min idle | **None** |
| **Railway Free** | **No** | **No** | **Trial $5 (30d)** → permanent Free **$1/mo credit** | 0.5 GB RAM/service, 0.5 GB volume, 1 vCPU | Yes (0.5 GB volume, sleeps) | Sleeps after 5–10 min idle; pauses when $1 credit exhausted | **None** |
| **Oracle Cloud Always Free** | **Yes** (~$100 temp auth hold) | Account verification card | Permanently free | Up to 2 ARM OCPUs, **12 GB RAM**, 200 GB storage (or 2× 1 GB AMD Micro) | Yes (self-managed or Autonomous DB) | Reclaims idle (<20% CPU for 7d); frequent ARM capacity limits | Low (but requires card) |
| **Koyeb Free** | **Yes** (~$29 temp auth hold) | Card verification | Free tier | 1 GB / 0.25 vCPU DB, 1 GB disk | **Limited** (5 active hrs/mo DB) | Sleeps after 5 min idle | Low (requires card) |

---

## 2. Official Pricing References (Verified 2026-12-21)

- **Railway:** Free/Trial plan docs (`railway.com` — $5 one-time 30-day Trial → $1/mo recurring Free credit, 0.5 GB RAM/service, 0.5 GB volume, no card required).
- **Render:** Free web service (750 hrs/mo, 15 min idle spin-down, 30–60s cold start) & Free Postgres (30-day expiration + 14-day grace period, 1 GB SSD).
- **Neon:** Permanently free tier (`neon.com` — 1 GB storage/project, 100 CU-hrs/mo, scale-to-zero after 5 min, no card required).
- **Oracle Cloud:** Always Free docs (`oracle.com` — card required with temp auth hold; 2 ARM OCPUs / 12 GB RAM / 200 GB storage).
- **Koyeb:** Free Postgres docs (`koyeb.com` — card verification hold, 5 active hrs/mo cap).

---

## 3. Selected Strictly ₹0 Architecture

**Architecture A+ (Single-Origin): Render Free (Docker Web Service) + Neon Free (PostgreSQL 16).**

- **One HTTPS origin** (`https://<service>.onrender.com`) serves the built React SPA (`frontend/dist`), `/api/v1/**`, and `/actuator/health` from the existing root `Dockerfile`.
- **Zero custom domain required.**
- **Zero credit card required** on either Render or Neon.
- **Zero automatic charge risk.**
- **Persistent PostgreSQL** with **no 30-day expiration** (Neon Free).

---

## 4. Exact ₹0 Eligibility Conditions

1. Sign up on **Render** and select the **Free** web service tier (do **not** add a card or select Starter).
2. Sign up on **Neon** and select the **Free** plan (do **not** add a card or upgrade).
3. Keep Neon compute within **100 CU-hours/mo** (note: Spring Boot's scheduled hold-cleanup background job could keep Neon awake if it queries PostgreSQL every 30s — **critical tip:** set `SEAT_HOLD_CLEANUP_ENABLED=false` on the strictly-free tier so Neon scales to zero between requests; expired holds are still lazily reclaimed on hold creation!).
4. Keep Neon storage under **1 GB** (FlickSeat schema + demo catalog + thousands of bookings is only a few tens of MB).

---

## 5. Resource Requirements & RAM Feasibility

Measured locally in Phase 7.2A (`--memory=512m` cgroup cap):
- **Docker image size:** `526.5 MB`
- **Startup time (empty DB + Flyway V1–V8):** **`14.127s`**
- **Spring Boot RAM:** **`453.9 MiB / 512 MiB` (88.65%)** under `-XX:MaxRAMPercentage=70.0 -XX:TieredStopAtLevel=1`
- **PostgreSQL RAM:** Handled externally by **Neon** (does **not** share Render's 512 MB!).
- **Headroom warning:** `453.9 MiB` leaves only ~58 MiB headroom on Render Free's 512 MB instance. On Render, set:
  ```text
  JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=55.0 -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError
  ```
  to lower peak heap and reduce OOM risk under spikes. **This is still a tight free-tier ceiling, not a high-traffic SLA.**

---

## 6. Authentication Compatibility

- **Single HTTPS origin** (`https://<service>.onrender.com`) — **no cross-site cookie dependency**.
- **`FLICKSEAT_SESSION`:** `HttpOnly; Secure; SameSite=Lax`.
- **CSRF:** `X-CSRF-TOKEN` kept in memory only, sent on all `POST`, `PATCH`, `DELETE`.
- **RBAC:** `CUSTOMER` and `ADMIN` boundaries unchanged; `/api/v1/**` and `/actuator/*` remain fail-closed (`401`).
- **Deep links:** `SpaForwardController` forwards all React Router routes to `index.html`.
- No JWT rewrite; no weakened security controls.

---

## 7. Database Persistence (Neon Free)

- Stores `users`, `spring_session`, `movies`, `cinemas`, `auditoriums`, `auditorium_seats`, `showtimes`, `showtime_seat_inventory`, `seat_holds`, `bookings`, and Flyway history (`V1`–`V8`) persistently with **no 30-day expiry**.
- TLS required: append `?sslmode=require` to `SPRING_DATASOURCE_URL`.
- **Important:** Use Neon's **direct (non-pooled)** PostgreSQL connection string for Flyway + Spring Boot JDBC sessions to avoid transaction-pooling incompatibilities with `SELECT ... FOR UPDATE` pessimistic locks.

---

## 8. Backup Limitations

- Free tiers provide minimal/short automated restore windows.
- Recommended free backup routine: periodically run `pg_dump` locally from your machine against Neon's direct URL (read-only) and store encrypted snapshots outside Git.

---

## 9. Account Setup Requirements

- GitHub repository containing FlickSeat (including the Phase 7.2A same-origin `normalizeBaseUrl()` fixes).
- Free Render account (email/GitHub login, **no card**).
- Free Neon account (email/GitHub login, **no card**).

---

## 10. Deployment Procedure (When Approved)

1. **Create Neon Free project** (PostgreSQL 16, closest region to Render service, e.g., Singapore or Frankfurt). Copy the **direct** (unpooled) connection details.
2. **Create Render Free Web Service** from the GitHub repo root using `Dockerfile`:
   - `SPRING_PROFILES_ACTIVE=prod`
   - `SPRING_DATASOURCE_URL=jdbc:postgresql://<neon-direct-host>/<db>?sslmode=require`
   - `SPRING_DATASOURCE_USERNAME=<neon-user>`
   - `SPRING_DATASOURCE_PASSWORD=<neon-password>`
   - `FLICKSEAT_CORS_ALLOWED_ORIGINS=https://<service>.onrender.com`
   - `SESSION_COOKIE_SAME_SITE=lax`
   - `SEAT_HOLD_CLEANUP_ENABLED=false` *(allows Neon to scale to zero between requests!)*
   - `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=55.0 -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError`
   - Health check path: `/actuator/health`
3. Wait for Flyway `V1`–`V8` migration + startup.
4. Run smoke tests: `/actuator/health` (`200`), `/api/v1/unmatched-private-probe` (`401`), `/actuator/env` (`401`), register/login/reload/logout, and mobile `390px`/`360px` checks.
5. Seed initial movies, cinemas, auditoriums, and showtimes via a controlled `ADMIN` account (since `db/devdata` does not run in `prod`).

---

## 11. Risks & Restrictions

- **Cold starts:** Render Free sleeps after 15 min idle (30–60s wake-up) + Neon wakes from scale-to-zero (~1–3s).
- **Tight RAM ceiling:** 512 MB on Render Free is tight for a Spring Boot JVM under concurrent traffic.
- **Neon compute cap (100 CU-hrs/mo):** Keeping `SEAT_HOLD_CLEANUP_ENABLED=false` is **essential** so background polling doesn't exhaust free CU-hours.
- **No SLA / limited backups:** Acceptable for a free portfolio demo, not for commercial ticket sales.
- **Unverified live cloud HTTPS:** Must be verified after deploying in the next approved step.

---

## 12. GO / NO-GO Recommendation

- **GO** for **strictly ₹0, zero-card portfolio deployment** using **Render Free (single-origin Docker) + Neon Free (direct PostgreSQL 16)** with `SEAT_HOLD_CLEANUP_ENABLED=false` and `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=55.0 -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError`.
- **NO-GO** for Render Free Postgres (30-day expiry) and Koyeb Free (card + 5 active DB hrs/mo).
- **Defer** Oracle Cloud Always Free (requires card + ~$100 temp auth hold) unless you decide card-based verification is acceptable later.
