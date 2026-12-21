-- FlickSeat Phase 5.5A: Transactional Seat Holds, Hold Ownership, & Request Idempotency
-- Forward-only migration preserving all V1-V6 checksums cleanly.
-- Deletion policy: all foreign keys enforce ON DELETE RESTRICT to prevent cascading loss
-- of active/historical hold audits, price snapshots, or idempotency logs.

-- 1. Persistent temporary seat holds
CREATE TABLE seat_holds (
    id                  BIGSERIAL   PRIMARY KEY,
    public_id           VARCHAR(64) NOT NULL,
    user_id             BIGINT      NOT NULL,
    showtime_id         BIGINT      NOT NULL,
    status              VARCHAR(24) NOT NULL,
    ticket_subtotal_inr INTEGER     NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at          TIMESTAMPTZ NOT NULL,
    released_at         TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_seat_holds_public_id      UNIQUE (public_id),
    CONSTRAINT uq_seat_holds_showtime_id_id UNIQUE (showtime_id, id),
    CONSTRAINT fk_seat_holds_user           FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_seat_holds_showtime       FOREIGN KEY (showtime_id) REFERENCES showtimes (id) ON DELETE RESTRICT,
    CONSTRAINT chk_seat_holds_status        CHECK (status IN ('ACTIVE', 'RELEASED', 'EXPIRED')),
    CONSTRAINT chk_seat_holds_subtotal      CHECK (ticket_subtotal_inr >= 0),
    CONSTRAINT chk_seat_holds_expiry_after  CHECK (expires_at > created_at)
);

-- At most one ACTIVE hold per authenticated customer per screening
CREATE UNIQUE INDEX uq_seat_holds_active_user_showtime
    ON seat_holds (user_id, showtime_id)
    WHERE status = 'ACTIVE';

-- Fast scheduled expiration scans
CREATE INDEX idx_seat_holds_active_expires_at
    ON seat_holds (expires_at)
    WHERE status = 'ACTIVE';

CREATE INDEX idx_seat_holds_user_created
    ON seat_holds (user_id, created_at DESC);

-- 2. Extend showtime_seat_inventory with HELD status & explicit hold ownership
ALTER TABLE showtime_seat_inventory
    ADD CONSTRAINT uq_ssi_showtime_id_id UNIQUE (showtime_id, id);

ALTER TABLE showtime_seat_inventory
    DROP CONSTRAINT chk_ssi_status;

ALTER TABLE showtime_seat_inventory
    ADD COLUMN active_hold_id BIGINT,
    ADD CONSTRAINT chk_ssi_status CHECK (status IN ('AVAILABLE', 'BLOCKED', 'HELD')),
    ADD CONSTRAINT fk_ssi_active_hold FOREIGN KEY (active_hold_id) REFERENCES seat_holds (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_ssi_hold_same_showtime FOREIGN KEY (showtime_id, active_hold_id) REFERENCES seat_holds (showtime_id, id) ON DELETE RESTRICT,
    ADD CONSTRAINT chk_ssi_hold_ownership CHECK (
        (status = 'HELD' AND active_hold_id IS NOT NULL)
        OR (status IN ('AVAILABLE', 'BLOCKED') AND active_hold_id IS NULL)
    );

CREATE INDEX idx_ssi_active_hold
    ON showtime_seat_inventory (active_hold_id)
    WHERE active_hold_id IS NOT NULL;

-- 3. Immutable per-hold seat line items (audit & snapshot history preserved across expiry/release)
CREATE TABLE seat_hold_items (
    id                         BIGSERIAL   PRIMARY KEY,
    hold_id                    BIGINT      NOT NULL,
    showtime_id                BIGINT      NOT NULL,
    showtime_seat_inventory_id BIGINT      NOT NULL,
    seat_public_id             VARCHAR(80) NOT NULL,
    seat_code                  VARCHAR(16) NOT NULL,
    category                   VARCHAR(24) NOT NULL,
    price_inr                  INTEGER     NOT NULL,
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_seat_hold_items_hold_inv UNIQUE (hold_id, showtime_seat_inventory_id),
    CONSTRAINT fk_shi_hold                 FOREIGN KEY (hold_id) REFERENCES seat_holds (id) ON DELETE RESTRICT,
    CONSTRAINT fk_shi_hold_showtime        FOREIGN KEY (showtime_id, hold_id) REFERENCES seat_holds (showtime_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_shi_inv                  FOREIGN KEY (showtime_seat_inventory_id) REFERENCES showtime_seat_inventory (id) ON DELETE RESTRICT,
    CONSTRAINT fk_shi_inv_showtime         FOREIGN KEY (showtime_id, showtime_seat_inventory_id) REFERENCES showtime_seat_inventory (showtime_id, id) ON DELETE RESTRICT,
    CONSTRAINT chk_shi_category            CHECK (category IN ('CLASSIC', 'PREMIUM', 'ROYAL')),
    CONSTRAINT chk_shi_price_inr           CHECK (price_inr >= 0)
);

CREATE INDEX idx_shi_hold_id ON seat_hold_items (hold_id);
CREATE INDEX idx_shi_inventory_id ON seat_hold_items (showtime_seat_inventory_id);

-- 4. Database-backed hold request idempotency records (no auth/session/CSRF secrets stored)
CREATE TABLE hold_idempotency_records (
    id                 BIGSERIAL    PRIMARY KEY,
    user_id            BIGINT       NOT NULL,
    operation          VARCHAR(32)  NOT NULL,
    idempotency_key    VARCHAR(128) NOT NULL,
    showtime_public_id VARCHAR(120) NOT NULL,
    request_hash       VARCHAR(64)  NOT NULL,
    hold_id            BIGINT       NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at         TIMESTAMPTZ  NOT NULL,

    CONSTRAINT uq_hold_idempotency_scope UNIQUE (user_id, operation, idempotency_key),
    CONSTRAINT fk_hir_user               FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_hir_hold               FOREIGN KEY (hold_id) REFERENCES seat_holds (id) ON DELETE RESTRICT,
    CONSTRAINT chk_hir_operation         CHECK (operation IN ('CREATE_HOLD')),
    CONSTRAINT chk_hir_key_nonblank      CHECK (LENGTH(BTRIM(idempotency_key)) > 0),
    CONSTRAINT chk_hir_expiry_after      CHECK (expires_at > created_at)
);

CREATE INDEX idx_hir_expires_at ON hold_idempotency_records (expires_at);
