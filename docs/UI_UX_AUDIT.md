# FlickSeat — Complete UI/UX, Cinema Screen & Functionality Audit

**Audit Date:** 2026-12-21 (`Asia/Kolkata`)  
**Audited Commit:** `f3f4dd1b63748d2dd3d0bfd92743cdc296d4d041` (`main`)  
**Production Environment Audited (Read-Only):** `https://flickseat.onrender.com` (Render Free + Neon Free PostgreSQL 16)  
**Scope:** Public pages, cinema/auditorium & seat-map UI, customer booking flow, admin UI (code + local test audit), responsive layouts (`360×800`, `390×844`, `768×1024`, `1024×768`, `1440×900`), accessibility, performance, and automated test coverage.

> [!NOTE]
> All live checks against `https://flickseat.onrender.com` were strictly read-only. No production registrations, logins, seat holds, bookings, or database writes were executed.

---

## Executive Summary

- **Total Pages / Route Surfaces Audited:** **25+** implemented routes (`9` public/customer routes verified live across `5` viewports + `15` Admin route surfaces + `404`/guest gating paths inspected via code & tests).
- **Live Catalog & Inventory Parity (Verified Read-Only):**
  - `16` movies (`12` `NOW_SHOWING`, `4` `COMING_SOON`), all currently with `posterPath: ""`.
  - `3` demo cinemas (`Arcade Screening Room`, `Grand Lumiere`, `Metro Picture House`), `6` auditoriums (`402` total physical seats across auditoriums).
  - `72` seeded DEMO showtimes (`66` future/bookable as of `2026-12-21 13:17 IST`, `6` expired morning slots accurately marked non-bookable, `0` elapsed bookable leaks).
- **Automated Test Baseline:**
  - Frontend tests (`npm test`): **`88 passed, 0 failed, 0 skipped`**
  - Frontend TypeScript (`npm run typecheck`): **`0 errors`**
  - Frontend Vite production build (`npm run build`): **Succeeded** (`3.87s`, initial `index` chunk `512.98 kB` raw / `156.89 kB` gzip)
  - Full Backend integration suite (`./mvnw test` with PostgreSQL 16 Testcontainers): **`72 passed, 0 failed, 0 skipped`**

---

## 1. Screen-by-Screen Findings & Severity Matrix

Severity definitions:
- **Critical:** Broken navigation/route, HTTP error on valid UX path, or functional blocker.
- **High:** Broken media rendering, stale Phase 1 placeholder exposed in production nav, broken query-param links, or confusing pricing/inventory feedback.
- **Medium:** Touch-target deficits (`<44px`), heading-hierarchy/accessibility defects, duplicate links, or redundant visual badges.
- **Low:** Minor copy polish, extra network requests, or non-blocking bundle warnings.

### 1.1 Cross-Site Navigation, Footer & Routing

