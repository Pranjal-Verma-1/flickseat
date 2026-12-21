package com.flickseat.hold;

import com.flickseat.cinema.SeatCategory;
import com.flickseat.showtime.ScreeningFormat;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public final class HoldDtos {

    private HoldDtos() {
    }

    public record CreateSeatHoldRequest(
        @NotNull(message = "seatIds must be provided.")
        List<String> seatIds
    ) {
    }

    public record SeatHoldItemResponse(
        String seatId,
        String seatCode,
        SeatCategory category,
        int priceInr
    ) {
    }

    public record SeatHoldResponse(
        String holdId,
        String showtimeId,
        HoldStatus status,
        Instant createdAt,
        Instant expiresAt,
        Instant releasedAt,
        Instant serverTime,
        long remainingSeconds,
        int seatCount,
        int ticketSubtotalInr,
        List<SeatHoldItemResponse> seats,
        String movieSlug,
        String movieTitle,
        String cinemaSlug,
        String cinemaName,
        String auditoriumName,
        LocalDate screeningDateIst,
        LocalTime screeningTimeIst,
        Instant showtimeStartsAt,
        ScreeningFormat format,
        String language,
        String bookingId
    ) {
    }

    public record ConflictingSeatDetail(
        String seatId,
        String seatCode,
        String reason
    ) {
    }

    public record ExistingActiveHoldSummary(
        String holdId,
        String showtimeId,
        Instant expiresAt
    ) {
    }
}
