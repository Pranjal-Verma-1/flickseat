-- Phase 5.3A: Discovery read metadata and composite cinema/auditorium integrity constraints.

ALTER TABLE movies
    ADD COLUMN cast_members VARCHAR(500) NOT NULL DEFAULT '';

ALTER TABLE cinemas
    ADD COLUMN short_code VARCHAR(32) NOT NULL DEFAULT '',
    ADD COLUMN amenities VARCHAR(500) NOT NULL DEFAULT '';

CREATE UNIQUE INDEX uq_cinemas_short_code
    ON cinemas (short_code)
    WHERE short_code <> '';

-- Guarantee every showtime's auditorium actually belongs to its listed cinema.
ALTER TABLE auditoriums
    ADD CONSTRAINT uq_auditoriums_cinema_id_id UNIQUE (cinema_id, id);

ALTER TABLE showtimes
    ADD CONSTRAINT fk_showtimes_cinema_auditorium
        FOREIGN KEY (cinema_id, auditorium_id)
        REFERENCES auditoriums (cinema_id, id)
        ON DELETE RESTRICT;
