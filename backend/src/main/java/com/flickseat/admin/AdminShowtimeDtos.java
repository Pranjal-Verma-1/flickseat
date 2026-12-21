package com.flickseat.admin;

import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class AdminShowtimeDtos {

    private AdminShowtimeDtos() {
    }

    public record CreateAdminShowtimeRequest(
        @NotBlank(message = "Movie ID is required.")
        String movieId,

        @NotBlank(message = "Cinema ID is required.")
        String cinemaId,

        @NotBlank(message = "Auditorium code is required.")
        String auditoriumCode,

        @NotBlank(message = "Screening format is required.")
        String format,

        @NotBlank(message = "Language is required.")
        @Size(max = 100, message = "Language must be at most 100 characters.")
        String language,

        @NotNull(message = "Start time is required.")
        Instant startsAt,

        @NotNull(message = "Base price is required.")
        @Min(value = 1, message = "Base price must be a positive integer INR amount.")
        @Max(value = 50_000, message = "Base price must be at most 50000 INR.")
        Integer basePriceInr
    ) {
    }

    public record UpdateAdminShowtimeRequest(
        String movieId,
        String cinemaId,
        String auditoriumCode,
        String format,
        Instant startsAt,
        Integer basePriceInr,

        @Size(max = 100, message = "Language must be at most 100 characters.")
        String language
    ) {
    }

    public record AdminShowtimeResponse(
        String showtimeId,
        String movieId,
        String movieSlug,
        String movieTitle,
        int durationMinutes,
        String cinemaId,
        String cinemaSlug,
        String cinemaName,
        String auditoriumCode,
        String auditoriumName,
        ScreeningFormat format,
        String language,
        Instant startsAt,
        Instant endsAt,
        String screeningDateIst,
        String screeningTimeIst,
        String timezone,
        int basePriceInr,
        ShowtimeAvailability availabilityStatus,
        long totalSeats,
        long availableSeats,
        long heldSeats,
        long bookedSeats,
        long blockedSeats,
        Instant createdAt,
        Instant updatedAt
    ) {
    }

    public record AdminShowtimeListResponse(
        List<AdminShowtimeResponse> showtimes,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious
    ) {
    }
}
