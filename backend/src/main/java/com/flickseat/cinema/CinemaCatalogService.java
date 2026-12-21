package com.flickseat.cinema;

import com.flickseat.cinema.CinemaDtos.AuditoriumSummaryResponse;
import com.flickseat.cinema.CinemaDtos.CinemaDetailResponse;
import com.flickseat.cinema.CinemaDtos.CinemaListResponse;
import com.flickseat.cinema.CinemaDtos.CinemaSummaryResponse;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.util.CatalogParsers;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeDiscoveryService;
import com.flickseat.showtime.ShowtimeDiscoveryService.ScreeningMetrics;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CinemaCatalogService {

    private final CinemaRepository cinemaRepository;
    private final AuditoriumRepository auditoriumRepository;
    private final ShowtimeDiscoveryService showtimeDiscoveryService;

    public CinemaCatalogService(
        CinemaRepository cinemaRepository,
        AuditoriumRepository auditoriumRepository,
        ShowtimeDiscoveryService showtimeDiscoveryService
    ) {
        this.cinemaRepository = cinemaRepository;
        this.auditoriumRepository = auditoriumRepository;
        this.showtimeDiscoveryService = showtimeDiscoveryService;
    }

    public CinemaListResponse listCinemas(
        String rawQuery,
        String rawArea,
        String rawFormat,
        String rawSort
    ) {
        ScreeningFormat formatFilter = parseOptionalFormat(rawFormat);
        CinemaSort sort = CinemaSort.fromParam(rawSort);
        String queryFilter = normalizeLower(rawQuery);
        String areaFilter = normalizeLower(rawArea);

        List<CinemaEntity> allCinemas = cinemaRepository.findAll();
        Map<Long, List<AuditoriumEntity>> auditoriumsByCinemaId = allCinemas.isEmpty()
            ? Map.of()
            : auditoriumRepository.findByCinemaIdInOrderByCinemaIdAscCodeAsc(
                allCinemas.stream().map(CinemaEntity::getId).toList()
            ).stream().collect(Collectors.groupingBy(a -> a.getCinema().getId()));

        Map<String, ScreeningMetrics> todayMetricsByCinema =
            showtimeDiscoveryService.summarizeTodayByCinemaPublicId();

        List<String> areas = allCinemas.stream()
            .map(CinemaEntity::getArea)
            .distinct()
            .sorted(String::compareToIgnoreCase)
            .toList();

        List<String> allFormats = CatalogParsers.sortFormatLabels(
            auditoriumsByCinemaId.values().stream()
                .flatMap(List::stream)
                .flatMap(a -> CatalogParsers.splitCommaFormats(a.getSupportedFormats()).stream())
                .toList()
        );

        List<CinemaSummaryResponse> filtered = allCinemas.stream()
            .filter(cinema -> queryFilter == null || cinema.getName().toLowerCase(Locale.ROOT).contains(queryFilter))
            .filter(cinema -> areaFilter == null || cinema.getArea().equalsIgnoreCase(areaFilter))
            .filter(cinema -> {
                if (formatFilter == null) {
                    return true;
                }
                List<String> formats = resolveSupportedFormats(auditoriumsByCinemaId.getOrDefault(cinema.getId(), List.of()));
                return formats.stream().anyMatch(f -> f.equalsIgnoreCase(formatFilter.getDisplayLabel()));
            })
            .sorted(sort.comparator())
            .map(cinema -> {
                List<AuditoriumEntity> auditoriums = auditoriumsByCinemaId.getOrDefault(cinema.getId(), List.of());
                ScreeningMetrics metrics = todayMetricsByCinema.getOrDefault(cinema.getPublicId(), ScreeningMetrics.EMPTY);
                return toSummary(cinema, resolveSupportedFormats(auditoriums), metrics);
            })
            .toList();

        return new CinemaListResponse(filtered, filtered.size(), sort.getParamValue(), areas, allFormats);
    }

    public CinemaDetailResponse getCinemaBySlug(String rawSlug) {
        String slug = rawSlug != null ? rawSlug.trim() : "";
        if (slug.isEmpty()) {
            throw new ResourceNotFoundException("Cinema was not found.");
        }

        CinemaEntity cinema = cinemaRepository.findBySlug(slug)
            .orElseThrow(() -> new ResourceNotFoundException("Cinema '%s' was not found.".formatted(slug)));

        List<AuditoriumEntity> auditoriums = auditoriumRepository.findByCinemaIdOrderByCodeAsc(cinema.getId());
        List<AuditoriumSummaryResponse> auditoriumDtos = auditoriums.stream()
            .map(a -> new AuditoriumSummaryResponse(
                a.getCode(),
                a.getName(),
                a.getTotalRows(),
                a.getSeatsPerRow(),
                a.getAisleAfterSeat(),
                CatalogParsers.sortFormatLabels(CatalogParsers.splitCommaFormats(a.getSupportedFormats()))
            ))
            .toList();

        ScreeningMetrics metrics = showtimeDiscoveryService.summarizeTodayByCinemaPublicId()
            .getOrDefault(cinema.getPublicId(), ScreeningMetrics.EMPTY);

        return new CinemaDetailResponse(
            cinema.getPublicId(),
            cinema.getShortCode(),
            cinema.getSlug(),
            cinema.getName(),
            cinema.getArea(),
            cinema.getLocation(),
            cinema.getAddress(),
            cinema.getShortDescription(),
            cinema.getDescription(),
            cinema.getScreenSummary(),
            cinema.getAuditoriumInfo(),
            resolveSupportedFormats(auditoriums),
            CatalogParsers.splitPipeSeparated(cinema.getAmenities()),
            cinema.getIllustrationPath(),
            cinema.getIllustrationAlt(),
            cinema.getTimezone(),
            auditoriumDtos,
            metrics.totalCount(),
            metrics.bookableCount(),
            metrics.startingPriceInr()
        );
    }

    private CinemaSummaryResponse toSummary(
        CinemaEntity cinema,
        List<String> supportedFormats,
        ScreeningMetrics metrics
    ) {
        return new CinemaSummaryResponse(
            cinema.getPublicId(),
            cinema.getShortCode(),
            cinema.getSlug(),
            cinema.getName(),
            cinema.getArea(),
            cinema.getLocation(),
            cinema.getShortDescription(),
            cinema.getScreenSummary(),
            cinema.getAuditoriumInfo(),
            supportedFormats,
            CatalogParsers.splitPipeSeparated(cinema.getAmenities()),
            cinema.getIllustrationPath(),
            cinema.getIllustrationAlt(),
            cinema.getTimezone(),
            metrics.totalCount(),
            metrics.bookableCount(),
            metrics.startingPriceInr()
        );
    }

    private List<String> resolveSupportedFormats(List<AuditoriumEntity> auditoriums) {
        return CatalogParsers.sortFormatLabels(
            auditoriums.stream()
                .flatMap(a -> CatalogParsers.splitCommaFormats(a.getSupportedFormats()).stream())
                .toList()
        );
    }

    private ScreeningFormat parseOptionalFormat(String rawFormat) {
        if (rawFormat == null || rawFormat.isBlank()) {
            return null;
        }
        return ScreeningFormat.fromParam(rawFormat);
    }

    private String normalizeLower(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed.toLowerCase(Locale.ROOT);
    }
}
