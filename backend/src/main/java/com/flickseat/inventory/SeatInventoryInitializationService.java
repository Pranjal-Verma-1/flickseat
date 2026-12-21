package com.flickseat.inventory;

import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactionally materializes per-showtime inventory rows from the screening's physical
 * {@code auditorium_seats}, deriving seat price from {@code showtimes.base_price_inr +
 * auditorium_seats.price_surcharge_inr}. Uses PostgreSQL {@code ON CONFLICT DO NOTHING}
 * for race-free idempotent execution without overwriting existing rows or prices.
 */
@Service
public class SeatInventoryInitializationService {

    public record InitializationOutcome(
        int expectedSeatCount,
        int createdCount,
        int totalInventoryCount
    ) {
    }

    private final ShowtimeRepository showtimeRepository;
    private final AuditoriumSeatRepository auditoriumSeatRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final JdbcTemplate jdbcTemplate;

    public SeatInventoryInitializationService(
        ShowtimeRepository showtimeRepository,
        AuditoriumSeatRepository auditoriumSeatRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        JdbcTemplate jdbcTemplate
    ) {
        this.showtimeRepository = showtimeRepository;
        this.auditoriumSeatRepository = auditoriumSeatRepository;
        this.inventoryRepository = inventoryRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public InitializationOutcome initializeInventoryForShowtime(Long showtimeId) {
        if (showtimeId == null) {
            throw new IllegalArgumentException("showtimeId must not be null.");
        }

        ShowtimeEntity showtime = showtimeRepository.findById(showtimeId)
            .orElseThrow(() -> new ResourceNotFoundException("Showtime id %d was not found.".formatted(showtimeId)));

        Long auditoriumId = showtime.getAuditorium().getId();
        long expectedActiveSeats = auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(auditoriumId);
        if (expectedActiveSeats <= 0) {
            throw new SeatInventoryInitializationException(
                "Cannot initialize inventory for showtime '%s': auditorium '%s' has no active physical seats."
                    .formatted(showtime.getPublicId(), showtime.getAuditorium().getCode())
            );
        }

        // Reject overflowing integer arithmetic before issuing database writes
        Integer maxSurcharge = jdbcTemplate.queryForObject(
            "SELECT COALESCE(MAX(price_surcharge_inr), 0) FROM auditorium_seats WHERE auditorium_id = ? AND is_active = TRUE",
            Integer.class,
            auditoriumId
        );
        try {
            Math.addExact(showtime.getBasePriceInr(), maxSurcharge != null ? maxSurcharge : 0);
        } catch (ArithmeticException ex) {
            throw new SeatInventoryInitializationException(
                "Computed seat price exceeds integer INR bounds for showtime '%s'.".formatted(showtime.getPublicId())
            );
        }

        int createdCount = jdbcTemplate.update(
            """
            INSERT INTO showtime_seat_inventory (
                showtime_id,
                auditorium_id,
                auditorium_seat_id,
                status,
                price_inr,
                version,
                created_at,
                updated_at
            )
            SELECT
                s.id,
                s.auditorium_id,
                a_seat.id,
                'AVAILABLE',
                s.base_price_inr + a_seat.price_surcharge_inr,
                0,
                CURRENT_TIMESTAMP,
                CURRENT_TIMESTAMP
            FROM showtimes s
            JOIN auditorium_seats a_seat
              ON a_seat.auditorium_id = s.auditorium_id
             AND a_seat.is_active = TRUE
            WHERE s.id = ?
            ON CONFLICT (showtime_id, auditorium_seat_id) DO NOTHING
            """,
            showtimeId
        );

        long totalInventoryCount = inventoryRepository.countByShowtimeId(showtimeId);
        long activeInventoryCount = inventoryRepository.countActiveSeatInventoryByShowtimeId(showtimeId);
        if (totalInventoryCount != expectedActiveSeats || activeInventoryCount != expectedActiveSeats) {
            throw new SeatInventoryInitializationException(
                "Inconsistent seat inventory state for showtime '%s': expected %d active seats, found %d rows (%d active)."
                    .formatted(showtime.getPublicId(), expectedActiveSeats, totalInventoryCount, activeInventoryCount)
            );
        }

        return new InitializationOutcome((int) expectedActiveSeats, createdCount, (int) totalInventoryCount);
    }
}
