package com.flickseat.inventory;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ShowtimeSeatInventoryRepository extends JpaRepository<ShowtimeSeatInventoryEntity, Long> {

    interface ShowtimeInventorySummaryProjection {
        Long getShowtimeId();

        long getTotalInventoryCount();

        long getActiveInventoryCount();

        long getActiveAvailableCount();

        Integer getMinAvailablePriceInr();
    }

    @Query("""
        SELECT inv
        FROM ShowtimeSeatInventoryEntity inv
        JOIN FETCH inv.auditoriumSeat seat
        LEFT JOIN FETCH inv.activeHold
        WHERE inv.showtime.id = :showtimeId
        ORDER BY seat.rowIndex ASC, seat.seatNumber ASC
        """)
    List<ShowtimeSeatInventoryEntity> findDetailedByShowtimeIdOrderByRowAndSeat(
        @Param("showtimeId") Long showtimeId
    );

    @Query(
        value = """
            SELECT inv.*
            FROM showtime_seat_inventory inv
            JOIN auditorium_seats seat ON seat.id = inv.auditorium_seat_id
            WHERE inv.showtime_id = :showtimeId
              AND seat.public_id IN (:seatPublicIds)
            ORDER BY inv.id ASC
            FOR UPDATE OF inv
            """,
        nativeQuery = true
    )
    List<ShowtimeSeatInventoryEntity> findAllByShowtimeIdAndSeatPublicIdsOrderByIdAscForUpdate(
        @Param("showtimeId") Long showtimeId,
        @Param("seatPublicIds") Collection<String> seatPublicIds
    );

    @Query(
        value = """
            SELECT inv.*
            FROM showtime_seat_inventory inv
            JOIN auditorium_seats seat ON seat.id = inv.auditorium_seat_id
            WHERE (inv.showtime_id = :showtimeId AND seat.public_id IN (:seatPublicIds))
               OR inv.active_hold_id IN (:expiredHoldIds)
            ORDER BY inv.id ASC
            FOR UPDATE OF inv
            """,
        nativeQuery = true
    )
    List<ShowtimeSeatInventoryEntity> findAllForCreateWithExpiredHoldIdsOrderByIdAscForUpdate(
        @Param("showtimeId") Long showtimeId,
        @Param("seatPublicIds") Collection<String> seatPublicIds,
        @Param("expiredHoldIds") Collection<Long> expiredHoldIds
    );

    @Query(
        value = """
            SELECT inv.*
            FROM showtime_seat_inventory inv
            WHERE inv.id IN (:ids)
            ORDER BY inv.id ASC
            FOR UPDATE OF inv
            """,
        nativeQuery = true
    )
    List<ShowtimeSeatInventoryEntity> findAllByIdInOrderByIdAscForUpdate(
        @Param("ids") Collection<Long> ids
    );

    @Query(
        value = """
            SELECT inv.*
            FROM showtime_seat_inventory inv
            WHERE inv.active_hold_id IN (:holdIds)
            ORDER BY inv.id ASC
            FOR UPDATE OF inv
            """,
        nativeQuery = true
    )
    List<ShowtimeSeatInventoryEntity> findAllByActiveHoldIdInOrderByIdAscForUpdate(
        @Param("holdIds") Collection<Long> holdIds
    );

    long countByShowtimeId(Long showtimeId);

    @Query("""
        SELECT COUNT(inv.id)
        FROM ShowtimeSeatInventoryEntity inv
        WHERE inv.showtime.id = :showtimeId
          AND inv.auditoriumSeat.active = TRUE
        """)
    long countActiveSeatInventoryByShowtimeId(@Param("showtimeId") Long showtimeId);

    @Query(
        value = """
            SELECT
                inv.showtime_id AS showtimeId,
                COUNT(*) AS totalInventoryCount,
                COUNT(*) FILTER (WHERE seat.is_active = TRUE) AS activeInventoryCount,
                COUNT(*) FILTER (
                    WHERE seat.is_active = TRUE
                      AND (
                          inv.status = 'AVAILABLE'
                          OR (
                              inv.status = 'HELD'
                              AND (sh.id IS NULL OR sh.status <> 'ACTIVE' OR sh.expires_at <= :now)
                          )
                      )
                ) AS activeAvailableCount,
                MIN(inv.price_inr) FILTER (
                    WHERE seat.is_active = TRUE
                      AND (
                          inv.status = 'AVAILABLE'
                          OR (
                              inv.status = 'HELD'
                              AND (sh.id IS NULL OR sh.status <> 'ACTIVE' OR sh.expires_at <= :now)
                          )
                      )
                ) AS minAvailablePriceInr
            FROM showtime_seat_inventory inv
            JOIN auditorium_seats seat ON seat.id = inv.auditorium_seat_id
            LEFT JOIN seat_holds sh ON sh.id = inv.active_hold_id
            WHERE inv.showtime_id IN (:showtimeIds)
            GROUP BY inv.showtime_id
            """,
        nativeQuery = true
    )
    List<ShowtimeInventorySummaryProjection> summarizeByShowtimeIds(
        @Param("showtimeIds") Collection<Long> showtimeIds,
        @Param("now") Instant now
    );
}
