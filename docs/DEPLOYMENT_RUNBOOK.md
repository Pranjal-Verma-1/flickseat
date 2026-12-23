# FlickSeat — Deployment Runbook (Phase 7.1)

> **Preparation Only:** Execute these steps when you are ready to deploy in Phase 7.2+.

---

## Pre-Deployment Checklist
- [ ] Latest backend tests pass (`cd backend && ./mvnw clean verify`).
- [ ] Latest frontend build passes (`cd frontend && npm test && npm run typecheck && npm run build`).
- [ ] No `.env` files, real passwords, or API keys are committed.
- [ ] Target domain / origins decided (prefer same-site: `flickseat.<domain>` + `api.flickseat.<domain>`).

## Step 1 — Provision Managed PostgreSQL 16
1. Create a persistent PostgreSQL 16 instance in the same region as the backend host.
2. Require TLS connections (`sslmode=require`).
3. Record `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD` in the backend host's secret manager.
4. Enable automated daily backups.

## Step 2 — Deploy Backend (`backend/Dockerfile`)
1. Connect the repository with root directory `backend/` and Docker build using `backend/Dockerfile`.
2. Set environment variables:
   - `SPRING_PROFILES_ACTIVE=prod`
   - `SPRING_DATASOURCE_URL`
   - `SPRING_DATASOURCE_USERNAME`
   - `SPRING_DATASOURCE_PASSWORD`
   - `FLICKSEAT_CORS_ALLOWED_ORIGINS=https://flickseat.<domain>`
   - `SESSION_COOKIE_SAME_SITE=lax` (or `none` if cross-site HTTPS subdomains)
   - `SESSION_TIMEOUT=30m`
3. Configure health check path: `/actuator/health`.
4. Deploy and wait for Flyway migrations `V1`–`V8` to complete and health check to return `200 {"status":"UP"}`.

## Step 3 — Deploy Frontend (Vercel)
1. Import the repository with root directory `frontend/`.
2. Framework preset: `Vite` (build command: `npm run build`, output directory: `dist`).
3. Confirm `frontend/vercel.json` is present for React Router deep-link rewrites.
4. Set environment variable:
   - `VITE_API_BASE_URL=https://api.flickseat.<domain>`
5. Deploy and verify the production bundle has zero references to `localhost:8080`.

## Step 4 — Configure Custom Domains & HTTPS
1. Attach `flickseat.<domain>` to the frontend host and `api.flickseat.<domain>` to the backend host.
2. Wait for automatic TLS certificates to issue.
3. Update `FLICKSEAT_CORS_ALLOWED_ORIGINS` (backend) and `VITE_API_BASE_URL` (frontend) if hostnames changed, then redeploy.

## Step 5 — Post-Deploy Smoke Tests
1. `GET https://api.flickseat.<domain>/actuator/health` → `200 {"status":"UP"}`.
2. `GET https://api.flickseat.<domain>/api/v1/unmatched-private-probe` → `401`.
3. `GET https://api.flickseat.<domain>/actuator/env` → `401`.
4. `OPTIONS https://api.flickseat.<domain>/api/v1/movies` with an untrusted `Origin` → no `Access-Control-Allow-Origin` header.
5. Refresh deep link `https://flickseat.<domain>/movies` and `/admin/bookings` → serves SPA (`200`, not host `404`).
6. Register/sign in as a test customer, verify `FLICKSEAT_SESSION` cookie has `HttpOnly` + `Secure`, acquire hold, confirm DEMO booking, verify `/my-bookings`, sign out.
7. Provision a test `ADMIN` operator account securely (outside code), verify `/admin` & `/admin/bookings` show zero customer PII, and confirm a `CUSTOMER` account sees `403`.

## Step 6 — Rollback & Ongoing Maintenance
- **Rollback — Frontend / Single-Origin App:** Redeploy the previous known-good immutable container/deployment compatible with the current Flyway schema (`V1`–`V8`).
- **Rollback — Database:** Never run destructive down-migrations. Restore from pre-release snapshot only if data corruption occurred, or apply a forward-fix Flyway migration.
- **Ongoing Maintenance — Showtime Schedule Expiry:** Production seeded demo showtimes are generated across a rolling future window in `Asia/Kolkata`. Once seeded showtimes pass (`GET /api/v1/showtimes?date=YYYY-MM-DD`), run a dry run first and then an explicitly authorized run of `backend/scripts/seed_demo_catalog.mjs --apply --allow-remote` with an `ADMIN` session cookie (`ADMIN_SESSION_COOKIE`) to schedule fresh upcoming screenings while leaving historical showtimes and confirmed bookings untouched.
