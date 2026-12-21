package com.flickseat.showtime;

import com.flickseat.showtime.ShowtimeDtos.ShowtimeListResponse;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/showtimes")
public class ShowtimeController {

    private final ShowtimeDiscoveryService showtimeDiscoveryService;

    public ShowtimeController(ShowtimeDiscoveryService showtimeDiscoveryService) {
        this.showtimeDiscoveryService = showtimeDiscoveryService;
    }

    @GetMapping
    public ShowtimeListResponse listShowtimes(
        @RequestParam(required = false) String date,
        @RequestParam(required = false) String movie,
        @RequestParam(required = false) String cinema,
        @RequestParam(required = false) String format
    ) {
        return showtimeDiscoveryService.findShowtimes(date, movie, cinema, format);
    }

    @GetMapping("/{id}")
    public ShowtimeResponse getShowtime(@PathVariable String id) {
        return showtimeDiscoveryService.getShowtimeByPublicId(id);
    }
}