| ID | Severity | Screen / Surface | Evidence & Exact Defect | Affected Files | Recommended Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **NAV-01** | **Critical** | Unknown Direct Routes (`/does-not-exist`, etc.) | Direct browser GET to `https://flickseat.onrender.com/does-not-exist` returns raw **`HTTP 401` ProblemDetail JSON** (`errorCode: "AUTHENTICATION_REQUIRED"`) instead of rendering `NotFoundPage`. `SecurityConfig` `.anyRequest().authenticated()` intercepts unmatched paths before `SpaForwardController`. | `backend/.../config/SecurityConfig.java#L140-L179`, `backend/.../config/SpaForwardController.java#L13-L44` | Allow `GET` forwarding for non-API/non-actuator browser routes (excluding `/api/**` and `/actuator/**`) to `index.html`, or permit unmatched non-API `GET` HTML requests while keeping `/api/**` and `/actuator/**` fail-closed `401`. |
| **NAV-02** | **High** | `/how-it-works` (Linked in Header, Mobile Drawer, Footer) | Top-level primary nav link routes to Phase 1 `PlaceholderShell` displaying `"Phase 1 Placeholder"`, `"Phase 1 Architectural Boundary"`, and a **dead `/movies/last-matinee` link** (`404` Reel Not Found in live catalog). | `frontend/src/pages/PlaceholderPages.tsx#L4-L14`, `frontend/src/pages/PlaceholderShell.tsx#L21-L101` | Replace `HowItWorksPage` with a real editorial guide page covering seat tiers, 5-minute holds, and DEMO checkout, and remove `/movies/last-matinee` dead links. |
| **NAV-03** | **High** | Footer Links (`/movies?status=...`) | `FOOTER_GROUPS` links `Now Showing` (`/movies?status=now-showing`) and `Coming Soon` (`/movies?status=coming-soon`), but `MoviesPage` reads `searchParams.get('tab')` (`?tab=coming-soon`). Clicking `Coming Soon` in Footer opens `Now Showing`. | `frontend/src/components/layout/Footer.tsx#L26-L27`, `frontend/src/pages/MoviesPage.tsx#L27-L28` | Update Footer links to `?tab=now-showing` / `?tab=coming-soon` (and optionally alias `status=` in `MoviesPage` for backwards compatibility). |
| **NAV-04** | **Medium** | Mobile Navigation Drawer | `"How it works"` is rendered **twice** inside `#mobile-nav-drawer` (once via `PRIMARY_NAV_LINKS` and again in `BASE_SECONDARY_LINKS`). Also header/drawer icon buttons are `36×36px` (`h-9 w-9`, `<44px`). | `frontend/src/components/layout/MobileMenu.tsx#L16-L20`, `#L117-L154`; `Navbar.tsx#L120-L135` | Remove duplicate `How it works` from `BASE_SECONDARY_LINKS` (keeping `My Bookings` primary/prominent); raise mobile menu trigger, close button, and header CTAs to `>=44px` (`h-11`/`min-h-11`). |
| **NAV-05** | **Medium** | Desktop Top Header | Signed-in customers have no direct `My Bookings` link in desktop `Navbar` (`PRIMARY_NAV_LINKS` omits it), forcing users to scroll to the Footer or bookmark `/my-bookings`. | `frontend/src/components/layout/Navbar.tsx#L12-L16`, `#L81-L118` | Add a `My Bookings` link to desktop `Navbar` (when signed in as customer, or alongside primary nav links). |
| **NAV-06** | **Low** | Footer Copy & 404 Copy | Footer still reads `"Independent Cinema Programme · Local Demo Preview"` and `"Demo cinema catalog & seat preview"`; `NotFoundPage` reads `"not on the tonight list"` (grammar). | `frontend/src/components/layout/Footer.tsx#L59-L61`, `#L89`; `NotFoundPage.tsx#L71` | Update Footer copy to reflect `"Demo Booking Platform"` and fix typo to `"not on tonight's list"`. |

### 1.2 Public Discovery Surfaces

| ID | Severity | Screen / Surface | Evidence & Exact Defect | Affected Files | Recommended Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PUB-01** | **High** | `/` (`NowShowingSection`, `ComingSoonSection`) & `/booking/:showId` Header | All 16 live DB movies have `posterPath: ""`. While `MoviesPage` & `MovieDetailHero` safely render `<MoviePoster />` fallback cards, `NowShowingSection`, `ComingSoonSection`, and `BookingScreeningHeader` render raw `<img src={movie.posterUrl} />`, producing broken-image icons and clipped alt text in browsers (`src === null` in DOM). | `frontend/src/components/home/NowShowingSection.tsx#L92-L99`, `frontend/src/components/home/ComingSoonSection.tsx#L147-L154`, `frontend/src/components/booking/BookingScreeningHeader.tsx#L55-L61` | Replace all raw poster `<img>` elements with the shared `<MoviePoster />` component. |
| **PUB-02** | **High** | Movie Visual Presentation Across `/`, `/movies`, `/movies/:slug` | With external third-party poster URLs withheld (`posterPath: ""`) due to licensing, all `16` movies display identical generic `"Poster unavailable"` dark blocks on `/movies` and `/movies/:slug`, creating flat visual hierarchy vs the bespoke SVG aesthetic in `frontend/public/posters/*.svg`. | `frontend/src/components/movies/MoviePoster.tsx#L31-L49` | Enhance `<MoviePoster />` empty/fallback state with a rich **editorial typographic poster template** (film title, genre/language/year stamp, runtime pill, deterministic palette/pattern accent from FlickSeat tokens, `"Licensed Poster Not Bundled"` / editorial badge) or original copyright-free vector artwork instead of a generic `"Poster unavailable"` box. |
| **PUB-03** | **Medium** | `/movies` Tab Counter & Secondary Buttons | `"Coming Soon"` tab does not display its count `(4)` until the user clicks it (while `"Now Showing (12)"` shows immediately). All tab buttons (`40px`) and `"View details"` card buttons (`40px`) fall slightly below the `44px` comfortable touch target threshold. | `frontend/src/pages/MoviesPage.tsx#L82-L120`, `MoviesToolbar.tsx`, `MovieCatalogCard.tsx#L127-L135` | Seed both `now-showing` and `coming-soon` tab counts immediately from `allCatalogData`; bump tab triggers and `View details` buttons to `min-h-11` (`44px`). |
| **PUB-04** | **Medium** | `/movies/:slug` Heading Hierarchy & Metadata Redundancy | Under `<h2>"Another story worth watching."</h2>`, companion `MovieCatalogCard`s render `<h2>` instead of `<h3>`. Also hero displays 3 overlapping status notices (`Now Showing` sticker, `Now Showing` badge, `Programme: Now Playing`). | `frontend/src/components/movies/MovieCatalogCard.tsx#L62`, `MovieDetailHero.tsx#L37-L150` | Parameterize heading level (`h2` on `/movies`, `h3` inside `RelatedMoviesSection`) and consolidate duplicate `Now Showing` labels in `MovieDetailHero`. |
| **PUB-05** | **Medium** | `/cinemas/:slug` Venue Location Redundancy & Capacity Wording | Hero shows `"Vijay Nagar"` twice side-by-side (lavender pill + yellow sticker) before repeating it in the full address. Auditorium lines read `(~96 seats est.)` even though PostgreSQL initializes exact active seat counts (`96`, `60`, `80`, `70`, `48`). | `frontend/src/components/cinema-detail/CinemaDetailHero.tsx#L36-L98` | Show exact active/grid capacity (`96 seats · 8×12`) or remove `est.` when backed by authoritative DB geometry, and avoid back-to-back duplicate area badges. |
| **PUB-06** | **Medium** | `/cinemas` Inline Links & Showtime Slot `Filling fast` State | On `ShowtimeSlotButton`, when `show.availability === 'filling-fast'`, the `"Filling fast"` badge **replaces** `show.auditorium`, hiding which screen/hall the screening uses. | `frontend/src/components/showtimes/ShowtimeSlotButton.tsx#L79-L83` | Keep auditorium/screen name always visible (e.g., render `Filling fast` as an indicator chip/line without hiding `show.auditorium`). |
| **PUB-07** | **Low** | Home `CinematicShowcase` Specimen Mismatch | Static collage references hardcoded Phase 1 specimen (`"Last Matinee"`, `"Row C · 19:30"`, `"Screen 04 · Grand Lumiere"`, `/posters/last-matinee.svg`), whereas Grand Lumiere only has 2 halls (`Lumiere Main Screen`, `Lumiere Vault 70`). | `frontend/src/components/home/CinematicShowcase.tsx#L67-L90` | Optional polish: align specimen label (`Hall 01 · Grand Lumiere`) to match live 2-screen venue model. |

