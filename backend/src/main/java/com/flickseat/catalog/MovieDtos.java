package com.flickseat.catalog;

import java.util.List;

public final class MovieDtos {

    private MovieDtos() {
    }

    public record MovieSummaryResponse(
        String id,
        String slug,
        String title,
        String tagline,
        String synopsis,
        String genre,
        Integer durationMinutes,
        String language,
        String ageRating,
        ReleaseStatus releaseStatus,
        String releaseLabel,
        String posterPath,
        String posterAlt,
        List<String> formats,
        Integer startingPriceInr,
        int bookableShowtimeCount,
        String firstBookableShowtimeId
    ) {
    }

    public record MovieListResponse(
        List<MovieSummaryResponse> movies,
        int count,
        String sort,
        List<String> genres,
        List<String> languages
    ) {
    }

    public record MovieDetailResponse(
        String id,
        String slug,
        String title,
        String tagline,
        String synopsis,
        String expandedSynopsis,
        String genre,
        Integer durationMinutes,
        String language,
        String ageRating,
        String director,
        List<String> cast,
        String releaseWindow,
        String releaseLabel,
        ReleaseStatus releaseStatus,
        String posterPath,
        String posterAlt,
        List<String> formats,
        Integer startingPriceInr,
        int bookableShowtimeCount,
        String firstBookableShowtimeId
    ) {
    }
}
