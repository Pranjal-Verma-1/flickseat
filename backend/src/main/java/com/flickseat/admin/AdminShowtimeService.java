package com.flickseat.admin;

import com.flickseat.admin.AdminShowtimeDtos.AdminShowtimeListResponse;
import com.flickseat.admin.AdminShowtimeDtos.AdminShowtimeResponse;
import com.flickseat.admin.AdminShowtimeDtos.CreateAdminShowtimeRequest;
import com.flickseat.admin.AdminShowtimeDtos.UpdateAdminShowtimeRequest;
import com.flickseat.admin.AdminShowtimeExceptions.ShowtimeScheduleConflictException;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.common.error.InvalidQueryParameterException;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.common.util.CatalogParsers;
import com.flickseat.inventory.SeatInventoryInitializationService;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminShowtimeService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final DateTimeFormatter IST_DATE_FMT = DateTimeFormatter.ISO_LOCAL_DATE;
    private static final DateTimeFormatter IST_TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");

    private static final String LOCK_AUDITORIUM_SQL =
        "SELECT id FROM auditoriums WHERE id = ? FOR UPDATE";

    private static final String FIND_OVERLAP_SQL = """
        SELECT public_id
        FROM showtimes
        WHERE auditorium_id = ?
          AND starts_at < ?
          AND ends_at > ?
        LIMIT 1
        """;

    private static final String SEAT_COUNTS_BY_SHOWTIME_SQL = """
        SELECT
          showtime_id,
          COUNT(*) AS total_seats,
          COUNT(*) FILTER (WHERE status = 'AVAILABLE') AS available_seats,
          COUNT(*) FILTER (WHERE status = 'HELD') AS held_seats,
          COUNT(*) FILTER (WHERE status = 'BOOKED') AS booked_seats,
          COUNT(*) FILTER (WHERE status = 'BLOCKED') AS blocked_seats
        FROM showtime_seat_inventory
        WHERE showtime_id = ANY (?)
        GROUP BY showtime_id
        """;

    private record SeatCounts(long total, long available, long held, long booked, long blocked) {
        static final SeatCounts ZERO = new SeatCounts(0, 0, 0, 0, 0);
    }

    private final ShowtimeRepository showtimeRepository;
    private final MovieRepository movieRepository;
    private final CinemaRepository cinemaRepository;
    private final AuditoriumRepository auditoriumRepository;
    private final SeatInventoryInitializationService seatInventoryInitializationService;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AdminShowtimeService(
        ShowtimeRepository showtimeRepository,
        MovieRepository movieRepository,
        CinemaRepository cinemaRepository,
        AuditoriumRepository auditoriumRepository,
        SeatInventoryInitializationService seatInventoryInitializationService,
        JdbcTemplate jdbcTemplate,
        Clock clock
    ) {
        this.showtimeRepository = showtimeRepository;
        this.movieRepository = movieRepository;
        this.cinemaRepository = cinemaRepository;
        this.auditoriumRepository = auditoriumRepository;
        this.seatInventoryInitializationService = seatInventoryInitializationService;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminShowtimeListResponse listShowtimes(
        int page,
        int size,
        String movieId,
        String cinemaId,
        String auditoriumCode,
        String rawDate,
        String rawTiming
    ) {
        if (page < 0) {
            throw new InvalidQueryParameterException("page", "Page index must be 0 or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidQueryParameterException(
                "size",
                "Page size must be between 1 and %d.".formatted(MAX_PAGE_SIZE)
            );
        }

        List<String> where = new ArrayList<>();
        List<Object> args = new ArrayList<>();

        if (movieId != null && !movieId.isBlank()) {
            where.add("m.public_id = ?");
            args.add(movieId.trim());
        }
        if (cinemaId != null && !cinemaId.isBlank()) {
            where.add("c.public_id = ?");
            args.add(cinemaId.trim());
        }
        if (auditoriumCode != null && !auditoriumCode.isBlank()) {
            where.add("a.code = ?");
            args.add(auditoriumCode.trim());
        }
        if (rawDate != null && !rawDate.isBlank()) {
            LocalDate date;
            try {
                date = LocalDate.parse(rawDate.trim());
            } catch (DateTimeParseException ex) {
                throw new InvalidQueryParameterException("date", "Date must use ISO format YYYY-MM-DD.");
            }
            Instant startOfDay = date.atStartOfDay(CinemaTime.BUSINESS_ZONE).toInstant();
            Instant nextDay = date.plusDays(1).atStartOfDay(CinemaTime.BUSINESS_ZONE).toInstant();
            where.add("s.starts_at >= ? AND s.starts_at < ?");
            args.add(Timestamp.from(startOfDay));
            args.add(Timestamp.from(nextDay));
        }

        Instant now = clock.instant();
        if (rawTiming != null && !rawTiming.isBlank()) {
            String timing = rawTiming.trim().toUpperCase(Locale.ROOT);
            switch (timing) {
                case "UPCOMING" -> {
                    where.add("s.starts_at > ?");
                    args.add(Timestamp.from(now));
                }
                case "PAST" -> {
                    where.add("s.starts_at <= ?");
                    args.add(Timestamp.from(now));
                }
                default -> throw new InvalidQueryParameterException(
                    "timing",
                    "Unsupported timing filter '%s'. Expected UPCOMING or PAST.".formatted(rawTiming)
                );
            }
        }

        String whereClause = where.isEmpty() ? "" : " WHERE " + String.join(" AND ", where);
        String fromJoin = """
            FROM showtimes s
            JOIN movies m ON m.id = s.movie_id
            JOIN cinemas c ON c.id = s.cinema_id
            JOIN auditoriums a ON a.id = s.auditorium_id
            """;

        Long total = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) " + fromJoin + whereClause,
            Long.class,
            args.toArray()
        );
        long totalElements = total != null ? total : 0L;
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);

        List<Long> ids = jdbcTemplate.query(
            "SELECT s.id " + fromJoin + whereClause
                + " ORDER BY s.starts_at ASC, s.public_id ASC LIMIT ? OFFSET ?",
            (rs, rowNum) -> rs.getLong("id"),
            pageArgs.toArray()
        );

        if (ids.isEmpty()) {
            return new AdminShowtimeListResponse(
                List.of(), page, size, totalElements, totalPages,
                page + 1 < totalPages, page > 0 && totalPages > 0
            );
        }

        Map<Long, SeatCounts> countsById = fetchSeatCounts(ids);
        Map<Long, ShowtimeEntity> entitiesById = showtimeRepository.findDetailedByIdIn(ids).stream()
            .collect(Collectors.toMap(ShowtimeEntity::getId, s -> s));

        List<AdminShowtimeResponse> items = ids.stream()
            .map(entitiesById::get)
            .filter(s -> s != null)
            .map(s -> toResponse(s, countsById.getOrDefault(s.getId(), SeatCounts.ZERO)))
            .toList();

        return new AdminShowtimeListResponse(
            items,
            page,
            size,
            totalElements,
            totalPages,
            page + 1 < totalPages,
            page > 0 && totalPages > 0
        );
    }

    @Transactional(readOnly = true)
    public AdminShowtimeResponse getShowtime(String showtimePublicId) {
        ShowtimeEntity showtime = findShowtimeOrThrow(showtimePublicId);
        SeatCounts counts = fetchSeatCounts(List.of(showtime.getId()))
            .getOrDefault(showtime.getId(), SeatCounts.ZERO);
        return toResponse(showtime, counts);
    }

    /**
     * Atomically creates a showtime inside a transaction:
     * 1. Locks the target auditorium row (SELECT ... FOR UPDATE) to serialize concurrent scheduling.
     * 2. Rejects any half-open interval overlap [startsAt, endsAt) with 409 SHOWTIME_SCHEDULE_CONFLICT.
     * 3. Saves the showtime and immediately initializes full seat inventory via
     *    {@link SeatInventoryInitializationService}; any failure rolls back the entire transaction.
     */
    @Transactional
    public AdminShowtimeResponse createShowtime(CreateAdminShowtimeRequest req) {
        MovieEntity movie = movieRepository.findByPublicId(req.movieId().trim())
            .orElseThrow(() -> new ResourceNotFoundException("Movie '%s' was not found.".formatted(req.movieId())));
        if (movie.getReleaseStatus() != ReleaseStatus.NOW_SHOWING) {
            throw new InvalidQueryParameterException(
                "movieId",
                "Only NOW_SHOWING movies can be scheduled for screenings."
            );
        }

        CinemaEntity cinema = cinemaRepository.findByPublicId(req.cinemaId().trim())
            .orElseThrow(() -> new ResourceNotFoundException("Cinema '%s' was not found.".formatted(req.cinemaId())));

        AuditoriumEntity auditorium = auditoriumRepository
            .findByCinemaIdAndCode(cinema.getId(), req.auditoriumCode().trim())
            .orElseThrow(() -> new ResourceNotFoundException(
                "Auditorium '%s' was not found in cinema '%s'.".formatted(req.auditoriumCode(), cinema.getPublicId())
            ));

        ScreeningFormat format = ScreeningFormat.fromParam(req.format());
        List<String> auditoriumFormats = CatalogParsers.splitCommaFormats(auditorium.getSupportedFormats());
        if (auditoriumFormats.stream().noneMatch(f -> f.equalsIgnoreCase(format.getDisplayLabel()))) {
            throw new InvalidQueryParameterException(
                "format",
                "Format '%s' is not supported by auditorium '%s' (supported: %s)."
                    .formatted(format.getDisplayLabel(), auditorium.getCode(), String.join(", ", auditoriumFormats))
            );
        }

        Instant now = clock.instant();
        Instant startsAt = req.startsAt();
        if (!startsAt.isAfter(now)) {
            throw new InvalidQueryParameterException("startsAt", "Screening start time must be in the future.");
        }
        Instant endsAt = startsAt.plus(Duration.ofMinutes(movie.getDurationMinutes()));

        // Acquire row-level lock on auditorium to eliminate concurrent overlap race conditions.
        jdbcTemplate.queryForObject(LOCK_AUDITORIUM_SQL, Long.class, auditorium.getId());

        List<String> conflicts = jdbcTemplate.queryForList(
            FIND_OVERLAP_SQL,
            String.class,
            auditorium.getId(),
            Timestamp.from(endsAt),
            Timestamp.from(startsAt)
        );
        if (!conflicts.isEmpty()) {
            throw new ShowtimeScheduleConflictException(
                "Auditorium '%s' already has an overlapping screening (%s) during this time window."
                    .formatted(auditorium.getCode(), conflicts.get(0))
            );
        }

        String publicId = buildCanonicalShowtimeId(movie.getSlug(), cinema.getSlug(), startsAt);
        ShowtimeEntity entity = new ShowtimeEntity(
            publicId,
            movie,
            cinema,
            auditorium,
            startsAt,
            endsAt,
            format,
            req.language().trim(),
            req.basePriceInr(),
            ShowtimeAvailability.AVAILABLE
        );
        ShowtimeEntity saved = showtimeRepository.saveAndFlush(entity);

        // Complete inventory initialization atomically; any failure rolls back the showtime row.
        seatInventoryInitializationService.initializeInventoryForShowtime(saved.getId());

        SeatCounts counts = fetchSeatCounts(List.of(saved.getId()))
            .getOrDefault(saved.getId(), SeatCounts.ZERO);
        return toResponse(saved, counts);
    }

    @Transactional
    public AdminShowtimeResponse updateShowtime(String showtimePublicId, UpdateAdminShowtimeRequest req) {
        ShowtimeEntity showtime = findShowtimeOrThrow(showtimePublicId);

        if (req.movieId() != null && !req.movieId().trim().equals(showtime.getMovie().getPublicId())) {
            throw new InvalidQueryParameterException("movieId", "Showtime movie identity is immutable after creation.");
        }
        if (req.cinemaId() != null && !req.cinemaId().trim().equals(showtime.getCinema().getPublicId())) {
            throw new InvalidQueryParameterException("cinemaId", "Showtime cinema identity is immutable after creation.");
        }
        if (req.auditoriumCode() != null && !req.auditoriumCode().trim().equals(showtime.getAuditorium().getCode())) {
            throw new InvalidQueryParameterException("auditoriumCode", "Showtime auditorium identity is immutable after creation.");
        }
        if (req.format() != null && ScreeningFormat.fromParam(req.format()) != showtime.getFormat()) {
            throw new InvalidQueryParameterException("format", "Showtime format is immutable after creation.");
        }
        if (req.startsAt() != null && !req.startsAt().equals(showtime.getStartsAt())) {
            throw new InvalidQueryParameterException("startsAt", "Showtime start time is immutable after creation.");
        }
        if (req.basePriceInr() != null && !req.basePriceInr().equals(showtime.getBasePriceInr())) {
            throw new InvalidQueryParameterException(
                "basePriceInr",
                "Showtime base price is immutable after inventory initialization."
            );
        }

        if (req.language() != null) {
            String trimmed = req.language().trim();
            if (trimmed.isEmpty()) {
                throw new InvalidQueryParameterException("language", "Language must not be blank.");
            }
            showtime.setLanguage(trimmed);
        }

        ShowtimeEntity saved = showtimeRepository.saveAndFlush(showtime);
        SeatCounts counts = fetchSeatCounts(List.of(saved.getId()))
            .getOrDefault(saved.getId(), SeatCounts.ZERO);
        return toResponse(saved, counts);
    }

    private ShowtimeEntity findShowtimeOrThrow(String publicId) {
        String trimmed = publicId != null ? publicId.trim() : "";
        if (trimmed.isEmpty()) {
            throw new ResourceNotFoundException("Showtime was not found.");
        }
        return showtimeRepository.findDetailedByPublicId(trimmed)
            .orElseThrow(() -> new ResourceNotFoundException("Showtime '%s' was not found.".formatted(trimmed)));
    }

    private Map<Long, SeatCounts> fetchSeatCounts(List<Long> showtimeIds) {
        if (showtimeIds.isEmpty()) return Map.of();
        Long[] idArray = showtimeIds.toArray(new Long[0]);
        return jdbcTemplate.query(
            con -> {
                var ps = con.prepareStatement(SEAT_COUNTS_BY_SHOWTIME_SQL);
                ps.setArray(1, con.createArrayOf("bigint", idArray));
                return ps;
            },
            rs -> {
                Map<Long, SeatCounts> map = new java.util.HashMap<>();
                while (rs.next()) {
                    map.put(
                        rs.getLong("showtime_id"),
                        new SeatCounts(
                            rs.getLong("total_seats"),
                            rs.getLong("available_seats"),
                            rs.getLong("held_seats"),
                            rs.getLong("booked_seats"),
                            rs.getLong("blocked_seats")
                        )
                    );
                }
                return map;
            }
        );
    }

    private AdminShowtimeResponse toResponse(ShowtimeEntity s, SeatCounts counts) {
        ZonedDateTime ist = CinemaTime.toBusinessDateTime(s.getStartsAt(), CinemaTime.BUSINESS_ZONE);
        return new AdminShowtimeResponse(
            s.getPublicId(),
            s.getMovie().getPublicId(),
            s.getMovie().getSlug(),
            s.getMovie().getTitle(),
            s.getMovie().getDurationMinutes(),
            s.getCinema().getPublicId(),
            s.getCinema().getSlug(),
            s.getCinema().getName(),
            s.getAuditorium().getCode(),
            s.getAuditorium().getName(),
            s.getFormat(),
            s.getLanguage(),
            s.getStartsAt(),
            s.getEndsAt(),
            ist.toLocalDate().format(IST_DATE_FMT),
            ist.toLocalTime().format(IST_TIME_FMT),
            CinemaTime.BUSINESS_ZONE.getId(),
            s.getBasePriceInr(),
            s.getAvailabilityStatus(),
            counts.total(),
            counts.available(),
            counts.held(),
            counts.booked(),
            counts.blocked(),
            s.getCreatedAt(),
            s.getUpdatedAt()
        );
    }

    private String buildCanonicalShowtimeId(String movieSlug, String cinemaSlug, Instant startsAt) {
        ZonedDateTime ist = CinemaTime.toBusinessDateTime(startsAt, CinemaTime.BUSINESS_ZONE);
        String stamp = ist.format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmm"));
        String shortRand = UUID.randomUUID().toString().substring(0, 6);
        String raw = "fs-%s-%s-%s-%s".formatted(movieSlug, cinemaSlug, stamp, shortRand);
        return raw.length() <= 120 ? raw : raw.substring(0, 120);
    }
}