---

## 2. Cinema Screens & Auditorium Audit

Verified live read-only against `https://flickseat.onrender.com/api/v1/cinemas`, `/api/v1/cinemas/{slug}`, and all 6 auditorium seat maps (`GET /api/v1/showtimes/{id}/seats`):

| Cinema (Slug) | Area | Auditorium (Code) | Formats | Grid & Aisle | Live Total / Accessible | Classic / Premium / Royal Breakdown | Live 2D/IMAX/70mm Pricing |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Arcade Screening Room (Demo Cinema)** | Bhawarkua, Indore | `Screening Room A` (`ROOM_A`) | `IMAX, 2D` | `7 rows × 10 cols` | `70` / `2` accessible | Classic `20`, Premium `30`, Royal `20` | IMAX: `₹420 / ₹490 / ₹570` |
| **Arcade Screening Room (Demo Cinema)** | Bhawarkua, Indore | `Screening Room B` (`ROOM_B`) | `2D` | `6 rows × 8 cols` | `48` / `2` accessible | Classic `16`, Premium `16`, Royal `16` | 2D: `₹240 / ₹310 / ₹390` |
| **Grand Lumiere (Demo Cinema)** | Vijay Nagar, Indore | `Lumiere Main Screen` (`HALL_01`) | `IMAX, 2D` | `8 rows × 12 cols` | `96` / `2` accessible | Classic `36`, Premium `36`, Royal `24` | 2D: `₹240 / ₹310 / ₹390` |
| **Grand Lumiere (Demo Cinema)** | Vijay Nagar, Indore | `Lumiere Vault 70` (`HALL_02`) | `70mm, 2D` | `6 rows × 10 cols` | `60` / `2` accessible | Classic `20`, Premium `20`, Royal `20` | 70mm: `₹340 / ₹410 / ₹490` |
| **Metro Picture House (Demo Cinema)** | Palasia Square, Indore | `Palasia Circle Hall` (`AUDI_1`) | `IMAX, 2D` | `8 rows × 10 cols` | `80` / `2` accessible | Classic `30`, Premium `30`, Royal `20` | 2D: `₹240 / ₹310 / ₹390` |
| **Metro Picture House (Demo Cinema)** | Palasia Square, Indore | `Mezzanine Studio` (`AUDI_2`) | `2D` | `6 rows × 8 cols` | `48` / `2` accessible | Classic `16`, Premium `16`, Royal `16` | 2D: `₹240 / ₹310 / ₹390` |

### Key Cinema & Seat-Map Findings

