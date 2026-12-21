package com.flickseat.booking;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingItemRepository extends JpaRepository<BookingItemEntity, Long> {

    @Query("""
        SELECT item
        FROM BookingItemEntity item
        JOIN FETCH item.inventory inv
        JOIN FETCH inv.auditoriumSeat seat
        WHERE item.booking.id = :bookingId
        ORDER BY seat.rowIndex ASC, seat.seatNumber ASC
        """)
    List<BookingItemEntity> findDetailedByBookingIdOrderByRowAndSeat(@Param("bookingId") Long bookingId);

    @Query("""
        SELECT item
        FROM BookingItemEntity item
        JOIN FETCH item.inventory inv
        JOIN FETCH inv.auditoriumSeat seat
        WHERE item.booking.id IN :bookingIds
        ORDER BY item.booking.id ASC, seat.rowIndex ASC, seat.seatNumber ASC
        """)
    List<BookingItemEntity> findDetailedByBookingIdsOrderByRowAndSeat(@Param("bookingIds") Collection<Long> bookingIds);
}
