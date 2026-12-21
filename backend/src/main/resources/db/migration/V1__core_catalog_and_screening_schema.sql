-- FlickSeat Phase 5.1 Core Catalog & Screening Schema
-- Owns tables: movies, cinemas, auditoriums, auditorium_seats, showtimes.
-- Transactional inventory, seat holds, bookings, and users are deferred to Phase 5.2+.

CREATE TABLE movies (
    id                BIGSERIAL    PRIMARY KEY,
    public_id         VARCHAR(64)  NOT NULL,
    slug              VARCHAR(120) NOT NULL,
    title             VARCHAR(200) NOT NULL,
    tagline           VARCHAR(240),
    synopsis          TEXT         NOT NULL,
    expanded_synopsis TEXT,
    genre             VARCHAR(100) NOT NULL,
    duration_minutes  INTEGER      NOT NULL,
    language          VARCHAR(100) NOT NULL,
    age_rating        VARCHAR(20)  NOT NULL,
    director          VARCHAR(160),
    release_window    VARCHAR(120),
    release_label     VARCHAR(80),
    release_status    VARCHAR(32)  NOT NULL,
    poster_path       VARCHAR(255) NOT NULL,
    poster_alt        TEXT,
    supported_formats VARCHAR(120) NOT NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_movies_public_id      UNIQUE (public_id),
    CONSTRAINT uq_movies_slug           UNIQUE (slug),
    CONSTRAINT chk_movies_duration      CHECK (duration_minutes > 0),
    CONSTRAINT chk_movies_release_state CHECK (release_status IN ('NOW_SHOWING', 'COMING_SOON'))
);

CREATE INDEX idx_movies_release_status ON movies (release_status);

CREATE TABLE cinemas (
    id                BIGSERIAL    PRIMARY KEY,
    public_id         VARCHAR(64)  NOT NULL,
    slug              VARCHAR(120) NOT NULL,
    name              VARCHAR(200) NOT NULL,
    area              VARCHAR(120) NOT NULL,
    location          VARCHAR(200) NOT NULL,
    address           VARCHAR(255) NOT NULL,
    short_description TEXT         NOT NULL,
    description       TEXT         NOT NULL,
    screen_summary    VARCHAR(160),
    auditorium_info   VARCHAR(240),
    illustration_path VARCHAR(255) NOT NULL,
    illustration_alt  TEXT,
    timezone          VARCHAR(64)  NOT NULL DEFAULT 'Asia/Kolkata',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_cinemas_public_id UNIQUE (public_id),
    CONSTRAINT uq_cinemas_slug      UNIQUE (slug)
);

CREATE INDEX idx_cinemas_area ON cinemas (area);

CREATE TABLE auditoriums (
    id                BIGSERIAL    PRIMARY KEY,
    cinema_id         BIGINT       NOT NULL,
    code              VARCHAR(64)  NOT NULL,
    name              VARCHAR(120) NOT NULL,
    total_rows        INTEGER      NOT NULL,
    seats_per_row     INTEGER      NOT NULL,
    aisle_after_seat  INTEGER,
    supported_formats VARCHAR(120) NOT NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_auditoriums_cinema     FOREIGN KEY (cinema_id) REFERENCES cinemas (id) ON DELETE RESTRICT,
    CONSTRAINT uq_auditoriums_cinema_code UNIQUE (cinema_id, code),
    CONSTRAINT chk_auditoriums_rows      CHECK (total_rows > 0),
    CONSTRAINT chk_auditoriums_cols      CHECK (seats_per_row > 0),
    CONSTRAINT chk_auditoriums_aisle     CHECK (aisle_after_seat IS NULL OR aisle_after_seat >= 0)
);

CREATE INDEX idx_auditoriums_cinema_id ON auditoriums (cinema_id);

CREATE TABLE auditorium_seats (
    id                  BIGSERIAL   PRIMARY KEY,
    auditorium_id       BIGINT      NOT NULL,
    seat_code           VARCHAR(16) NOT NULL,
    row_label           VARCHAR(8)  NOT NULL,
    row_index           INTEGER     NOT NULL,
    seat_number         INTEGER     NOT NULL,
    category            VARCHAR(24) NOT NULL,
    price_surcharge_inr INTEGER     NOT NULL DEFAULT 0,
    is_accessible       BOOLEAN     NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN     NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_auditorium_seats_auditorium FOREIGN KEY (auditorium_id) REFERENCES auditoriums (id) ON DELETE CASCADE,
    CONSTRAINT uq_auditorium_seats_coords     UNIQUE (auditorium_id, row_label, seat_number),
    CONSTRAINT uq_auditorium_seats_code       UNIQUE (auditorium_id, seat_code),
    CONSTRAINT chk_auditorium_seats_row_idx   CHECK (row_index >= 0),
    CONSTRAINT chk_auditorium_seats_number    CHECK (seat_number > 0),
    CONSTRAINT chk_auditorium_seats_category  CHECK (category IN ('CLASSIC', 'PREMIUM', 'ROYAL')),
    CONSTRAINT chk_auditorium_seats_surcharge CHECK (price_surcharge_inr >= 0)
);

CREATE INDEX idx_auditorium_seats_auditorium_id ON auditorium_seats (auditorium_id);

CREATE TABLE showtimes (
    id                  BIGSERIAL    PRIMARY KEY,
    public_id           VARCHAR(120) NOT NULL,
    movie_id            BIGINT       NOT NULL,
    cinema_id           BIGINT       NOT NULL,
    auditorium_id       BIGINT       NOT NULL,
    starts_at           TIMESTAMPTZ  NOT NULL,
    ends_at             TIMESTAMPTZ  NOT NULL,
    format              VARCHAR(24)  NOT NULL,
    language            VARCHAR(100) NOT NULL,
    base_price_inr      INTEGER      NOT NULL,
    availability_status VARCHAR(24)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_showtimes_public_id     UNIQUE (public_id),
    CONSTRAINT fk_showtimes_movie         FOREIGN KEY (movie_id) REFERENCES movies (id) ON DELETE RESTRICT,
    CONSTRAINT fk_showtimes_cinema        FOREIGN KEY (cinema_id) REFERENCES cinemas (id) ON DELETE RESTRICT,
    CONSTRAINT fk_showtimes_auditorium    FOREIGN KEY (auditorium_id) REFERENCES auditoriums (id) ON DELETE RESTRICT,
    CONSTRAINT chk_showtimes_format       CHECK (format IN ('FORMAT_70MM', 'FORMAT_35MM', 'IMAX', 'FORMAT_2D')),
    CONSTRAINT chk_showtimes_base_price   CHECK (base_price_inr >= 0),
    CONSTRAINT chk_showtimes_availability CHECK (availability_status IN ('AVAILABLE', 'FILLING_FAST', 'SOLD_OUT')),
    CONSTRAINT chk_showtimes_time_range   CHECK (ends_at > starts_at)
);

CREATE INDEX idx_showtimes_movie_starts_at      ON showtimes (movie_id, starts_at);
CREATE INDEX idx_showtimes_cinema_starts_at     ON showtimes (cinema_id, starts_at);
CREATE INDEX idx_showtimes_auditorium_starts_at ON showtimes (auditorium_id, starts_at);
