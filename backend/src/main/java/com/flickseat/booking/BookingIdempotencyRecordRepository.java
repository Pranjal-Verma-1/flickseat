package com.flickseat.booking;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingIdempotencyRecordRepository extends JpaRepository<BookingIdempotencyRecordEntity, Long> {

    @Query("""
        SELECT rec
        FROM BookingIdempotencyRecordEntity rec
        JOIN FETCH rec.booking b
        JOIN FETCH b.hold h
        JOIN FETCH b.showtime s
        WHERE rec.user.id = :userId
          AND rec.operation = :operation
          AND rec.idempotencyKey = :idempotencyKey
        """)
    Optional<BookingIdempotencyRecordEntity> findDetailedByScope(
        @Param("userId") Long userId,
        @Param("operation") String operation,
        @Param("idempotencyKey") String idempotencyKey
    );
}
