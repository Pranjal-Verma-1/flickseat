package com.flickseat.hold;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SeatHoldItemRepository extends JpaRepository<SeatHoldItemEntity, Long> {

    @Query("""
        SELECT item
        FROM SeatHoldItemEntity item
        JOIN FETCH item.inventory inv
        JOIN FETCH inv.auditoriumSeat seat
        WHERE item.hold.id = :holdId
        ORDER BY seat.rowIndex ASC, seat.seatNumber ASC
        """)
    List<SeatHoldItemEntity> findDetailedByHoldIdOrderByRowAndSeat(@Param("holdId") Long holdId);

    @Query("""
        SELECT item
        FROM SeatHoldItemEntity item
        JOIN FETCH item.inventory inv
        JOIN FETCH inv.auditoriumSeat seat
        WHERE item.hold.id IN :holdIds
        ORDER BY item.hold.id ASC, seat.rowIndex ASC, seat.seatNumber ASC
        """)
    List<SeatHoldItemEntity> findDetailedByHoldIdsOrderByRowAndSeat(@Param("holdIds") Collection<Long> holdIds);
}
