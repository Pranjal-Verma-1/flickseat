# FlickSeat Architecture

## Overview

FlickSeat separates the editorial React + TypeScript web application (`frontend/`) from the Java 21 / Spring Boot / PostgreSQL modular monolith API (`backend/`).

## Frontend Architecture (`frontend/src/`)

```text
src/
├── assets/         # Original SVG textures & graphic primitives
├── components/
│   ├── auth/       # AuthPageFrame, login & registration form components
│   ├── booking/    # SeatMap, BookingSummary, BookingScreeningHeader, BookingProgress, UnavailableState
│   ├── brand/      # BrandLogo, TicketShape masks, PaperTexture
│   ├── cinema-detail/ & cinemas/
│   ├── discovery/  # DiscoveryErrorCard, skeletons
│   ├── home/       # Editorial homepage showcase & preview widgets
│   ├── layout/     # AnnouncementBar, Navbar, MobileMenu, Footer, PageShell
│   ├── movie-detail/ & movies/
│   ├── showtimes/  # Shared ShowtimeSlotButton
│   └── ui/         # Button, Container, SectionHeading, TicketCard, PerforatedCard, Sticker, Modal
├── contexts/       # AuthContext (session restoration, login, logout, same-tab CSRF sync)
├── data/
│   ├── bookingDraft.ts          # Versioned sessionStorage draft (v2 with price baseline & v1 cleanup)
│   ├── bookingBackendBridge.ts  # Authoritative seat-map adapter, reconciliation & demo checkout bridge
│   ├── demoBookings.ts          # Session-only demo ticket repository
│   └── seats.ts                 # Shared Seat/Layout/Totals types (client grid only retained for tests/preview)
├── hooks/          # useDiscoveryQuery (AbortController + monotonic seqRef stale guard)
├── lib/            # discoveryClient, discoveryAdapters, authClient, motion, cn
├── pages/          # Lazy-loaded routes: Home, Movies, MovieDetail, Cinemas, CinemaDetail, Booking*, Auth, MyBookings
└── types/          # Backend DTOs & normalized frontend TypeScript contracts
```

---

## Frontend Seat Map Data Flow & Inventory Integration (Phase 5.4B)

1. **Authoritative Read (`GET /api/v1/showtimes/{id}/seats`):**
   - `BookingPage` and `BookingReviewPage` fetch canonical seat inventory via `discoveryClient.getShowtimeSeats(id, signal)`.
   - `adaptSeatMap` validates all auditorium dimensions, row/seat ordering, `aisleAfter` flags, accessibility markers, inventory statuses (`AVAILABLE` / `BLOCKED` / `HELD` / `BOOKED`), persisted per-seat `priceInr`, `startingAvailablePriceInr`, and `bookable` flags (`HELD` and `BOOKED` seats render as unavailable/non-selectable in `buildAuditoriumLayoutFromSeatMap`).
   - `buildAuditoriumLayoutFromSeatMap` renders seat positions and category tiers directly from backend records without regenerating auditorium geometry or occupancy on the client.
2. **Backend-Authoritative Pricing:**
   - Every seat's checkout price comes exclusively from its persisted backend `priceInr` (`showtimes.base_price_inr + auditorium_seats.price_surcharge_inr` computed on the server).
   - No client-side category surcharges are added onto `ShowtimeResponse.priceInr`.
   - Illustrative demo fees (`DEMO_FEE_PER_TICKET_INR`) remain frontend-only during this phase and are displayed separately.
   - `startingAvailablePriceInr === null` (when non-bookable or all seats are blocked) never displays as `₹0`.
3. **Booking Draft Schema Compatibility (`bookingDraft.ts`):**
   - **Draft v2 (`flickseat:booking-draft:v2:<showtimeId>`):** Stores canonical `showtimeId`, backend public seat IDs (`selectedSeatIds`), per-seat price baseline (`seatPrices`), `updatedAt`, and `submissionToken`.
   - `sessionStorage` is treated as untrusted input: ticket subtotals and totals are always recalculated from live backend seat prices.
   - Older **Draft v1** entries containing legacy simulated seat codes (such as `C3`, `C4`) are detected safely and discarded with an explicit user message rather than silently mapping codes to database seat IDs.
4. **Inventory Refresh & Conflict Reconciliation:**
   - Authoritative inventory is fetched on initial `/booking/:showId` load, on explicit **Refresh seats**, before proceeding to `/review`, when opening `/booking/:showId/review`, and immediately before confirming a demo ticket.
   - Every fetch uses `AbortController` cancellation and monotonic request sequencing to drop stale out-of-order responses.
   - **Unavailable Seat Conflict:** If any selected seat becomes `BLOCKED`, it is identified by human-readable `seatCode`, removed from selection/draft, explained via an accessible alert banner, and confirmation is blocked until the user reviews the updated selection.
   - **Persisted Price Drift:** If any selected seat's backend `priceInr` changes between selection and review/confirmation, the new total is calculated from PostgreSQL prices and confirmation requires explicit checkbox acknowledgment of the updated price.
5. **Error & Unavailable States:**
   - Distinguishes `409 SEAT_INVENTORY_UNAVAILABLE` (missing/incomplete inventory with Retry), `404 RESOURCE_NOT_FOUND` (unknown/`COMING_SOON` screening), retired `show-\d+` legacy aliases, `NETWORK_ERROR` (backend offline with Retry), `SERVER_ERROR`, `INVALID_RESPONSE`, `elapsed`, `SOLD_OUT`, and zero-selectable-seat states. Failed revalidations clear stale interactive charts rather than pretending stale inventory is bookable.
6. **Demo Confirmation Limitations & Phase 5.6 Frontend Checkout Roadmap:**
   - Phase 5.5B completes transactional backend holds, persistent `bookings` / `booking_items`, `BOOKED` inventory lifecycle, idempotent hold confirmation (`POST /api/v1/holds/{holdId}/confirm`), and customer booking reads (`GET /api/v1/bookings`, `GET /api/v1/bookings/{bookingId}`) as a demo checkout (`checkoutMode: DEMO`, `paymentCaptured: false`); however, the React demo checkout still persists simulated tickets strictly to browser `sessionStorage`.
   - Frontend hold countdown wiring, live `/holds` + `/bookings` integration, and payment gateway/admin workflows arrive in **Phase 5.6+**.
