package com.flickseat.booking;

import com.flickseat.cinema.SeatCategory;
import com.flickseat.showtime.ScreeningFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public final class BookingDtos {

    private BookingDtos() {
    }

    public record ConfirmBookingRequest(
        Boolean acknowledgment
    ) {
    }

    public record BookingSeatItemResponse(
        String seatId,
        String seatCode,
        SeatCategory category,
        int priceInr
    ) {
    }

    public record BookingResponse(
        String bookingId,
        String holdId,
        String showtimeId,
        BookingStatus status,
        CheckoutMode checkoutMode,
        boolean paymentCaptured,
        String demoNotice,
        Instant confirmedAt,
        int seatCount,
        int ticketSubtotalInr,
        List<BookingSeatItemResponse> seats,
        String movieId,
        String movieSlug,
        String movieTitle,
        String cinemaId,
        String cinemaSlug,
        String cinemaName,
        String auditoriumCode,
        String auditoriumName,
        LocalDate screeningDateIst,
        LocalTime screeningTimeIst,
        Instant showtimeStartsAt,
        ScreeningFormat format,
        String language
    ) {
    }

    public record BookingListResponse(
        List<BookingResponse> bookings,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious
    ) {
    }
}
