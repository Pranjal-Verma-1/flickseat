# FlickSeat — Phase 7.3A: Real Movie Content & Production Catalog Plan

**Date:** 2026-12-21  
**Live URL:** `https://flickseat.onrender.com`  
**Budget Constraint:** Strictly **₹0** (no paid APIs, no billing activation, no unapproved production DB writes).

---

## 1. Existing Placeholder Audit

- **Fictional SVG posters (`frontend/public/posters/` — 9 files):**
  - `after-the-curtain.svg`, `citrus-boulevard.svg`, `glass-echoes.svg`, `last-matinee.svg`, `night-train-09.svg`, `northern-reel.svg`, `paper-harbor.svg`, `sunday-encore.svg`, `velvet-projection.svg`
- **Fictional SVG cinema illustrations (`frontend/public/cinemas/` — 3 files):**
  - `grand-lumiere.svg`, `metro-picture-house.svg`, `arcade-screening-room.svg`
- **Production DB state (`https://flickseat.onrender.com`):**
  - `0` movies, `0` cinemas, `0` showtimes (because `db/devdata` runs only in `local` profile).
- **Schema readiness (`MovieEntity` / `AdminMovieDtos`):**
  - Already supports `slug`, `title`, `tagline`, `synopsis`, `expandedSynopsis`, `genre`, `durationMinutes`, `language`, `ageRating`, `director`, `releaseWindow`, `releaseLabel`, `releaseStatus`, `posterPath` (`VARCHAR(255)`, accepts `https://...` URLs), `posterAlt`, `supportedFormats`, and `castMembers` (`VARCHAR(500)`).
  - **No schema migration is required** to start importing real movies with `https://image.tmdb.org/t/p/w500/...` poster URLs! An optional forward migration (`V9`) can later add `backdrop_path`, `tmdb_id`, and `source_attribution` if hero backdrops are added.

---

## 2. Content Source & Licensing (TMDB — Verified 2026-12-21)

- **Recommended source:** **The Movie Database (TMDB) API** (free non-commercial tier — **₹0**).
- **Non-commercial eligibility:** Free for personal, developer, hobby, and portfolio projects whose primary purpose is not revenue generation. (Commercial/monetized apps require a license via `sales@themoviedb.org`.)
- **Mandatory attribution (must be added in Footer / Credits in Phase 7.3B):**
  - Official TMDB logo (smaller/less prominent than FlickSeat branding).
  - Exact notice: *"This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB."*
- **Image URL structure & sizes:**
  - Base URL: `https://image.tmdb.org/t/p/` (confirmed via `/configuration`).
  - Posters: `w500` (cards) or `w780` (detail hero).
  - Backdrops (optional V9): `w780` or `w1280`.
- **Integration rule:** Import once via a **server-side script or ADMIN API workflow** — **never** expose a TMDB API key inside the Vite frontend bundle (`VITE_*`) and **never** call TMDB on every public page load.

---

## 3. Movie Metadata Mapping

| TMDB Field | FlickSeat `CreateAdminMovieRequest` Field | Notes |
| --- | --- | --- |
| `title` (+ slugified) | `title`, `slug` | Unique lowercase hyphenated slug |
| `tagline` | `tagline` | Max 240 chars |
| `overview` | `synopsis`, `expandedSynopsis` | Trimmed cleanly |
| `genres[0].name` | `genre` | Primary genre |
| `runtime` | `durationMinutes` | Integer minutes (1–600) |
| `original_language` | `language` | Mapped to human label (e.g. `Hindi`, `English`, `Tamil`, `Malayalam`) |
| Certification (`IN` / `US`) | `ageRating` | e.g. `U`, `UA`, `A`, `PG-13` |
| Crew `Director` | `director` | From `/credits` |
| `cast[0..4].name` | `castMembers` | Pipe-separated <= 500 chars |
| `release_date` | `releaseWindow`, `releaseLabel` | Exact verified TMDB date in Phase 7.3B |
| `poster_path` | `posterPath` | `https://image.tmdb.org/t/p/w500{poster_path}` |
| Derived | `posterAlt` | `"Official theatrical poster for <Title>"` |
| Curated | `supportedFormats` | e.g. `["2D", "IMAX"]` |

---

## 4. Curated Candidate Catalog (16 Real Films — Metadata to Be Verified via TMDB API in Phase 7.3B)

> Exact runtimes, synopses, certifications, cast, release dates, and `image.tmdb.org` paths will be fetched directly from TMDB in Phase 7.3B so **zero** metadata is fabricated.

**International (8):**
1. *Dune: Part Two* (2024, English, Sci-Fi)
2. *Oppenheimer* (2023, English, Biography/Drama)
3. *Interstellar* (2014, English, Sci-Fi)
4. *Inception* (2010, English, Sci-Fi/Thriller)
5. *Spider-Man: Across the Spider-Verse* (2023, English, Animation)
6. *Parasite* (2019, Korean, Thriller/Drama)
7. *Past Lives* (2023, English/Korean, Romance/Drama)
8. *Anatomy of a Fall* (2023, French, Crime/Drama)

**Indian (8):**
9. *12th Fail* (2023, Hindi, Drama)
10. *Laapataa Ladies* (2024, Hindi, Comedy/Drama)
11. *RRR* (2022, Telugu, Action/Drama)
12. *Kantara* (2022, Kannada, Action/Thriller)
13. *Manjummel Boys* (2024, Malayalam, Survival/Thriller)
14. *Vikram* (2022, Tamil, Action/Thriller)
15. *Tumbbad* (2018, Hindi, Horror/Fantasy)
16. *Gangs of Wasseypur* (2012, Hindi, Crime/Drama)

