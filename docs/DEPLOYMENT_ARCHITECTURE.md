# FlickSeat — Production Deployment Architecture (Phase 7.1)

> **Preparation Only:** No cloud resources have been provisioned, purchased, or deployed. All live hosting prices are marked **Unverified** because live vendor pricing was not queried during this phase.

---

## 1. Hosting Comparison

| Component / Provider | Java 21 / Spring Boot | Static React SPA | Managed PostgreSQL | HTTPS / Proxy | Backups | Pricing Status |
| --- | --- | --- | --- | --- | --- | --- |
| **Vercel** | Not ideal (serverless) | **Strong** (CDN + SPA rewrites) | Via partner add-on | Built-in TLS | N/A (static) | **Unverified** (check current hobby/pro terms) |
| **Cloudflare Pages** | No | **Strong** (CDN + `_redirects`) | No | Built-in TLS | N/A | **Unverified** |
| **Render** | **Strong** via Docker (`backend/Dockerfile`) | Good | **Strong** (managed Postgres) | Built-in TLS + proxy | Tier-dependent | **Unverified** (note sleep/ephemeral limits on free tiers) |
| **Railway** | **Strong** (Dockerfile or Nixpacks) | Possible | **Strong** (persistent Postgres volume) | Built-in TLS + proxy | Plan-dependent | **Unverified** (usage-based plans) |
| **Fly.io** | Strong via Docker | Possible | Managed/cluster Postgres | Built-in TLS + proxy | Plan-dependent | **Unverified** |

### Recommended Architecture (Low-Cost Portfolio Deployment)
- **Frontend:** **Vercel** (static Vite build using `frontend/vercel.json` for React Router deep-link fallback).
- **Backend:** **Render** or **Railway** running `backend/Dockerfile` (Java 21 non-root container, `SPRING_PROFILES_ACTIVE=prod`, host `PORT` binding, graceful shutdown).
- **Database:** Managed **PostgreSQL 16** on the **same provider/region** as the backend (low latency, private network/TLS, persistent storage — never ephemeral).

**Why this architecture:** Clear separation of concerns, zero JVM cold-start hacks on serverless, native TLS everywhere, predictable Docker builds, and minimal ops complexity for a portfolio full-stack app.

---

## 2. Authentication, Domain & Same-Site Cookie Strategy

- **Preferred topology (same-site):**
  - Frontend: `https://flickseat.<your-domain>`
  - Backend: `https://api.flickseat.<your-domain>`
  - Benefit: Both origins share the same eTLD+1 (`<your-domain>`), so `FLICKSEAT_SESSION` works reliably with **`SameSite=Lax; Secure; HttpOnly`** across Safari, Firefox, and Chrome without third-party cookie blocking.
- **Fallback (provider default subdomains, e.g. `*.vercel.app` ↔ `*.onrender.com`):**
  - Cross-site origins require `SESSION_COOKIE_SAME_SITE=none` with `Secure=true` and `HttpOnly=true`.
  - **Caveat:** Some browsers with strict tracking prevention may block cross-site cookies; prefer a custom domain before public sharing.
- **CSRF & CORS:**
  - `FLICKSEAT_CORS_ALLOWED_ORIGINS` must list the exact HTTPS frontend origin(s) — never `*`.
  - Client fetches `GET /api/v1/auth/csrf`, stores the token in memory only, and sends `X-CSRF-TOKEN` on every `POST`, `PATCH`, and `DELETE`.
- **Reverse-proxy trust:** `application-prod.yml` uses `server.forward-headers-strategy: native`. Keep the backend behind the platform's managed TLS proxy so untrusted client `X-Forwarded-*` headers are stripped at the edge.
- **Session persistence:** Sessions are persisted in PostgreSQL (`spring_session` / `spring_session_attributes`), surviving backend restarts and redeployments.

---

## 3. Environment Variable Matrix

| Variable | Classification | Target | Example / Notes |
| --- | --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | Required non-secret | Backend | `prod` |
| `SPRING_DATASOURCE_URL` | Required secret | Backend | `jdbc:postgresql://<host>:5432/<db>?sslmode=require` |
| `SPRING_DATASOURCE_USERNAME` | Required secret | Backend | Least-privilege app DB role |
| `SPRING_DATASOURCE_PASSWORD` | Required secret | Backend | Generated secret stored in platform secret manager |
| `FLICKSEAT_CORS_ALLOWED_ORIGINS` | Required non-secret | Backend | `https://flickseat.<your-domain>` (comma-separated allowed; no `*`) |
| `PORT` | Optional (host-injected) | Backend | Defaults via `${PORT:${SERVER_PORT:8080}}` |
| `SERVER_PORT` | Optional | Backend | Fallback `8080` |
| `SESSION_COOKIE_SAME_SITE` | Optional | Backend | `lax` (same-site) or `none` (cross-site HTTPS) |
| `SESSION_TIMEOUT` | Optional | Backend | Default `30m` |
| `VITE_API_BASE_URL` | Required non-secret | Frontend (build-time) | `https://api.flickseat.<your-domain>` |
| `SPRING_DATASOURCE_URL` (local) | Development-only | Local | `application-local.yml` default |
| `SESSION_COOKIE_SECURE=false` | Development-only | Local / Test | Overridden in `application-local.yml` & `application-test.yml` |
| `POSTGRES_PASSWORD` (compose) | Development-only | Local Docker | Ephemeral dev container only |

**Secret hygiene:** Never prefix secrets with `VITE_`; all `VITE_*` values are embedded in the public client bundle.

---

## 4. Database Persistence, TLS & Backups

- **Managed PostgreSQL 16** with persistent volume and TLS (`sslmode=require`).
- **Flyway:** `prod` runs `classpath:db/migration` (`V1`–`V8`) only. Local demo catalog seed (`db/devdata`) does **not** run in `prod`.
- **Backups:** Enable automated daily snapshots (7–30 day retention depending on plan) and take a manual snapshot before any release introducing a new Flyway migration.
- **Restore verification:** Periodically restore a snapshot into a disposable PostgreSQL instance and verify Flyway history + row counts.
- **Rollback:** Prefer forward-fix Flyway migrations. Never run destructive down-migrations or disable `trg_ssi_enforce_booked_transitions`.

---

## 5. Production Safety Controls

- **Rate limiting:** Configure edge/reverse-proxy rate limiting on `POST /api/v1/auth/login` and `POST /api/v1/auth/register`.
- **ADMIN provisioning:** Create the initial `ADMIN` account via a controlled one-time operator SQL update or secure internal step; never hardcode admin credentials or expose a public admin signup route.
- **Secret rotation:** Rotate DB passwords and review `FLICKSEAT_CORS_ALLOWED_ORIGINS` periodically via the platform dashboard without committing values to Git.
- **Monitoring & uptime:** Point an external uptime check at `GET /actuator/health` (returns minimal `{"status":"UP"}` in `prod`, `show-components: never`).
- **Memory & container sizing:** `backend/Dockerfile` sets `-XX:MaxRAMPercentage=75.0 -XX:+ExitOnOutOfMemoryError` so the JVM respects container cgroup limits cleanly.