1. **Cinema vs Auditorium Distinction (PASS):** Header displays `{Cinema Name} · {Auditorium Name}` and seat-map title displays `Auditorium Seating — {Auditorium Name}`. Format pills (`2D`, `IMAX`, `70mm`) accurately come from the screening and auditorium. *(Gap: `Filling fast` slots hide auditorium name — **PUB-06**).*
2. **Capacity & Pricing Integrity (PASS):** Displayed total seats, available counts, and per-tier prices (`Classic`, `Premium`, `Royal`) match authoritative backend `showtime_seat_inventory` rows.
3. **Medium — Seat Touch Targets & Tier Descriptions (`SM-01`):**
   - `SeatMap.tsx#L221`: Seat buttons render at **`36×36px`** (`w-9 h-9`) below `640px` and **`40×40px`** (`sm:w-10 sm:h-10`) at `>=640px` — below the `44×44px` comfortable touch target guideline, and tight inside accessible seats (`Accessibility` icon + number stacked inside `36×36px`). `"Refresh seats"` (`38px`) and selected-seat removal chips (`34px`) are also `<44px`.
   - `SeatMap.tsx#L171`: Tier row descriptions (`"Closest to the big screen"`, `"Acoustic sweet-spot center rows"`, `"Elevated rear gallery..."`) use `hidden sm:inline` and vanish on `360px`/`390px` mobile viewports.
4. **Medium — Held vs Booked vs Blocked Seat State Opacity (`SM-02`):**
   - `SeatMap.tsx#L222-L233`, `#L291-L296`: `HELD`, `BOOKED`, and `BLOCKED` seats all render identically as beige crossed-out `"Unavailable"` boxes (`data-seat-state="unavailable"`). A patron cannot tell whether a seat is permanently sold or temporarily held (and potentially released within 5 minutes).
5. **Seat-Map Horizontal Scrolling (PASS with Polish Note):**
   - At `360×800` (`294px` scroll region) and `390×844` (`324px` scroll region), wider 10–12-seat rows (`572px` wide) scroll cleanly inside `overflow-x-auto` without triggering page horizontal overflow, assisted by `"Swipe or scroll the chart sideways to view all seats"`. At `>=768px` (`670px` region vs `662px` grid), all 12-seat rows fit without scrolling.

---

## 3. Customer Booking Journey Audit

| ID | Severity | Stage | Evidence & Observed Behavior | Affected Files | Recommended Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BKG-01** | **High** | Seat Selection -> Review Pricing Clarity | `BookingSummary` & `MobileBookingBar` highlight **`Estimated total` = ticket subtotal + `₹25/seat` illustrative fee** (e.g. `₹240 + ₹25 = ₹265`), whereas `BookingReviewPage`, `BookingConfirmationPage`, and `MyBookingsPage` display **`Persisted ticket subtotal` (`₹240`)** because `bookings.ticket_subtotal_inr` excludes the illustrative fee. Although fine print explains *"Illustrative only — not charged or saved"*, seeing `₹265` drop to `₹240` on the next screen creates avoidable price confusion. | `frontend/src/components/booking/BookingSummary.tsx#L64-L70`, `#L171-L176`; `MobileBookingBar` (`#L228-L234`); `BookingReviewPage.tsx#L852-L922` | Unify the primary total across Seat Selection, Review, and Confirmation to display **Ticket subtotal** prominently (with any illustrative demo fee clearly secondary/optional or consistently shown as `₹0 demo convenience fee` / excluded from primary total). |
| **BKG-02** | **Medium** | `/booking/:showId` Header Poster | `<img src={movie.posterUrl} ... />` lacks fallback guard, showing a broken image box + clipped `"Manjummel Boys poster"` text when `posterPath` is empty (**PUB-01**). | `frontend/src/components/booking/BookingScreeningHeader.tsx#L55-L61` | Use `<MoviePoster />` cleanly in the compact `w-14 sm:w-16` box (supporting compact fallback prop). |
| **BKG-03** | **Medium** | `/my-bookings` Guest Gate Button Wrapping | Yellow `"Sign in"` button renders `89×61px` with the login icon stacked above `"Sign in"` on 2 lines next to single-line `"Create account"` (`151×45px`). | `frontend/src/pages/MyBookingsPage.tsx` (Guest CTA bar) | Add `whitespace-nowrap` / adjust `min-w` on guest CTAs so icons stay inline cleanly. |
| **BKG-04** | **Medium** | `/login` & `/register` Input & Toggle Sizes | Email & Password inputs measure `42px` tall (`py-2.5`) and `"Show password"` toggle button measures `36×36px` (`<44px`). | `frontend/src/pages/LoginPage.tsx`, `RegisterPage.tsx` | Use `min-h-11` (`44px`) inputs and `w-11 h-11` (or `h-10 w-10`) eye-toggle hit target. |
| **BKG-05** | **Medium** | `/admin` Guest Redirect Return Path | Direct visit to `/admin` as guest redirects to `/login` cleanly via `<Navigate to="/login" state={{ from: returnPath }} />`, though URL remains `/login` (not `?redirect=/admin`, so refreshing `/login` loses `state.from`). | `frontend/src/components/admin/AdminAccessGate.tsx#L27`, `LoginPage.tsx#L39-L41` | Preserve `?redirect=` search param alongside `state.from` if reload-resilient return URLs are desired. |
| **BKG-06** | **Low** | Transactional Robustness (PASS) | `HoldService` & `BookingService` enforce Level-1→2→3 lock ordering, `Idempotency-Key` DB replay, 5-min server clock-skew countdown, `ACTIVE_HOLD_EXISTS` recovery banner, `SEAT_UNAVAILABLE` conflict stripping, expired hold reclamation, CSRF refresh on `403`, and `MobileBookingBar` footer clearance. | `HoldService.java`, `BookingService.java`, `BookingReviewPage.tsx`, `checkoutClient.ts` | Verified strong in local Testcontainers tests (`32 passed`) and live mobile scroll checks. |

