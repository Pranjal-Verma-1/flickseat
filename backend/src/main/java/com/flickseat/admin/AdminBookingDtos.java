package com.flickseat.admin;

import java.time.Instant;
import java.util.List;

public final class AdminBookingDtos {

    private AdminBookingDtos() {
    }

    public record AdminBookingSummaryResponse(
        String bookingId,
        Instant createdAt,
        Instant confirmedAt,
        String status,
        String checkoutMode,
        boolean paymentCollected,
        String movieId,
        String movieSlug,
        String movieTitle,
        String cinemaId,
        String cinemaSlug,
        String cinemaName,
        String showtimeId,
        Instant showtimeStartsAt,
        String screeningDateIst,
        String screeningTimeIst,
        int seatCount,
        int ticketSubtotalInr,
        int totalAmountInr,
        String currency
    ) {
    }

    public record AdminBookingListResponse(
        List<AdminBookingSummaryResponse> bookings,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious
    ) {
    }

    public record AdminBookingSeatItemResponse(
        String seatId,
        String seatCode,
        String category,
        int priceInr
    ) {
    }

    public record AdminBookingDetailResponse(
        String bookingId,
        Instant createdAt,
        Instant confirmedAt,
        String status,
        String checkoutMode,
        boolean paymentCollected,
        String demoNotice,
        String movieId,
        String movieSlug,
        String movieTitle,
        String cinemaId,
        String cinemaSlug,
        String cinemaName,
        String auditoriumCode,
        String auditoriumName,
        String showtimeId,
        Instant showtimeStartsAt,
        String screeningDateIst,
        String screeningTimeIst,
        String timezone,
        String format,
        String language,
        int seatCount,
        int ticketSubtotalInr,
        int totalAmountInr,
        String currency,
        List<AdminBookingSeatItemResponse> seats
    ) {
    }
}
