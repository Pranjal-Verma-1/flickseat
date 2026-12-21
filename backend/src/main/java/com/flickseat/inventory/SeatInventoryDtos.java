package com.flickseat.inventory;

import com.flickseat.cinema.SeatCategory;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeCinemaRef;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeMovieRef;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class SeatInventoryDtos {

    private SeatInventoryDtos() {
    }

    public record SeatMapAuditoriumRef(
        String code,
        String name,
        int totalRows,
        int seatsPerRow,
        Integer aisleAfterSeat
    ) {
    }

    public record SeatCategorySummary(
        SeatCategory category,
        String label,
        int surchargeInr,
        int priceInr,
        int totalCount,
        int availableCount
    ) {
    }

    public record SeatInventoryItemResponse(
        String id,
        String seatCode,
        String rowLabel,
        int rowIndex,
        int seatNumber,
        boolean aisleAfter,
        SeatCategory category,
        int surchargeInr,
        int priceInr,
        boolean accessible,
        SeatInventoryStatus status,
        boolean selectable
    ) {
    }

    public record SeatMapResponse(
        String showtimeId,
        ShowtimeMovieRef movie,
        ShowtimeCinemaRef cinema,
        SeatMapAuditoriumRef auditorium,
        Instant startsAt,
        Instant endsAt,
        LocalDate istDate,
        String time24,
        String timeLabel,
        String timezone,
        ScreeningFormat format,
        String language,
        ShowtimeAvailability availability,
        boolean elapsed,
        boolean bookable,
        int basePriceInr,
        int totalSeats,
        int availableSeats,
        int blockedSeats,
        int heldSeats,
        int bookedSeats,
        Integer startingAvailablePriceInr,
        List<SeatCategorySummary> categoryPricing,
        List<SeatInventoryItemResponse> seats
    ) {
    }
}