---

## 4. Admin Experience Audit (Code & Local Tests)

Inspected `AdminDashboardPage`, `AdminMoviesPage`, `AdminMovieForm`, `AdminCinemasPage`, `AdminCinemaForm`, `AdminAuditoriumsPage`, `AdminAuditoriumCreatePage`, `AdminAuditoriumEditPage`, `AdminShowtimesPage`, `AdminShowtimeCreatePage`, `AdminShowtimeEditPage`, `AdminBookingsPage`, `AdminBookingDetailPage`, and `AdminAccessGate`:

1. **Authorization & Privacy (PASS):**
   - Authoritatively gated by Spring Security (`hasRole("ADMIN")` on `/api/v1/admin/**`) and tested across `401` anonymous, `403` `CUSTOMER`, and `200` `ADMIN`.
   - `AdminBookingsPage` / `AdminBookingDetailPage` strictly expose read-only `GET` APIs without internal numeric IDs or customer PII leaks.
2. **Medium — Mobile Layout & Touch Targets Across Admin Lists (`ADM-01`):**
   - Admin pages wisely use stacked card lists (`flex-col lg:flex-row`) rather than wide HTML `<table>`s, preventing table horizontal overflow on mobile.
   - However, action buttons (`size="sm"`), header links, and filter inputs/selects across `AdminMoviesPage` (`py-2`), `AdminCinemasPage`, `AdminShowtimesPage`, and `AdminBookingsPage` use `<44px` (`36–40px`) heights and tiny `10–11px` mono/label text (`text-[10px]`, `text-[11px]`).
3. **Low — Duplicate Validation Error Alert Styling (`ADM-02`):**
   - Notice `AdminMoviesPage` / `AdminShowtimesPage` / `AdminBookingsPage` render error banners in warm yellow (`bg-[#FFF43B]/45`) while public booking/auth pages use soft red (`bg-[#FFE8E6]`). Aligning alert semantics makes errors instantly distinguishable from warnings/notes.
4. **Low — Client-Only Admin UI Render Testing Gap (`TST-01`):**
   - Admin API clients (`adminMoviesClient`, `adminCinemasClient`, `adminShowtimesClient`, `adminBookingsClient`, `adminClient`) are thoroughly tested in `frontend/src/data/__tests__/`, and backend controllers/services have integration tests (`Phase61`–`Phase65`). However, there are **no React component/DOM rendering tests** or automated local headless Playwright assertions for `/admin/*` form validation & responsive cards at `360px`–`1440px`.

---

## 5. Responsive Verification Matrix (Live Read-Only Browser Check)

| Viewport | Page Horizontal Overflow | Layout & Components Verified | Concrete Issues Found |
| :--- | :--- | :--- | :--- |
| **`360×800`** | **0 / 9 pages (`PASS`)** | All `html`/`body`/`main` widths = `360px`; `MobileMenu` drawer opens cleanly; `SeatMap` scrolls internally (`294px` viewport / `572px` grid); `MobileBookingBar` clears footer at bottom. | `36×36px` mobile nav & seat buttons; `34px` seat chip; `38px` Refresh button; `40px` tabs/`View details`; duplicate `"How it works"` in drawer; tier descriptions hidden; broken raw posters on `/` & `/booking`. |
| **`390×844`** | **0 / 9 pages (`PASS`)** | Zero page overflow; date pills (`158×56px`), `<select>` filters (`44px`), and showtime slots (`57px`) fit cleanly. `MobileBookingBar` shows selected seat & CTA (`113×45px`). | Same `36×36px` mobile header/seat targets, `36×36px` password toggle, `/my-bookings` wrapped `Sign in` CTA, raw poster `<img>` defects. |
| **`768×1024`** | **0 / 9 pages (`PASS`)** | Auditorium `8×12` grid (`662px`) fits inside `670px` container without sideways scrolling; hamburger drawer remains active cleanly. | Header `Book now` & hamburger button stay `36×36px`; `40×40px` seats (`<44px`); `MobileBookingBar` active at bottom (`y=967`). |
| **`1024×768`** | **0 / 9 pages (`PASS`)** | Transitions to desktop `Navbar` (`93px` height) and side-by-side seat map + `BookingSummary` sticky card (`lg:grid-cols-[minmax(0,1fr)_360px]`); `MobileBookingBar` hides cleanly. | Desktop nav links (`39px`), `Login`/`Book now` (`36px`), `40×40px` seats (`<44px`); `"Refresh seats"` becomes occluded under sticky header when scrolled partway down seat map (`A11Y/Sticky` spacing). |
| **`1440×900`** | **0 / 9 pages (`PASS`)** | Full 4-column movie grids, 3-column cinema cards, spacious editorial typography, readable seat chart (`572px` grid in wide card). | Same header/seat `<44px` control heights, missing `src` posters on `/`, `Coming Soon` tab lacks `(4)` until clicked. |

