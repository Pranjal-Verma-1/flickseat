package com.flickseat.hold;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface HoldIdempotencyRecordRepository extends JpaRepository<HoldIdempotencyRecordEntity, Long> {

    @Query("""
        SELECT rec
        FROM HoldIdempotencyRecordEntity rec
        JOIN FETCH rec.hold h
        WHERE rec.user.id = :userId
          AND rec.operation = :operation
          AND rec.idempotencyKey = :idempotencyKey
        """)
    Optional<HoldIdempotencyRecordEntity> findDetailedByScope(
        @Param("userId") Long userId,
        @Param("operation") String operation,
        @Param("idempotencyKey") String idempotencyKey
    );
}