---

## 5. Image & Visual Upgrade Strategy (Phase 7.3B)

- **Consistent aspect ratios:** `aspect-[2/3]` for movie posters (`w500` on catalog grid, `w780` on detail hero) to prevent layout shift (CLS = 0).
- **Graceful fallbacks:** Add `onError` fallback to existing local geometric SVG/styled poster card if a remote CDN image fails or is blocked.
- **Accessible alt text:** Descriptive `posterAlt` on every movie poster.
- **Lazy loading:** `loading="lazy"` on below-the-fold catalog cards; eager `fetchPriority="high"` on MovieDetailPage hero poster.
- **TMDB attribution:** Compact footer credit with official TMDB logo (smaller than FlickSeat logo) and mandatory non-endorsement notice.
- **Cinema visuals:** Keep FlickSeat's original fictional venues (*Grand Lumiere*, *Metro Picture House*, *Arcade Screening Room*) — **never** imply affiliation with real cinema chains. Enhance the seat-map screen bar, row/seat spacing, accessible indicators, and `Classic` / `Premium` / `Royal` legend purely in CSS without changing physical seat IDs or backend pricing rules.

---

## 6. Safe, Repeatable Production Catalog Initialization Plan

Using existing `ADMIN` REST APIs (`POST /api/v1/admin/movies`, `/cinemas`, `/auditoriums`, `/showtimes`):
1. **Movies:** Create 16 real films (12 `NOW_SHOWING`, 4 `COMING_SOON`) via `POST /api/v1/admin/movies` (idempotent by `slug`).
2. **Demo Cinemas:** Create the 3 clearly-labeled fictional demo venues (`Grand Lumiere`, `Metro Picture House`, `Arcade Screening Room`).
3. **Auditoriums:** Create 2 auditoriums per cinema via `POST /api/v1/admin/cinemas/{id}/auditoriums` (auto-provisions physical seats deterministically).
4. **Upcoming DEMO Showtimes:** Schedule upcoming screenings across the next 4 IST dates via `POST /api/v1/admin/showtimes` (auto-initializes complete `showtime_seat_inventory` transactionally).
5. **Labeling:** Keep clear **"DEMO showtimes & checkout — no real tickets or payments"** notices visible on discovery, seat selection, and confirmation screens.

---

## 7. Secure One-Time ADMIN Bootstrap Procedure

Verified against `V3__users_and_sessions.sql` (`users` table columns: `id`, `public_id`, `email`, `password_hash`, `role` checked in `('CUSTOMER', 'ADMIN')`, `created_at`, `updated_at`):

1. Register **only your intended owner account** at `https://flickseat.onrender.com/register`.
2. Open the **Neon SQL Editor** directly (never commit credentials or emails to Git).
3. Run a **parameterized, single-row, transaction-safe promotion**:
   ```sql
   BEGIN;

   -- 1. Verify exact single row first
   SELECT public_id, email, role, created_at
   FROM users
   WHERE LOWER(email) = LOWER('<YOUR_OWNER_EMAIL>');

   -- 2. Promote ONLY that single verified account
   UPDATE users
   SET role = 'ADMIN',
       updated_at = CURRENT_TIMESTAMP
   WHERE public_id = '<EXACT_PUBLIC_ID_FROM_STEP_1>'
     AND role = 'CUSTOMER';

   -- 3. Verify exactly 1 row updated with role = 'ADMIN'
   SELECT public_id, email, role, updated_at
   FROM users
   WHERE public_id = '<EXACT_PUBLIC_ID_FROM_STEP_1>';

   COMMIT;
   ```
4. Sign out and sign back in at `https://flickseat.onrender.com/login` so your session reflects `ROLE_ADMIN`.

---

## 8. Cost Implications

- **TMDB API (non-commercial):** **₹0**
- **TMDB Image CDN (`image.tmdb.org`):** **₹0**
- **Render Free + Neon Free:** **₹0**
- **Total Phase 7.3 cost:** **₹0**

---

## 9. Phased Implementation Plan & Approval Checkpoints

- **Phase 7.3B (Code — requires approval):**
  - Add TMDB attribution + logo to `Footer.tsx`.
  - Add poster `onError` fallback + `aspect-[2/3]` consistency + lazy loading polish.
  - Enhance seat-map screen depth/label & legend visuals (no seat ID or pricing changes).
  - Add a dry-runnable one-time TMDB → `POST /api/v1/admin/movies` import script (reads `TMDB_API_KEY` from env only, never bundled in frontend).
- **Phase 7.3C (Production Data — requires separate explicit approval):**
  - Owner registers account → promotes exact `public_id` in Neon SQL Editor → imports curated 16-film catalog, 3 demo cinemas, 6 auditoriums, and upcoming DEMO showtimes → runs full authenticated booking & `ADMIN` smoke verification on `https://flickseat.onrender.com`.

---

## 10. Risks

- **TMDB non-commercial restriction:** If FlickSeat is ever monetized, TMDB commercial licensing would be required.
- **External image availability:** Remote `image.tmdb.org` posters must have clean `onError` fallbacks so cards never look broken.
- **Empty showtimes aging:** Upcoming DEMO showtimes created today will eventually become past screenings unless periodically refreshed via `/admin/showtimes`.