---

## 6. Accessibility & Performance Audit

### Accessibility
- **Strengths:** Semantic landmarks (`<header>`, `<nav aria-label>`, `<main>`, `<footer/>`), visible double-ring focus outlines verified on seats & form inputs, `aria-pressed` & rich descriptive `aria-label`s on every seat (`"Row B Seat 5, Classic, ₹240, Selected"`), `aria-live="polite"` seat status & programme counter regions, `<MotionConfig reducedMotion="user">` root wrapper in `App.tsx#L118`.
- **Issues Found:**
  1. **Heading Hierarchy Defect (`PUB-04`):** `MovieCatalogCard` hardcodes `<h2>`, producing `<h2>` inside `<section>` headed by `<h2>` on `/movies/:slug` `RelatedMoviesSection`.
  2. **Touch Targets `<44px` (`NAV-04`, `PUB-03`, `SM-01`, `BKG-04`):** Header controls (`36–39px`), mobile seats (`36px`), desktop seats (`40px`), filter tabs (`40px`), password eye-toggle (`36px`).
  3. **Collapsed Held/Booked Legend State (`SM-02`):** Users cannot distinguish temporary holds from permanent bookings.
  4. **Sticky Header vs Scroll Margin (`A11Y-01`):** Scrolling inside long booking/detail views can tuck interactive buttons (`Refresh seats`) underneath the `93px` floating `Navbar` unless scroll-margin-top / `scroll-mt-28` is set on sections/controls.
  5. **Mobile Drawer Semantics (`NAV-04`):** `#mobile-nav-drawer` uses native `<dialog>` with duplicate `"How it works"` link.

### Performance & Cold-Start Behavior
- **Lazy Loading (Good):** `App.tsx` lazy-loads all 24 route components cleanly behind `<Suspense fallback={<RouteFallback />}>`, keeping initial shell lightweight on secondary pages.
- **Asset Pre-loading & Unwanted Production Chunk (`PERF-01`):**
  - Root chunk `dist/assets/index-*.js` is **`512.98 kB` raw (`156.89 kB` gzip)**, exceeding Vite's 500 kB warning threshold primarily because `HomePage`, `motion/react`, `lucide-react`, and `react-router-dom` bundle together into the entry chunk.
  - `App.tsx#L8-L10` (`const DesignSystemPage = lazy(...)`) still causes Vite to emit `dist/assets/DesignSystemPage-*.js` (`23.91 kB`) into the production bundle despite `{import.meta.env.DEV && ...}`.
- **Redundant API Calls (`PERF-02`):**
  - `MovieDetailPage` fires **4 parallel discovery GETs** (`movie`, `cinemas`, `showtimes`, and `listMovies` for related movies); `MoviesPage` fires **2 GETs** (`listMovies({})` + `listMovies(filtered)`).
- **Render Free Cold-Start Experience (`PERF-03`):**
  - When Render Free spins down after inactivity, `/actuator/health` and the first `/api/v1/*` request take ~30–120s (observed live during earlier deploy checks). Existing UI shows skeleton loaders + `Retry`, which is functional, though a friendly cold-start notice ("Waking demo server — this may take up to a minute on free hosting") after ~5s of initial loading would prevent users from assuming the app crashed.

---

## 7. Automated Test Results & Coverage Gaps

All existing checks passed with **zero failures** (no regressions detected in current behavior):

