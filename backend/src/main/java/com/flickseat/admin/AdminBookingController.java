package com.flickseat.admin;

import com.flickseat.admin.AdminBookingDtos.AdminBookingDetailResponse;
import com.flickseat.admin.AdminBookingDtos.AdminBookingListResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/bookings")
public class AdminBookingController {

    private final AdminBookingService adminBookingService;

    public AdminBookingController(AdminBookingService adminBookingService) {
        this.adminBookingService = adminBookingService;
    }

    @GetMapping
    public AdminBookingListResponse listBookings(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(required = false) String bookingId,
        @RequestParam(required = false) String movieId,
        @RequestParam(required = false) String cinemaId,
        @RequestParam(required = false) String showtimeId,
        @RequestParam(required = false) String status,
        @RequestParam(required = false) String fromDate,
        @RequestParam(required = false) String toDate
    ) {
        return adminBookingService.listBookings(
            page, size, bookingId, movieId, cinemaId, showtimeId, status, fromDate, toDate
        );
    }

    @GetMapping("/{bookingId}")
    public AdminBookingDetailResponse getBooking(@PathVariable String bookingId) {
        return adminBookingService.getBooking(bookingId);
    }
}
