package com.flickseat.admin;

import com.flickseat.catalog.ReleaseStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class AdminMovieDtos {

    private AdminMovieDtos() {
    }

    public static final String SLUG_REGEX = "^[a-z0-9]+(?:-[a-z0-9]+)*$";

    public record CreateAdminMovieRequest(
        @NotBlank(message = "Slug is required.")
        @Size(max = 120, message = "Slug must be at most 120 characters.")
        @Pattern(
            regexp = SLUG_REGEX,
            message = "Slug must use lowercase letters, digits, and single hyphens (e.g., 'the-last-reel')."
        )
        String slug,

        @NotBlank(message = "Title is required.")
        @Size(max = 200, message = "Title must be at most 200 characters.")
        String title,

        @Size(max = 240, message = "Tagline must be at most 240 characters.")
        String tagline,

        @NotBlank(message = "Synopsis is required.")
        @Size(max = 4000, message = "Synopsis must be at most 4000 characters.")
        String synopsis,

        @Size(max = 8000, message = "Expanded synopsis must be at most 8000 characters.")
        String expandedSynopsis,

        @NotBlank(message = "Genre is required.")
        @Size(max = 100, message = "Genre must be at most 100 characters.")
        String genre,

        @NotNull(message = "Duration is required.")
        @Min(value = 1, message = "Duration must be at least 1 minute.")
        @Max(value = 600, message = "Duration must be at most 600 minutes.")
        Integer durationMinutes,

        @NotBlank(message = "Language is required.")
        @Size(max = 100, message = "Language must be at most 100 characters.")
        String language,

        @NotBlank(message = "Age rating is required.")
        @Size(max = 20, message = "Age rating must be at most 20 characters.")
        String ageRating,

        @Size(max = 160, message = "Director must be at most 160 characters.")
        String director,

        @Size(max = 120, message = "Release window must be at most 120 characters.")
        String releaseWindow,

        @Size(max = 80, message = "Release label must be at most 80 characters.")
        String releaseLabel,

        @NotNull(message = "Release status is required.")
        ReleaseStatus releaseStatus,

        @NotBlank(message = "Poster path is required.")
        @Size(max = 255, message = "Poster path must be at most 255 characters.")
        String posterPath,

        @Size(max = 1000, message = "Poster alt text must be at most 1000 characters.")
        String posterAlt,

        @NotEmpty(message = "At least one supported screening format is required.")
        List<String> supportedFormats,

        List<String> castMembers
    ) {
    }

    public record UpdateAdminMovieRequest(
        String slug,

        @Size(max = 200, message = "Title must be at most 200 characters.")
        String title,

        @Size(max = 240, message = "Tagline must be at most 240 characters.")
        String tagline,

        @Size(max = 4000, message = "Synopsis must be at most 4000 characters.")
        String synopsis,

        @Size(max = 8000, message = "Expanded synopsis must be at most 8000 characters.")
        String expandedSynopsis,

        @Size(max = 100, message = "Genre must be at most 100 characters.")
        String genre,

        @Min(value = 1, message = "Duration must be at least 1 minute.")
        @Max(value = 600, message = "Duration must be at most 600 minutes.")
        Integer durationMinutes,

        @Size(max = 100, message = "Language must be at most 100 characters.")
        String language,

        @Size(max = 20, message = "Age rating must be at most 20 characters.")
        String ageRating,

        @Size(max = 160, message = "Director must be at most 160 characters.")
        String director,

        @Size(max = 120, message = "Release window must be at most 120 characters.")
        String releaseWindow,

        @Size(max = 80, message = "Release label must be at most 80 characters.")
        String releaseLabel,

        ReleaseStatus releaseStatus,

        @Size(max = 255, message = "Poster path must be at most 255 characters.")
        String posterPath,

        @Size(max = 1000, message = "Poster alt text must be at most 1000 characters.")
        String posterAlt,

        List<String> supportedFormats,

        List<String> castMembers
    ) {
    }

    public record AdminMovieResponse(
        String movieId,
        String slug,
        String title,
        String tagline,
        String synopsis,
        String expandedSynopsis,
        String genre,
        int durationMinutes,
        String language,
        String ageRating,
        String director,
        String releaseWindow,
        String releaseLabel,
        ReleaseStatus releaseStatus,
        String posterPath,
        String posterAlt,
        List<String> supportedFormats,
        List<String> castMembers,
        Instant createdAt,
        Instant updatedAt,
        long totalScreenings,
        long upcomingScreenings,
        long confirmedBookingCount,
        long activeHoldCount
    ) {
    }

    public record AdminMovieListResponse(
        List<AdminMovieResponse> movies,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious
    ) {
    }
}