| Check | Scope | Result |
| :--- | :--- | :--- |
| Frontend unit/client suite (`npm test`) | Auth, CSRF, discovery adapters, seat validation, hold/confirm client, My Bookings, admin clients, OMDb/seeder, MoviesHero badge | **`88 passed, 0 failed, 0 skipped`** |
| TypeScript (`npm run typecheck`) | Strict `tsc -b --noEmit` across `frontend/src` | **`0 errors`** |
| Production build (`npm run build`) | `tsc -b && vite build` | **Passed (`3.87s`)** *(512.98 kB main JS warning)* |
| Backend full suite (`./mvnw test`) | Config, Security hardening, Auth, Discovery, Seat Inventory, Seat Holds, Bookings, Admin Overview/Movies/Cinemas/Showtimes/Bookings | **`72 passed, 0 failed, 0 skipped`** (`02:20 min`) |

**Key Test Coverage Gaps Identified:**
1. **Unmatched SPA route regression test (Backend):** No MockMvc/integration test checks `GET /unknown-route` behavior (`401` bug found only in live browser!).
2. **UI Component / DOM Integration Tests (Frontend):** `npm test` runs Node tests on pure `.ts` modules without DOM/JSX rendering, so issues like missing `<MoviePoster />` usage in `NowShowingSection` / `BookingScreeningHeader`, broken Footer `?status=` links, duplicate MobileMenu links, and heading-level mismatches were invisible to unit tests.

---

## 8. Phased Improvement Roadmap

### Phase A — Critical Functionality & Routing Fixes (Recommended First Phase)
1. **Fix SPA 404 Forwarding (`NAV-01`):** Update `SecurityConfig` + `SpaForwardController` so unknown non-API/non-actuator `GET` routes serve `index.html` and render `NotFoundPage` (keep `/api/**` and `/actuator/**` fail-closed `401`), plus add backend MockMvc regression test.
2. **Fix Broken Footer Filter Links (`NAV-03`):** Change Footer `Now Showing` / `Coming Soon` links to `?tab=now-showing` and `?tab=coming-soon` (and support `?status=` fallback in `MoviesPage`).
3. **Replace `/how-it-works` Phase 1 Placeholder & Dead Link (`NAV-02`):** Implement a real editorial "How FlickSeat Works" page and eliminate `/movies/last-matinee` dead links from `PlaceholderShell` / `PlaceholderPages`.
4. **Fix Duplicate MobileMenu Link (`NAV-04`):** Deduplicate `"How it works"` in `MobileMenu.tsx` and add `My Bookings` access in desktop `Navbar` (`NAV-05`).

### Phase B — Booking & Cinema Screen UX
1. **Unify Seat-Selection vs Review Pricing (`BKG-01`):** Make **Ticket Subtotal** the consistent headline amount across `BookingSummary`, `MobileBookingBar`, `BookingReviewPage`, and `BookingConfirmationPage` (eliminate the jarring `₹265 -> ₹240` drop).
2. **Distinguish `HELD` vs `BOOKED` vs `BLOCKED` on SeatMap (`SM-02`):** Update seat styles & legend so temporary holds are visually distinct from permanent bookings.
3. **Preserve Auditorium Name on `Filling fast` Showtimes (`PUB-06`):** Keep hall name visible on all `ShowtimeSlotButton` variants; replace `(~X seats est.)` with authoritative seat count (`CinemaDetailHero`).
4. **Improve Scroll Spacing & Seat Size (`SM-01`, `A11Y-01`):** Increase mobile seat targets (`min 40–44px` or zoom/scroll polish) and add `scroll-mt-28` so sticky header never occludes scrolled interactive buttons.

### Phase C — Movie Posters & Visual Polish
1. **Use `<MoviePoster />` Everywhere (`PUB-01`):** Swap raw `<img>` tags in `NowShowingSection`, `ComingSoonSection`, and `BookingScreeningHeader` for `<MoviePoster />` to eliminate all broken-image icons.
2. **Upgrade Fallback Poster Cards (`PUB-02`):** Replace blank `"Poster unavailable"` dark boxes with original editorial typographic/vector poster cards (title, genre, year/runtime, deterministic color block) while preserving strict zero-copyright-download compliance.
3. **Polish Redundant Badges & Copy (`PUB-03`, `PUB-05`, `NAV-06`, `BKG-03`):** Show `Coming Soon (4)` count immediately, deduplicate `Now Showing` & `Vijay Nagar` stacked badges, fix `"Sign in"` wrapping on `/my-bookings`, and update stale Footer/404 copy.

### Phase D — Admin, Accessibility & Performance Hardening
1. **Fix Heading Hierarchy & Form Targets (`PUB-04`, `BKG-04`, `ADM-01`):** Parameterize card heading levels (`h2`/`h3`), normalize `min-h-11` (`44px`) touch targets across navbar, tabs, inputs, toggles, and admin actions.
2. **Bundle Splitting & Request Efficiency (`PERF-01`, `PERF-02`, `PERF-03`):** Split vendor chunks (`motion`, `react-router`) + lazy-load `HomePage` sections or `DesignSystemPage` strictly behind dev/build conditional so main chunk stays `<500 kB`; add gentle Render Free cold-start messaging after 5s initial wait.

