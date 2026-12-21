package com.flickseat.showtime;

import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.AuditoriumSeatRepository.AuditoriumActiveSeatCountProjection;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.common.error.InvalidQueryParameterException;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository.ShowtimeInventorySummaryProjection;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeAuditoriumRef;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeCinemaRef;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeListResponse;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeMovieRef;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeResponse;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ShowtimeDiscoveryService {

    private static final DateTimeFormatter TIME_24_FORMAT = DateTimeFormatter.ofPattern("HH:mm", Locale.ENGLISH);
    private static final DateTimeFormatter TIME_LABEL_FORMAT = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    public record ScreeningMetrics(
        int totalCount,
        int bookableCount,
        Integer startingPriceInr,
        String firstBookableShowtimeId
    ) {
        public static final ScreeningMetrics EMPTY = new ScreeningMetrics(0, 0, null, null);
    }

    private record InventorySnapshot(
        boolean inventoryInitialized,
        int totalSeats,
        int availableSeats,
        Integer minAvailablePriceInr
    ) {
        static final InventorySnapshot MISSING = new InventorySnapshot(false, 0, 0, null);
    }

    private final ShowtimeRepository showtimeRepository;
    private final AuditoriumSeatRepository auditoriumSeatRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final Clock clock;
    private final ZoneId businessZoneId;

    public ShowtimeDiscoveryService(
        ShowtimeRepository showtimeRepository,
        AuditoriumSeatRepository auditoriumSeatRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        Clock clock,
        ZoneId businessZoneId
    ) {
        this.showtimeRepository = showtimeRepository;
        this.auditoriumSeatRepository = auditoriumSeatRepository;
        this.inventoryRepository = inventoryRepository;
        this.clock = clock;
        this.businessZoneId = businessZoneId;
    }

    public ShowtimeListResponse findShowtimes(
        String rawDate,
        String rawMovie,
        String rawCinema,
        String rawFormat
    ) {
        LocalDate istDate = parseOptionalDate(rawDate);
        ScreeningFormat format = parseOptionalFormat(rawFormat);
        String movieFilter = trimToNull(rawMovie);
        String cinemaFilter = trimToNull(rawCinema);

        Specification<ShowtimeEntity> spec = buildSpec(istDate, movieFilter, cinemaFilter, format);
        List<ShowtimeEntity> entities = showtimeRepository.findAll(
            spec,
            Sort.by(Sort.Order.asc("startsAt"), Sort.Order.asc("publicId"))
        );

        Map<Long, InventorySnapshot> snapshots = loadInventorySnapshots(entities);
        Instant now = clock.instant();
        List<ShowtimeResponse> items = entities.stream()
            .map(entity -> toResponse(entity, now, snapshots.getOrDefault(entity.getId(), InventorySnapshot.MISSING)))
            .toList();

        ScreeningMetrics metrics = summarize(items);
        return new ShowtimeListResponse(
            items,
            items.size(),
            metrics.bookableCount(),
            metrics.startingPriceInr(),
            businessZoneId.getId(),
            istDate
        );
    }

    public ShowtimeResponse getShowtimeByPublicId(String rawPublicId) {
        String publicId = trimToNull(rawPublicId);
        if (publicId == null) {
            throw new ResourceNotFoundException("Showtime was not found.");
        }

        ShowtimeEntity entity = showtimeRepository.findDetailedByPublicId(publicId)
            .filter(show -> show.getMovie().getReleaseStatus() == ReleaseStatus.NOW_SHOWING)
            .orElseThrow(() -> new ResourceNotFoundException("Showtime '%s' was not found.".formatted(publicId)));

        Map<Long, InventorySnapshot> snapshots = loadInventorySnapshots(List.of(entity));
        return toResponse(
            entity,
            clock.instant(),
            snapshots.getOrDefault(entity.getId(), InventorySnapshot.MISSING)
        );
    }

    public Map<String, ScreeningMetrics> summarizeByMoviePublicId() {
        ShowtimeListResponse all = findShowtimes(null, null, null, null);
        Map<String, List<ShowtimeResponse>> grouped = new HashMap<>();
        for (ShowtimeResponse show : all.showtimes()) {
            grouped.computeIfAbsent(show.movie().id(), ignored -> new ArrayList<>()).add(show);
        }
        Map<String, ScreeningMetrics> result = new HashMap<>();
        grouped.forEach((movieId, list) -> result.put(movieId, summarize(list)));
        return result;
    }

    public Map<String, ScreeningMetrics> summarizeTodayByCinemaPublicId() {
        LocalDate todayIst = CinemaTime.toBusinessDate(clock.instant(), businessZoneId);
        ShowtimeListResponse todayShows = findShowtimes(todayIst.toString(), null, null, null);
        Map<String, List<ShowtimeResponse>> grouped = new HashMap<>();
        for (ShowtimeResponse show : todayShows.showtimes()) {
            grouped.computeIfAbsent(show.cinema().id(), ignored -> new ArrayList<>()).add(show);
        }
        Map<String, ScreeningMetrics> result = new HashMap<>();
        grouped.forEach((cinemaId, list) -> result.put(cinemaId, summarize(list)));
        return result;
    }

    private Map<Long, InventorySnapshot> loadInventorySnapshots(List<ShowtimeEntity> entities) {
        if (entities.isEmpty()) {
            return Map.of();
        }

        Set<Long> auditoriumIds = new HashSet<>();
        List<Long> showtimeIds = new ArrayList<>(entities.size());
        for (ShowtimeEntity entity : entities) {
            auditoriumIds.add(entity.getAuditorium().getId());
            showtimeIds.add(entity.getId());
        }

        Map<Long, Long> activePhysicalSeatsByAuditorium = new HashMap<>();
        for (AuditoriumActiveSeatCountProjection row : auditoriumSeatRepository.countActiveSeatsByAuditoriumIds(auditoriumIds)) {
            activePhysicalSeatsByAuditorium.put(row.getAuditoriumId(), row.getActiveSeatCount());
        }

        Map<Long, ShowtimeInventorySummaryProjection> summaryByShowtimeId = new HashMap<>();
        Instant now = clock.instant();
        for (ShowtimeInventorySummaryProjection row : inventoryRepository.summarizeByShowtimeIds(showtimeIds, now)) {
            summaryByShowtimeId.put(row.getShowtimeId(), row);
        }

        Map<Long, InventorySnapshot> result = new HashMap<>(entities.size());
        for (ShowtimeEntity entity : entities) {
            long expectedPhysical = activePhysicalSeatsByAuditorium.getOrDefault(entity.getAuditorium().getId(), 0L);
            ShowtimeInventorySummaryProjection summary = summaryByShowtimeId.get(entity.getId());
            boolean complete = expectedPhysical > 0
                && summary != null
                && summary.getTotalInventoryCount() == expectedPhysical
                && summary.getActiveInventoryCount() == expectedPhysical;

            if (!complete) {
                result.put(entity.getId(), InventorySnapshot.MISSING);
            } else {
                int availableSeats = (int) summary.getActiveAvailableCount();
                Integer minPrice = availableSeats > 0 ? summary.getMinAvailablePriceInr() : null;
                result.put(
                    entity.getId(),
                    new InventorySnapshot(true, (int) expectedPhysical, availableSeats, minPrice)
                );
            }
        }
        return result;
    }

    private ScreeningMetrics summarize(List<ShowtimeResponse> shows) {
        int bookableCount = 0;
        Integer minBookablePrice = null;
        String firstBookableId = null;
        for (ShowtimeResponse show : shows) {
            if (show.bookable() && show.startingAvailablePriceInr() != null) {
                bookableCount++;
                if (firstBookableId == null) {
                    firstBookableId = show.id();
                }
                if (minBookablePrice == null || show.startingAvailablePriceInr() < minBookablePrice) {
                    minBookablePrice = show.startingAvailablePriceInr();
                }
            }
        }
        return new ScreeningMetrics(shows.size(), bookableCount, minBookablePrice, firstBookableId);
    }

    private Specification<ShowtimeEntity> buildSpec(
        LocalDate istDate,
        String movieFilter,
        String cinemaFilter,
        ScreeningFormat format
    ) {
        return (root, query, cb) -> {
            Join<ShowtimeEntity, MovieEntity> movieJoin = root.join("movie", JoinType.INNER);
            Join<ShowtimeEntity, CinemaEntity> cinemaJoin = root.join("cinema", JoinType.INNER);
            Join<ShowtimeEntity, AuditoriumEntity> auditoriumJoin = root.join("auditorium", JoinType.INNER);

            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(auditoriumJoin.get("cinema").get("id"), cinemaJoin.get("id")));
            predicates.add(cb.equal(movieJoin.get("releaseStatus"), ReleaseStatus.NOW_SHOWING));

            if (istDate != null) {
                Instant startInclusive = istDate.atStartOfDay(businessZoneId).toInstant();
                Instant endExclusive = istDate.plusDays(1).atStartOfDay(businessZoneId).toInstant();
                predicates.add(cb.greaterThanOrEqualTo(root.get("startsAt"), startInclusive));
                predicates.add(cb.lessThan(root.get("startsAt"), endExclusive));
            }

            if (movieFilter != null) {
                String lowered = movieFilter.toLowerCase(Locale.ROOT);
                predicates.add(
                    cb.or(
                        cb.equal(cb.lower(movieJoin.get("slug")), lowered),
                        cb.equal(cb.lower(movieJoin.get("publicId")), lowered)
                    )
                );
            }

            if (cinemaFilter != null) {
                String lowered = cinemaFilter.toLowerCase(Locale.ROOT);
                predicates.add(
                    cb.or(
                        cb.equal(cb.lower(cinemaJoin.get("slug")), lowered),
                        cb.equal(cb.lower(cinemaJoin.get("publicId")), lowered)
                    )
                );
            }

            if (format != null) {
                predicates.add(cb.equal(root.get("format"), format));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private ShowtimeResponse toResponse(
        ShowtimeEntity entity,
        Instant now,
        InventorySnapshot snapshot
    ) {
        MovieEntity movie = entity.getMovie();
        CinemaEntity cinema = entity.getCinema();
        AuditoriumEntity auditorium = entity.getAuditorium();

        ZonedDateTime istStart = CinemaTime.toBusinessDateTime(entity.getStartsAt(), businessZoneId);
        boolean elapsed = !entity.getStartsAt().isAfter(now);
        boolean bookable = movie.getReleaseStatus() == ReleaseStatus.NOW_SHOWING
            && !elapsed
            && entity.getAvailabilityStatus() != ShowtimeAvailability.SOLD_OUT
            && snapshot.inventoryInitialized()
            && snapshot.availableSeats() > 0
            && snapshot.minAvailablePriceInr() != null;

        Integer startingAvailablePriceInr = bookable ? snapshot.minAvailablePriceInr() : null;
        Integer displayPriceInr = startingAvailablePriceInr != null
            ? startingAvailablePriceInr
            : entity.getBasePriceInr();

        return new ShowtimeResponse(
            entity.getPublicId(),
            new ShowtimeMovieRef(
                movie.getPublicId(),
                movie.getSlug(),
                movie.getTitle(),
                movie.getAgeRating(),
                movie.getDurationMinutes(),
                movie.getLanguage(),
                movie.getPosterPath(),
                movie.getReleaseStatus()
            ),
            new ShowtimeCinemaRef(
                cinema.getPublicId(),
                cinema.getShortCode(),
                cinema.getSlug(),
                cinema.getName(),
                cinema.getArea()
            ),
            new ShowtimeAuditoriumRef(
                auditorium.getCode(),
                auditorium.getName()
            ),
            entity.getStartsAt(),
            entity.getEndsAt(),
            istStart.toLocalDate(),
            istStart.format(TIME_24_FORMAT),
            istStart.format(TIME_LABEL_FORMAT),
            entity.getFormat(),
            entity.getLanguage(),
            displayPriceInr,
            entity.getBasePriceInr(),
            startingAvailablePriceInr,
            snapshot.totalSeats(),
            snapshot.availableSeats(),
            snapshot.inventoryInitialized(),
            entity.getAvailabilityStatus(),
            elapsed,
            bookable
        );
    }

    private LocalDate parseOptionalDate(String rawDate) {
        String trimmed = trimToNull(rawDate);
        if (trimmed == null) {
            return null;
        }
        try {
            return LocalDate.parse(trimmed);
        } catch (DateTimeParseException ex) {
            throw new InvalidQueryParameterException(
                "date",
                "Malformed date '%s'. Expected ISO format YYYY-MM-DD (Asia/Kolkata).".formatted(trimmed)
            );
        }
    }

    private ScreeningFormat parseOptionalFormat(String rawFormat) {
        String trimmed = trimToNull(rawFormat);
        if (trimmed == null) {
            return null;
        }
        return ScreeningFormat.fromParam(trimmed);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
