package com.flickseat.showtime;

import com.flickseat.catalog.ReleaseStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class ShowtimeDtos {

    private ShowtimeDtos() {
    }

    public record ShowtimeMovieRef(
        String id,
        String slug,
        String title,
        String ageRating,
        Integer durationMinutes,
        String language,
        String posterPath,
        ReleaseStatus releaseStatus
    ) {
    }

    public record ShowtimeCinemaRef(
        String id,
        String shortCode,
        String slug,
        String name,
        String area
    ) {
    }

    public record ShowtimeAuditoriumRef(
        String code,
        String name
    ) {
    }

    public record ShowtimeResponse(
        String id,
        ShowtimeMovieRef movie,
        ShowtimeCinemaRef cinema,
        ShowtimeAuditoriumRef auditorium,
        Instant startsAt,
        Instant endsAt,
        LocalDate istDate,
        String time24,
        String timeLabel,
        ScreeningFormat format,
        String language,
        Integer priceInr,
        Integer basePriceInr,
        Integer startingAvailablePriceInr,
        int totalSeats,
        int availableSeats,
        boolean inventoryInitialized,
        ShowtimeAvailability availability,
        boolean elapsed,
        boolean bookable
    ) {
    }

    public record ShowtimeListResponse(
        List<ShowtimeResponse> showtimes,
        int count,
        int bookableCount,
        Integer startingPriceInr,
        String timezone,
        LocalDate date
    ) {
    }
}