### Phase E — Final Responsive & Regression Verification
1. Re-run `npm test`, `npm run typecheck`, `npm run build`, and `./mvnw clean test`.
2. Add DOM/React rendering smoke tests (or local Playwright) covering `/movies`, `/does-not-exist` 404, `<MoviePoster />` usage, Footer links, and the controlled end-to-end `CUSTOMER` booking journey across `360×800`, `390×844`, `768×1024`, `1024×768`, and `1440×900`.

---

## 9. Resolution & Release Verification Update (Phases 7.3H.1–7.3H.5)

**Verified As Of:** 2026-12-23 (`Asia/Kolkata`)  
**Release Tag Candidate:** `v1.0.0` (following verified commit `e702e84`)

### Resolved Findings (Phases H.1–H.4)
- **Routing & Navigation (H.1 — `NAV-01..06`):** `SecurityConfig` and `SpaForwardController` forward browser HTML `GET` navigations (excluding `/api/**` and `/actuator/**`) cleanly to the SPA so unknown URLs render React `NotFoundPage` (`200 text/html`), while `/api/**` and `/actuator/env` stay fail-closed (`401`). Replaced placeholder `/how-it-works`, fixed footer `?tab=` links, deduplicated `MobileMenu`, added `My Bookings` desktop nav link, and aligned footer/404 copy.
- **Original Posters & Fallback Safety (H.2 — `PUB-01`, `PUB-02`, `BKG-02`):** Created 16 original 2:3 SVG posters (`frontend/public/posters/original/*.svg`) and unified poster rendering through `<MoviePoster />` across homepage, catalog, detail, booking, and confirmation views (`16/16` live `200` responses).
- **Booking & Seat-Map Clarity (H.3 — `BKG-01`, `PUB-05`, `PUB-06`, `SM-02`):** Unified headline totals on Ticket Subtotal (`DEMO checkout — no payment collected`), visually separated `Held`, `Booked`, and `Blocked` seats with distinct icons/styles, kept auditorium names visible alongside `Filling fast`, and clarified cinema venue/capacity labels.
- **Accessibility, Admin & Performance (H.4 — `PUB-04`, `BKG-04`, `ADM-01`, `ADM-02`, `PERF-01..03`):** Added `headingLevel` parameterization (`h3` inside `RelatedMoviesSection`), raised header/drawer/tab/auth/footer-nav/admin touch targets to `>=44px` (`min-h-11` / `h-11 w-11`), introduced crimson `AdminErrorAlert` distinct from yellow `DEMO` notes, excluded `DesignSystemPage` from production `dist`, split `vendor-motion` + `vendor-icons` (reducing entry JS from `515.12 kB` to `374.79 kB` locally / `374.78 kB` live), deduplicated initial `/movies` unfiltered fetches with `useMemo` + idempotent tab counters, and added a 4.5s delayed cold-start notice.

### Phase 7.3H.5 Final QA & Known Remaining Notes
- **Automated Checks:** Frontend `npm test` (`101 passed`), `tsc -b --noEmit` (`0 errors`), `vite build` (`passed`), Backend `./mvnw test` (`75 passed, 0 failures, 0 skipped` with Postgres 16 Testcontainers), and single-origin multi-stage `Dockerfile` build (`PASSED`).
- **E2E & Security Checks:** Verified full Customer E2E booking lifecycle (`hold` -> `confirm` -> reload persistence -> `/my-bookings` -> logout/re-login `Booked` seat state & duplicate confirmation guard) and full Admin E2E (`Overview`, `Movies`, `Cinemas`/`Auditoriums`, `Showtimes`, privacy-safe `Bookings` with zero customer PII) against local PostgreSQL 16 + `http://localhost:5173`.
- **Responsive (`360×800`, `390×844`, `768×1024`, `1024×768`, `1440×900`):** `0` horizontal page overflow and `0` broken images across public, booking, auth, and admin screens; mobile seat grid scrolls internally without clipping; sticky `MobileBookingBar` clears footer links; `:focus-visible` outlines confirmed.
- **Accepted Minor Observations:** At narrow mobile (`360×800`), individual grid seat buttons measure `40×40px` to preserve multi-seat row readability inside the horizontal scroll frame, and inline text links inside footer legal attribution (`OMDb` `21px`, `CC BY-NC 4.0` `36px`) stay inline per prose layout conventions. Live production (`2026-12-23 11:29 IST`) retains `30` upcoming demo showtimes across Dec 23–24 IST and requires manual approved reseeding (`backend/scripts/seed_demo_catalog.mjs --apply --allow-remote`) once Dec 24 slots elapse.
