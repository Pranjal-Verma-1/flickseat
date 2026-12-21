package com.flickseat.inventory;

import com.flickseat.inventory.SeatInventoryDtos.SeatMapResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/showtimes")
public class SeatInventoryController {

    private final SeatInventoryService seatInventoryService;

    public SeatInventoryController(SeatInventoryService seatInventoryService) {
        this.seatInventoryService = seatInventoryService;
    }

    @GetMapping("/{id}/seats")
    public SeatMapResponse getShowtimeSeats(@PathVariable String id) {
        return seatInventoryService.getSeatMapByShowtimePublicId(id);
    }
}
