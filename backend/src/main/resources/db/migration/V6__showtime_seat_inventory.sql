-- FlickSeat Phase 5.4A: Physical Seat Public IDs & Per-Showtime Seat Inventory Schema
-- Preserves applied V1, V2, V3, V4, and V5 checksums cleanly on both schema-only and local databases.

-- 1. Guarantee stable non-PK public identifiers on physical auditorium seats and composite FKs
ALTER TABLE auditorium_seats
    ADD COLUMN public_id VARCHAR(80) NOT NULL DEFAULT ('seat-' || gen_random_uuid()::text);

ALTER TABLE auditorium_seats
    ADD CONSTRAINT uq_auditorium_seats_public_id UNIQUE (public_id);

ALTER TABLE auditorium_seats
    ADD CONSTRAINT uq_auditorium_seats_auditorium_id_id UNIQUE (auditorium_id, id);

ALTER TABLE showtimes
    ADD CONSTRAINT uq_showtimes_auditorium_id_id UNIQUE (auditorium_id, id);

-- 2. Authoritative per-showtime seat inventory
-- Deletion policy:
--   All inventory foreign keys use ON DELETE RESTRICT to prevent silent cascade loss of
--   screening inventory or physical seat history once Phase 5.5 holds and bookings reference rows.
CREATE TABLE showtime_seat_inventory (
    id                 BIGSERIAL   PRIMARY KEY,
    showtime_id        BIGINT      NOT NULL,
    auditorium_id      BIGINT      NOT NULL,
    auditorium_seat_id BIGINT      NOT NULL,
    status             VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE',
    price_inr          INTEGER     NOT NULL,
    version            BIGINT      NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_ssi_showtime_seat       UNIQUE (showtime_id, auditorium_seat_id),
    CONSTRAINT fk_ssi_showtime            FOREIGN KEY (showtime_id) REFERENCES showtimes (id) ON DELETE RESTRICT,
    CONSTRAINT fk_ssi_auditorium          FOREIGN KEY (auditorium_id) REFERENCES auditoriums (id) ON DELETE RESTRICT,
    CONSTRAINT fk_ssi_auditorium_seat     FOREIGN KEY (auditorium_seat_id) REFERENCES auditorium_seats (id) ON DELETE RESTRICT,
    CONSTRAINT fk_ssi_showtime_auditorium FOREIGN KEY (auditorium_id, showtime_id) REFERENCES showtimes (auditorium_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_ssi_seat_auditorium     FOREIGN KEY (auditorium_id, auditorium_seat_id) REFERENCES auditorium_seats (auditorium_id, id) ON DELETE RESTRICT,
    CONSTRAINT chk_ssi_status             CHECK (status IN ('AVAILABLE', 'BLOCKED')),
    CONSTRAINT chk_ssi_price_inr          CHECK (price_inr >= 0),
    CONSTRAINT chk_ssi_version            CHECK (version >= 0)
);

CREATE INDEX idx_ssi_showtime_status ON showtime_seat_inventory (showtime_id, status);
CREATE INDEX idx_ssi_auditorium_seat ON showtime_seat_inventory (auditorium_seat_id);
