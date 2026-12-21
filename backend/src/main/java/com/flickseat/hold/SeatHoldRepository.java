package com.flickseat.hold;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SeatHoldRepository extends JpaRepository<SeatHoldEntity, Long> {

    @Query("""
        SELECT h
        FROM SeatHoldEntity h
        JOIN FETCH h.user u
        JOIN FETCH h.showtime s
        JOIN FETCH s.movie m
        JOIN FETCH s.cinema c
        JOIN FETCH s.auditorium a
        WHERE h.publicId = :publicId
        """)
    Optional<SeatHoldEntity> findDetailedByPublicId(@Param("publicId") String publicId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT h
        FROM SeatHoldEntity h
        WHERE h.publicId = :publicId
        """)
    Optional<SeatHoldEntity> findByPublicIdForUpdate(@Param("publicId") String publicId);

    /**
     * Finds IDs of ACTIVE holds for the screening that either belong to the requesting customer
     * or are already expired and own one or more requested inventory seats.
     * Returned sorted ascending so callers can lock in deterministic ID order.
     */
    @Query("""
        SELECT DISTINCT h.id
        FROM SeatHoldEntity h
        WHERE h.showtime.id = :showtimeId
          AND h.status = com.flickseat.hold.HoldStatus.ACTIVE
          AND (
              h.user.id = :userId
              OR (
                  h.expiresAt <= :now
                  AND EXISTS (
                      SELECT 1
                      FROM ShowtimeSeatInventoryEntity inv
                      WHERE inv.activeHold = h
                        AND inv.auditoriumSeat.publicId IN :seatPublicIds
                  )
              )
          )
        ORDER BY h.id ASC
        """)
    List<Long> findCandidateActiveHoldIdsForCreate(
        @Param("showtimeId") Long showtimeId,
        @Param("userId") Long userId,
        @Param("seatPublicIds") Collection<String> seatPublicIds,
        @Param("now") Instant now
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT h
        FROM SeatHoldEntity h
        WHERE h.id IN :ids
        ORDER BY h.id ASC
        """)
    List<SeatHoldEntity> findAllByIdInOrderByIdAscForUpdate(@Param("ids") Collection<Long> ids);

    /**
     * Claims a bounded batch of expired ACTIVE holds using FOR UPDATE SKIP LOCKED
     * so concurrent scheduler ticks never block each other.
     */
    @Query(
        value = """
            SELECT h.id
            FROM seat_holds h
            WHERE h.status = 'ACTIVE'
              AND h.expires_at <= :now
            ORDER BY h.expires_at ASC, h.id ASC
            LIMIT :batchSize
            FOR UPDATE SKIP LOCKED
            """,
        nativeQuery = true
    )
    List<Long> findExpiredActiveHoldIdsForUpdateSkipLocked(
        @Param("now") Instant now,
        @Param("batchSize") int batchSize
    );
}
