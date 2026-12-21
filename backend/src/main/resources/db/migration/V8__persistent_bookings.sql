-- FlickSeat Phase 5.5B: Persistent Transactional Bookings & BOOKED Inventory Ownership
-- Forward-only migration preserving all V1-V7 checksums untouched.
-- Deletion policy: all foreign keys enforce ON DELETE RESTRICT to preserve historical bookings,
-- immutable price/seat snapshots, and audit references without cascading deletion.

-- 1. Extend seat_holds with CONFIRMED terminal status & confirmed_at timestamp
ALTER TABLE seat_holds
    ADD COLUMN confirmed_at TIMESTAMPTZ;

ALTER TABLE seat_holds
    DROP CONSTRAINT chk_seat_holds_status;

ALTER TABLE seat_holds
    ADD CONSTRAINT chk_seat_holds_status
        CHECK (status IN ('ACTIVE', 'RELEASED', 'EXPIRED', 'CONFIRMED')),
    ADD CONSTRAINT chk_seat_holds_terminal_timestamps CHECK (
        (status = 'CONFIRMED' AND confirmed_at IS NOT NULL AND released_at IS NULL)
        OR (status = 'RELEASED' AND released_at IS NOT NULL AND confirmed_at IS NULL)
        OR (status IN ('ACTIVE', 'EXPIRED') AND released_at IS NULL AND confirmed_at IS NULL)
    );

-- 2. Extend showtime_seat_inventory status to BOOKED (exclusive ownership lives in booking_items)
ALTER TABLE showtime_seat_inventory
    DROP CONSTRAINT chk_ssi_status,
    DROP CONSTRAINT chk_ssi_hold_ownership;

ALTER TABLE showtime_seat_inventory
    ADD CONSTRAINT chk_ssi_status
        CHECK (status IN ('AVAILABLE', 'BLOCKED', 'HELD', 'BOOKED')),
    ADD CONSTRAINT chk_ssi_hold_ownership CHECK (
        (status = 'HELD' AND active_hold_id IS NOT NULL)
        OR (status IN ('AVAILABLE', 'BLOCKED', 'BOOKED') AND active_hold_id IS NULL)
    );

-- 3. Persistent confirmed demo bookings (authoritative historical snapshot)
CREATE TABLE bookings (
    id                  BIGSERIAL    PRIMARY KEY,
    public_id           VARCHAR(64)  NOT NULL,
    user_id             BIGINT       NOT NULL,
    showtime_id         BIGINT       NOT NULL,
    hold_id             BIGINT       NOT NULL,
    status              VARCHAR(24)  NOT NULL,
    checkout_mode       VARCHAR(24)  NOT NULL DEFAULT 'DEMO',
    seat_count          INTEGER      NOT NULL,
    ticket_subtotal_inr INTEGER      NOT NULL,
    movie_public_id     VARCHAR(64)  NOT NULL,
    movie_slug          VARCHAR(120) NOT NULL,
    movie_title         VARCHAR(200) NOT NULL,
    cinema_public_id    VARCHAR(64)  NOT NULL,
    cinema_slug         VARCHAR(120) NOT NULL,
    cinema_name         VARCHAR(200) NOT NULL,
    auditorium_code     VARCHAR(64)  NOT NULL,
    auditorium_name     VARCHAR(120) NOT NULL,
    showtime_starts_at  TIMESTAMPTZ  NOT NULL,
    screening_format    VARCHAR(24)  NOT NULL,
    screening_language  VARCHAR(100) NOT NULL,
    confirmed_at        TIMESTAMPTZ  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_bookings_public_id      UNIQUE (public_id),
    CONSTRAINT uq_bookings_hold_id        UNIQUE (hold_id),
    CONSTRAINT uq_bookings_showtime_id_id UNIQUE (showtime_id, id),
    CONSTRAINT fk_bookings_user           FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_bookings_showtime       FOREIGN KEY (showtime_id) REFERENCES showtimes (id) ON DELETE RESTRICT,
    CONSTRAINT fk_bookings_hold           FOREIGN KEY (hold_id) REFERENCES seat_holds (id) ON DELETE RESTRICT,
    CONSTRAINT fk_bookings_hold_showtime  FOREIGN KEY (showtime_id, hold_id) REFERENCES seat_holds (showtime_id, id) ON DELETE RESTRICT,
    CONSTRAINT chk_bookings_status        CHECK (status IN ('CONFIRMED')),
    CONSTRAINT chk_bookings_checkout_mode CHECK (checkout_mode IN ('DEMO')),
    CONSTRAINT chk_bookings_seat_count    CHECK (seat_count BETWEEN 1 AND 6),
    CONSTRAINT chk_bookings_subtotal      CHECK (ticket_subtotal_inr >= 0),
    CONSTRAINT chk_bookings_format        CHECK (screening_format IN ('FORMAT_70MM', 'FORMAT_35MM', 'IMAX', 'FORMAT_2D'))
);

