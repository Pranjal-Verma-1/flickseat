# FlickSeat — Phase 7.3C.2: OMDb Real Movie Integration

**Date:** 2026-12-21  
**Scope:** Local implementation only. No production DB writes, no ADMIN promotion, no GitHub push, and no Render deployment.

---

## 1. Summary

OMDb (`https://www.omdbapi.com/`) replaces TMDB as FlickSeat's selected metadata source using exact **IMDb IDs** (`tt...`) for the approved 16-film catalog. Zero backend schema changes or paid services were introduced.

## 2. Environment Setup (Local Dry-Run)

```bash
export OMDB_API_KEY="<your-free-omdb-api-key>"
cd /Users/apple/Downloads/FlickSeat
node backend/scripts/import_omdb_movies.mjs
```

- **Dry-run by default** (zero writes).
- Passing `--apply` requires `FLICKSEAT_API_BASE_URL` and `ADMIN_SESSION_COOKIE`.
- Non-localhost origins additionally require `--allow-remote`.
- Never hardcode `OMDB_API_KEY` or commit it to Git.

## 3. Metadata Mapping (`MovieEntity`)

| OMDb Field | FlickSeat Field | Handling |
| --- | --- | --- |
| `Title` | `title` | Sliced to 200 chars |
| `Plot` (`plot=full`) | `synopsis`, `expandedSynopsis` | `"N/A"` rejected by validator |
| `Genre` (first token) | `genre` | `"N/A"` rejected by validator |
| `Runtime` (`"166 min"`) | `durationMinutes` | Strict `^\d+\s*min$` (1–600) |
| `Director` | `director` | Sliced to 160 chars |
| `Actors` (top 5) | `castMembers` | Pipe-joined cap <= 500 chars |
| `Language` (first token) | `language` | Falls back to catalog language |
| `Rated` | `ageRating` | `"N/A"` → `NR` |
| `Released` / `Year` | `releaseWindow` | Preserves verified value |
| `Poster` | `posterPath` | Requires `https://`, <= 255 chars; `"N/A"` rejected |

## 4. API Limitations & Licensing (Verified 2026-12-21)

- **Free tier:** `1,000 requests/day` via free email-verified key.
- **Content license:** **Creative Commons Attribution-NonCommercial 4.0 (CC BY-NC 4.0)**. Non-commercial portfolio use only. Not endorsed by or affiliated with IMDb.
- **Attribution updated:** [Footer.tsx](file:///Users/apple/Downloads/FlickSeat/frontend/src/components/layout/Footer.tsx) now attributes **OMDb API (CC BY-NC 4.0)** instead of TMDB.
- **Poster image rights limitation:** OMDb's dedicated high-res Poster API (`img.omdbapi.com`) requires Patreon support, and poster URLs returned in standard JSON remain copyrighted by their respective studios/distributors. OMDb does **not** grant redistribution rights for third-party poster artwork. FlickSeat preserves the editorial `MoviePoster` fallback (`onError` / empty) and never scrapes IMDb or unofficial poster sites.

## 5. Production Import Prerequisites

1. Obtain a free `OMDB_API_KEY` locally and run `import_omdb_movies.mjs` in dry-run mode to verify all 16 films (check for any `"N/A"` posters or runtimes).
2. Decide poster strategy for any missing or restricted posters before publishing publicly.
3. Approve pushing changes to GitHub (`Footer.tsx` attribution update + OMDb importer).
4. Promote your single owner `public_id` to `ADMIN` in Neon SQL Editor, then import approved records via `POST /api/v1/admin/movies`.
