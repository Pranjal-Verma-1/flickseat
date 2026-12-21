package com.flickseat.booking;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingRepository extends JpaRepository<BookingEntity, Long> {

    @Query("""
        SELECT b
        FROM BookingEntity b
        JOIN FETCH b.hold h
        JOIN FETCH b.showtime s
        WHERE b.publicId = :bookingPublicId
          AND b.user.publicId = :userPublicId
        """)
    Optional<BookingEntity> findDetailedByPublicIdAndUserPublicId(
        @Param("bookingPublicId") String bookingPublicId,
        @Param("userPublicId") String userPublicId
    );

    @Query("""
        SELECT b.publicId
        FROM BookingEntity b
        WHERE b.hold.id = :holdId
        """)
    Optional<String> findPublicIdByHoldId(@Param("holdId") Long holdId);

    @Query(
        value = """
            SELECT b
            FROM BookingEntity b
            JOIN FETCH b.hold h
            JOIN FETCH b.showtime s
            WHERE b.user.publicId = :userPublicId
            """,
        countQuery = """
            SELECT COUNT(b.id)
            FROM BookingEntity b
            WHERE b.user.publicId = :userPublicId
            """
    )
    Page<BookingEntity> findPageByUserPublicId(
        @Param("userPublicId") String userPublicId,
        Pageable pageable
    );

    @Query(
        value = """
            SELECT b
            FROM BookingEntity b
            JOIN FETCH b.hold h
            JOIN FETCH b.showtime s
            WHERE b.user.publicId = :userPublicId
              AND h.publicId = :holdPublicId
            """,
        countQuery = """
            SELECT COUNT(b.id)
            FROM BookingEntity b
            JOIN b.hold h
            WHERE b.user.publicId = :userPublicId
              AND h.publicId = :holdPublicId
            """
    )
    Page<BookingEntity> findPageByUserPublicIdAndHoldPublicId(
        @Param("userPublicId") String userPublicId,
        @Param("holdPublicId") String holdPublicId,
        Pageable pageable
    );
}
