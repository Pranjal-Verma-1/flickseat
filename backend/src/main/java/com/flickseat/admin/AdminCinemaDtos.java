package com.flickseat.admin;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class AdminCinemaDtos {

    private AdminCinemaDtos() {
    }

    public static final String SLUG_REGEX = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
    public static final String AUDITORIUM_CODE_REGEX = "^[A-Z0-9][A-Z0-9_-]{0,63}$";

    public record CreateAdminCinemaRequest(
        @NotBlank(message = "Slug is required.")
        @Size(max = 120, message = "Slug must be at most 120 characters.")
        @Pattern(
            regexp = SLUG_REGEX,
            message = "Slug must use lowercase letters, digits, and single hyphens."
        )
        String slug,

        @NotBlank(message = "Cinema name is required.")
        @Size(max = 200, message = "Name must be at most 200 characters.")
        String name,

        @NotBlank(message = "Area is required.")
        @Size(max = 120, message = "Area must be at most 120 characters.")
        String area,

        @NotBlank(message = "Location is required.")
        @Size(max = 200, message = "Location must be at most 200 characters.")
        String location,

        @NotBlank(message = "Address is required.")
        @Size(max = 255, message = "Address must be at most 255 characters.")
        String address,

        @NotBlank(message = "Short description is required.")
        @Size(max = 1000, message = "Short description must be at most 1000 characters.")
        String shortDescription,

        @NotBlank(message = "Description is required.")
        @Size(max = 4000, message = "Description must be at most 4000 characters.")
        String description,

        @Size(max = 160, message = "Screen summary must be at most 160 characters.")
        String screenSummary,

        @Size(max = 240, message = "Auditorium info must be at most 240 characters.")
        String auditoriumInfo,

        @NotBlank(message = "Illustration path is required.")
        @Size(max = 255, message = "Illustration path must be at most 255 characters.")
        String illustrationPath,

        @Size(max = 1000, message = "Illustration alt text must be at most 1000 characters.")
        String illustrationAlt,

        @Size(max = 64, message = "Timezone must be at most 64 characters.")
        String timezone,

        @Size(max = 32, message = "Short code must be at most 32 characters.")
        String shortCode,

        List<String> amenities
    ) {
    }

    public record UpdateAdminCinemaRequest(
        String slug,

        @Size(max = 200, message = "Name must be at most 200 characters.")
        String name,

        @Size(max = 120, message = "Area must be at most 120 characters.")
        String area,

        @Size(max = 200, message = "Location must be at most 200 characters.")
        String location,

        @Size(max = 255, message = "Address must be at most 255 characters.")
        String address,

        @Size(max = 1000, message = "Short description must be at most 1000 characters.")
        String shortDescription,

        @Size(max = 4000, message = "Description must be at most 4000 characters.")
        String description,

        @Size(max = 160, message = "Screen summary must be at most 160 characters.")
        String screenSummary,

        @Size(max = 240, message = "Auditorium info must be at most 240 characters.")
        String auditoriumInfo,

        @Size(max = 255, message = "Illustration path must be at most 255 characters.")
        String illustrationPath,

        @Size(max = 1000, message = "Illustration alt text must be at most 1000 characters.")
        String illustrationAlt,

        @Size(max = 64, message = "Timezone must be at most 64 characters.")
        String timezone,

        @Size(max = 32, message = "Short code must be at most 32 characters.")
        String shortCode,

        List<String> amenities
    ) {
    }

    public record AdminCinemaResponse(
        String cinemaId,
        String slug,
        String name,
        String area,
        String location,
        String address,
        String shortDescription,
        String description,
        String screenSummary,
        String auditoriumInfo,
        String illustrationPath,
        String illustrationAlt,
        String timezone,
        String shortCode,
        List<String> amenities,
        long auditoriumCount,
        long totalSeatCapacity,
        long upcomingScreenings,
        Instant createdAt,
        Instant updatedAt
    ) {
    }

    public record AdminCinemaListResponse(
        List<AdminCinemaResponse> cinemas,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious
    ) {
    }

    public record CreateAdminAuditoriumRequest(
        @NotBlank(message = "Auditorium code is required.")
        @Size(max = 64, message = "Code must be at most 64 characters.")
        @Pattern(
            regexp = AUDITORIUM_CODE_REGEX,
            message = "Code must start with an uppercase letter or digit and use A-Z, 0-9, '_' or '-'."
        )
        String code,

        @NotBlank(message = "Auditorium name is required.")
        @Size(max = 120, message = "Name must be at most 120 characters.")
        String name,

        @NotNull(message = "Total rows is required.")
        @Min(value = 1, message = "Total rows must be between 1 and 26.")
        @Max(value = 26, message = "Total rows must be between 1 and 26.")
        Integer totalRows,

        @NotNull(message = "Seats per row is required.")
        @Min(value = 1, message = "Seats per row must be between 1 and 40.")
        @Max(value = 40, message = "Seats per row must be between 1 and 40.")
        Integer seatsPerRow,

        @Min(value = 0, message = "Aisle position must be 0 or greater.")
        Integer aisleAfterSeat,

        @NotEmpty(message = "At least one supported screening format is required.")
        List<String> supportedFormats
    ) {
    }

    public record UpdateAdminAuditoriumRequest(
        String cinemaId,
        String code,
        Integer totalRows,
        Integer seatsPerRow,
        Integer aisleAfterSeat,

        @Size(max = 120, message = "Name must be at most 120 characters.")
        String name,

        List<String> supportedFormats
    ) {
    }

    public record AdminAuditoriumResponse(
        String cinemaId,
        String auditoriumId,
        String code,
        String name,
        int totalRows,
        int seatsPerRow,
        Integer aisleAfterSeat,
        List<String> supportedFormats,
        long physicalSeatCount,
        long totalScreenings,
        long upcomingScreenings,
        long confirmedBookingCount,
        Instant createdAt,
        Instant updatedAt
    ) {
    }

    public record AdminAuditoriumListResponse(
        String cinemaId,
        List<AdminAuditoriumResponse> auditoriums
    ) {
    }
}
