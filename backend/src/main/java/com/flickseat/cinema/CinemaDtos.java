package com.flickseat.cinema;

import java.util.List;

public final class CinemaDtos {

    private CinemaDtos() {
    }

    public record AuditoriumSummaryResponse(
        String code,
        String name,
        Integer totalRows,
        Integer seatsPerRow,
        Integer aisleAfterSeat,
        List<String> supportedFormats
    ) {
    }

    public record CinemaSummaryResponse(
        String id,
        String shortCode,
        String slug,
        String name,
        String area,
        String location,
        String shortDescription,
        String screenSummary,
        String auditoriumInfo,
        List<String> supportedFormats,
        List<String> amenities,
        String illustrationPath,
        String illustrationAlt,
        String timezone,
        int todayShowtimeCount,
        int todayBookableCount,
        Integer todayStartingPriceInr
    ) {
    }

    public record CinemaListResponse(
        List<CinemaSummaryResponse> cinemas,
        int count,
        String sort,
        List<String> areas,
        List<String> formats
    ) {
    }

    public record CinemaDetailResponse(
        String id,
        String shortCode,
        String slug,
        String name,
        String area,
        String location,
        String address,
        String shortDescription,
        String description,
        String screenSummary,
        String auditoriumInfo,
        List<String> supportedFormats,
        List<String> amenities,
        String illustrationPath,
        String illustrationAlt,
        String timezone,
        List<AuditoriumSummaryResponse> auditoriums,
        int todayShowtimeCount,
        int todayBookableCount,
        Integer todayStartingPriceInr
    ) {
    }
}