CREATE INDEX idx_bookings_user_confirmed
    ON bookings (user_id, confirmed_at DESC, id DESC);

CREATE INDEX idx_bookings_showtime
    ON bookings (showtime_id);

-- 4. Immutable per-seat line items belonging to a confirmed booking
CREATE TABLE booking_items (
    id                         BIGSERIAL   PRIMARY KEY,
    booking_id                 BIGINT      NOT NULL,
    showtime_id                BIGINT      NOT NULL,
    showtime_seat_inventory_id BIGINT      NOT NULL,
    seat_public_id             VARCHAR(80) NOT NULL,
    seat_code                  VARCHAR(16) NOT NULL,
    category                   VARCHAR(24) NOT NULL,
    price_inr                  INTEGER     NOT NULL,
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_booking_items_inventory   UNIQUE (showtime_seat_inventory_id),
    CONSTRAINT uq_booking_items_booking_inv UNIQUE (booking_id, showtime_seat_inventory_id),
    CONSTRAINT fk_bi_booking                FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE RESTRICT,
    CONSTRAINT fk_bi_booking_showtime       FOREIGN KEY (showtime_id, booking_id) REFERENCES bookings (showtime_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_bi_inv                    FOREIGN KEY (showtime_seat_inventory_id) REFERENCES showtime_seat_inventory (id) ON DELETE RESTRICT,
    CONSTRAINT fk_bi_inv_showtime           FOREIGN KEY (showtime_id, showtime_seat_inventory_id) REFERENCES showtime_seat_inventory (showtime_id, id) ON DELETE RESTRICT,
    CONSTRAINT chk_bi_category              CHECK (category IN ('CLASSIC', 'PREMIUM', 'ROYAL')),
    CONSTRAINT chk_bi_price_inr             CHECK (price_inr >= 0)
);

CREATE INDEX idx_bi_booking_id ON booking_items (booking_id);

-- 5. Confirmation request idempotency records (no auth/session/payment credentials stored)
CREATE TABLE booking_idempotency_records (
    id              BIGSERIAL    PRIMARY KEY,
    user_id         BIGINT       NOT NULL,
    operation       VARCHAR(32)  NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    hold_public_id  VARCHAR(64)  NOT NULL,
    request_hash    VARCHAR(64)  NOT NULL,
    booking_id      BIGINT       NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at      TIMESTAMPTZ  NOT NULL,

    CONSTRAINT uq_booking_idempotency_scope UNIQUE (user_id, operation, idempotency_key),
    CONSTRAINT fk_bir_user                  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_bir_booking               FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE RESTRICT,
    CONSTRAINT chk_bir_operation            CHECK (operation IN ('CONFIRM_HOLD')),
    CONSTRAINT chk_bir_key_nonblank         CHECK (LENGTH(BTRIM(idempotency_key)) > 0),
    CONSTRAINT chk_bir_expiry_after         CHECK (expires_at > created_at)
);

CREATE INDEX idx_bir_expires_at ON booking_idempotency_records (expires_at);

-- 6. Database-level enforcement of BOOKED inventory ownership & terminal transition rules
CREATE OR REPLACE FUNCTION enforce_showtime_seat_inventory_booked_transitions()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'BOOKED' AND NEW.status <> 'BOOKED' THEN
        RAISE EXCEPTION 'Cannot transition BOOKED seat inventory row % to %', OLD.id, NEW.status
            USING ERRCODE = '23514';
    END IF;

    IF NEW.status = 'BOOKED' AND OLD.status <> 'BOOKED' THEN
        IF OLD.status <> 'HELD' OR OLD.active_hold_id IS NULL THEN
            RAISE EXCEPTION 'Seat inventory row % can only become BOOKED from an active HELD hold', OLD.id
                USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM booking_items bi
            JOIN bookings b ON b.id = bi.booking_id
            WHERE bi.showtime_seat_inventory_id = NEW.id
              AND b.hold_id = OLD.active_hold_id
              AND b.status = 'CONFIRMED'
        ) THEN
            RAISE EXCEPTION 'Seat inventory row % requires a matching CONFIRMED booking item for hold % before becoming BOOKED', OLD.id, OLD.active_hold_id
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ssi_enforce_booked_transitions
    BEFORE UPDATE ON showtime_seat_inventory
    FOR EACH ROW
    EXECUTE FUNCTION enforce_showtime_seat_inventory_booked_transitions();
