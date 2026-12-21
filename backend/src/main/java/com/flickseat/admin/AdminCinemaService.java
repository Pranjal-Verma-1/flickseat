package com.flickseat.admin;

import com.flickseat.admin.AdminCinemaDtos.AdminAuditoriumListResponse;
import com.flickseat.admin.AdminCinemaDtos.AdminAuditoriumResponse;
import com.flickseat.admin.AdminCinemaDtos.AdminCinemaListResponse;
import com.flickseat.admin.AdminCinemaDtos.AdminCinemaResponse;
import com.flickseat.admin.AdminCinemaDtos.CreateAdminAuditoriumRequest;
import com.flickseat.admin.AdminCinemaDtos.CreateAdminCinemaRequest;
import com.flickseat.admin.AdminCinemaDtos.UpdateAdminAuditoriumRequest;
import com.flickseat.admin.AdminCinemaDtos.UpdateAdminCinemaRequest;
import com.flickseat.admin.AdminCinemaExceptions.AuditoriumFormatInUseException;
import com.flickseat.admin.AdminCinemaExceptions.DuplicateAuditoriumCodeException;
import com.flickseat.admin.AdminCinemaExceptions.DuplicateCinemaShortCodeException;
import com.flickseat.admin.AdminCinemaExceptions.DuplicateCinemaSlugException;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.PhysicalSeatInitializationService;
import com.flickseat.common.error.InvalidQueryParameterException;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.common.util.CatalogParsers;
import com.flickseat.showtime.ScreeningFormat;
import jakarta.persistence.criteria.Predicate;
import java.net.URI;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminCinemaService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_AMENITIES_LENGTH = 500;
    private static final Pattern SLUG_PATTERN = Pattern.compile(AdminCinemaDtos.SLUG_REGEX);
    private static final Pattern AUDITORIUM_CODE_PATTERN =
        Pattern.compile(AdminCinemaDtos.AUDITORIUM_CODE_REGEX);

    private static final String CINEMA_STATS_SQL = """
        SELECT
          (SELECT COUNT(*) FROM auditoriums a WHERE a.cinema_id = ?) AS auditorium_count,
          (SELECT COUNT(*) FROM auditorium_seats s
             JOIN auditoriums a ON a.id = s.auditorium_id
            WHERE a.cinema_id = ? AND s.is_active = TRUE) AS total_seat_capacity,
          (SELECT COUNT(*) FROM showtimes st WHERE st.cinema_id = ? AND st.starts_at > ?) AS upcoming_screenings
        """;

    private static final String AUDITORIUM_STATS_SQL = """
        SELECT
          (SELECT COUNT(*) FROM auditorium_seats s WHERE s.auditorium_id = ? AND s.is_active = TRUE) AS physical_seats,
          (SELECT COUNT(*) FROM showtimes st WHERE st.auditorium_id = ?) AS total_screenings,
          (SELECT COUNT(*) FROM showtimes st WHERE st.auditorium_id = ? AND st.starts_at > ?) AS upcoming_screenings,
          (SELECT COUNT(*) FROM bookings b
             JOIN showtimes st ON st.id = b.showtime_id
            WHERE st.auditorium_id = ? AND b.status = 'CONFIRMED') AS confirmed_bookings
        """;

    private static final String UPCOMING_FORMATS_IN_AUDITORIUM_SQL = """
        SELECT DISTINCT format
        FROM showtimes
        WHERE auditorium_id = ? AND starts_at > ?
        """;

    private record CinemaStats(long auditoriumCount, long totalSeatCapacity, long upcomingScreenings) {
        static final CinemaStats ZERO = new CinemaStats(0, 0, 0);
    }

    private record AuditoriumStats(
        long physicalSeatCount,
        long totalScreenings,
        long upcomingScreenings,
        long confirmedBookingCount
    ) {
    }

    private final CinemaRepository cinemaRepository;
    private final AuditoriumRepository auditoriumRepository;
    private final PhysicalSeatInitializationService physicalSeatInitializationService;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AdminCinemaService(
        CinemaRepository cinemaRepository,
        AuditoriumRepository auditoriumRepository,
        PhysicalSeatInitializationService physicalSeatInitializationService,
        JdbcTemplate jdbcTemplate,
        Clock clock
    ) {
        this.cinemaRepository = cinemaRepository;
        this.auditoriumRepository = auditoriumRepository;
        this.physicalSeatInitializationService = physicalSeatInitializationService;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminCinemaListResponse listCinemas(int page, int size, String rawQuery) {
        if (page < 0) {
            throw new InvalidQueryParameterException("page", "Page index must be 0 or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidQueryParameterException(
                "size",
                "Page size must be between 1 and %d.".formatted(MAX_PAGE_SIZE)
            );
        }

        String queryFilter = rawQuery != null ? rawQuery.trim().toLowerCase(Locale.ROOT) : "";
        Specification<CinemaEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (!queryFilter.isEmpty()) {
                predicates.add(cb.like(cb.lower(root.get("name")), "%" + escapeLike(queryFilter) + "%", '\\'));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(
            page,
            size,
            Sort.by(Sort.Order.asc("name").ignoreCase(), Sort.Order.asc("publicId"))
        );
        Page<CinemaEntity> result = cinemaRepository.findAll(spec, pageable);
        Instant now = clock.instant();

        List<AdminCinemaResponse> items = result.getContent().stream()
            .map(c -> toCinemaResponse(c, fetchCinemaStats(c.getId(), now)))
            .toList();

        return new AdminCinemaListResponse(
            items,
            result.getNumber(),
            result.getSize(),
            result.getTotalElements(),
            result.getTotalPages(),
            result.hasNext(),
            result.hasPrevious()
        );
    }

    @Transactional(readOnly = true)
    public AdminCinemaResponse getCinema(String cinemaPublicId) {
        CinemaEntity cinema = findCinemaOrThrow(cinemaPublicId);
        return toCinemaResponse(cinema, fetchCinemaStats(cinema.getId(), clock.instant()));
    }

    @Transactional
    public AdminCinemaResponse createCinema(CreateAdminCinemaRequest req) {
        String slug = req.slug().trim().toLowerCase(Locale.ROOT);
        if (!SLUG_PATTERN.matcher(slug).matches()) {
            throw new InvalidQueryParameterException(
                "slug",
                "Slug must use lowercase letters, digits, and single hyphens."
            );
        }
        if (cinemaRepository.existsBySlugIgnoreCase(slug)) {
            throw new DuplicateCinemaSlugException(slug);
        }

        String shortCode = normalizeShortCode(req.shortCode());
        if (!shortCode.isEmpty() && cinemaRepository.existsByShortCodeIgnoreCase(shortCode)) {
            throw new DuplicateCinemaShortCodeException(shortCode);
        }

        String illustrationPath = validateIllustrationPath(req.illustrationPath());
        String timezone = validateTimezone(req.timezone());
        String amenities = normalizeAmenities(req.amenities());

        CinemaEntity entity = new CinemaEntity(
            "cin-" + UUID.randomUUID(),
            slug,
            req.name().trim(),
            req.area().trim(),
            req.location().trim(),
            req.address().trim(),
            req.shortDescription().trim(),
            req.description().trim(),
            illustrationPath
        );
        entity.setScreenSummary(trimToNull(req.screenSummary()));
        entity.setAuditoriumInfo(trimToNull(req.auditoriumInfo()));
        entity.setIllustrationAlt(trimToNull(req.illustrationAlt()));
        entity.setTimezone(timezone);
        entity.setShortCode(shortCode);
        entity.setAmenities(amenities);

        try {
            CinemaEntity saved = cinemaRepository.saveAndFlush(entity);
            return toCinemaResponse(saved, CinemaStats.ZERO);
        } catch (DataIntegrityViolationException ex) {
            throw mapCinemaConstraintViolation(ex, slug, shortCode);
        }
    }

    @Transactional
    public AdminCinemaResponse updateCinema(String cinemaPublicId, UpdateAdminCinemaRequest req) {
        CinemaEntity cinema = findCinemaOrThrow(cinemaPublicId);

        if (req.slug() != null && !req.slug().trim().equals(cinema.getSlug())) {
            throw new InvalidQueryParameterException(
                "slug",
                "Cinema slug is immutable after creation to preserve public discovery URLs."
            );
        }

        if (req.name() != null) cinema.setName(requireNonBlank(req.name(), "name"));
        if (req.area() != null) cinema.setArea(requireNonBlank(req.area(), "area"));
        if (req.location() != null) cinema.setLocation(requireNonBlank(req.location(), "location"));
        if (req.address() != null) cinema.setAddress(requireNonBlank(req.address(), "address"));
        if (req.shortDescription() != null) {
            cinema.setShortDescription(requireNonBlank(req.shortDescription(), "shortDescription"));
        }
        if (req.description() != null) {
            cinema.setDescription(requireNonBlank(req.description(), "description"));
        }
        if (req.screenSummary() != null) cinema.setScreenSummary(trimToNull(req.screenSummary()));
        if (req.auditoriumInfo() != null) cinema.setAuditoriumInfo(trimToNull(req.auditoriumInfo()));
        if (req.illustrationPath() != null) {
            cinema.setIllustrationPath(validateIllustrationPath(req.illustrationPath()));
        }
        if (req.illustrationAlt() != null) cinema.setIllustrationAlt(trimToNull(req.illustrationAlt()));
        if (req.timezone() != null) cinema.setTimezone(validateTimezone(req.timezone()));
        if (req.amenities() != null) cinema.setAmenities(normalizeAmenities(req.amenities()));

        String nextShortCode = cinema.getShortCode();
        if (req.shortCode() != null) {
            nextShortCode = normalizeShortCode(req.shortCode());
            if (!nextShortCode.equalsIgnoreCase(cinema.getShortCode())
                && !nextShortCode.isEmpty()
                && cinemaRepository.existsByShortCodeIgnoreCase(nextShortCode)) {
                throw new DuplicateCinemaShortCodeException(nextShortCode);
            }
            cinema.setShortCode(nextShortCode);
        }

        try {
            CinemaEntity saved = cinemaRepository.saveAndFlush(cinema);
            return toCinemaResponse(saved, fetchCinemaStats(saved.getId(), clock.instant()));
        } catch (DataIntegrityViolationException ex) {
            throw mapCinemaConstraintViolation(ex, cinema.getSlug(), nextShortCode);
        }
    }

    @Transactional(readOnly = true)
    public AdminAuditoriumListResponse listAuditoriums(String cinemaPublicId) {
        CinemaEntity cinema = findCinemaOrThrow(cinemaPublicId);
        Instant now = clock.instant();
        List<AuditoriumEntity> auditoriums = auditoriumRepository.findByCinemaIdOrderByCodeAsc(cinema.getId());
        List<AdminAuditoriumResponse> items = auditoriums.stream()
            .map(a -> toAuditoriumResponse(cinema.getPublicId(), a, fetchAuditoriumStats(a.getId(), now)))
            .toList();
        return new AdminAuditoriumListResponse(cinema.getPublicId(), items);
    }

    @Transactional(readOnly = true)
    public AdminAuditoriumResponse getAuditorium(String cinemaPublicId, String auditoriumCode) {
        CinemaEntity cinema = findCinemaOrThrow(cinemaPublicId);
        AuditoriumEntity auditorium = findAuditoriumOrThrow(cinema, auditoriumCode);
        return toAuditoriumResponse(
            cinema.getPublicId(),
            auditorium,
            fetchAuditoriumStats(auditorium.getId(), clock.instant())
        );
    }

    /**
     * Atomically creates a new auditorium AND materializes its full physical seat layout via
     * {@link PhysicalSeatInitializationService}, ensuring no auditorium is ever created without
     * valid physical seats.
     */
    @Transactional
    public AdminAuditoriumResponse createAuditorium(
        String cinemaPublicId,
        CreateAdminAuditoriumRequest req
    ) {
        CinemaEntity cinema = findCinemaOrThrow(cinemaPublicId);
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        if (!AUDITORIUM_CODE_PATTERN.matcher(code).matches()) {
            throw new InvalidQueryParameterException(
                "code",
                "Auditorium code must start with an uppercase letter or digit and use A-Z, 0-9, '_' or '-'."
            );
        }
        if (auditoriumRepository.findByCinemaIdAndCode(cinema.getId(), code).isPresent()) {
            throw new DuplicateAuditoriumCodeException(code);
        }

        if (req.aisleAfterSeat() != null && req.aisleAfterSeat() >= req.seatsPerRow()) {
            throw new InvalidQueryParameterException(
                "aisleAfterSeat",
                "Aisle position must be less than seatsPerRow (%d).".formatted(req.seatsPerRow())
            );
        }

        String supportedFormats = normalizeSupportedFormats(req.supportedFormats());
        AuditoriumEntity entity = new AuditoriumEntity(
            cinema,
            code,
            req.name().trim(),
            req.totalRows(),
            req.seatsPerRow(),
            req.aisleAfterSeat(),
            supportedFormats
        );

        try {
            AuditoriumEntity saved = auditoriumRepository.saveAndFlush(entity);
            // Atomically materialize deterministic physical seat layout inside the same transaction.
            physicalSeatInitializationService.ensurePhysicalSeatsForAuditorium(saved);
            return toAuditoriumResponse(
                cinema.getPublicId(),
                saved,
                fetchAuditoriumStats(saved.getId(), clock.instant())
            );
        } catch (DataIntegrityViolationException ex) {
            String msg = ex.getMostSpecificCause().getMessage();
            if (msg != null && msg.toLowerCase(Locale.ROOT).contains("uq_auditoriums_cinema_code")) {
                throw new DuplicateAuditoriumCodeException(code);
            }
            throw ex;
        }
    }

    @Transactional
    public AdminAuditoriumResponse updateAuditorium(
        String cinemaPublicId,
        String auditoriumCode,
        UpdateAdminAuditoriumRequest req
    ) {
        CinemaEntity cinema = findCinemaOrThrow(cinemaPublicId);
        AuditoriumEntity auditorium = findAuditoriumOrThrow(cinema, auditoriumCode);

        // Enforce immutability of ownership, code, and physical geometry after creation.
        if (req.cinemaId() != null && !req.cinemaId().trim().equals(cinema.getPublicId())) {
            throw new InvalidQueryParameterException(
                "cinemaId",
                "Auditorium cinema ownership is immutable after creation."
            );
        }
        if (req.code() != null && !req.code().trim().equals(auditorium.getCode())) {
            throw new InvalidQueryParameterException(
                "code",
                "Auditorium code is immutable after creation to protect screening and booking snapshots."
            );
        }
        if (req.totalRows() != null && !req.totalRows().equals(auditorium.getTotalRows())) {
            throw new InvalidQueryParameterException(
                "totalRows",
                "Auditorium row geometry is immutable after creation to protect physical seats and inventory."
            );
        }
        if (req.seatsPerRow() != null && !req.seatsPerRow().equals(auditorium.getSeatsPerRow())) {
            throw new InvalidQueryParameterException(
                "seatsPerRow",
                "Auditorium column geometry is immutable after creation to protect physical seats and inventory."
            );
        }
        if (req.aisleAfterSeat() != null && !req.aisleAfterSeat().equals(auditorium.getAisleAfterSeat())) {
            throw new InvalidQueryParameterException(
                "aisleAfterSeat",
                "Auditorium aisle geometry is immutable after creation."
            );
        }

        if (req.name() != null) {
            auditorium.setName(requireNonBlank(req.name(), "name"));
        }

        Instant now = clock.instant();
        if (req.supportedFormats() != null) {
            String nextFormats = normalizeSupportedFormats(req.supportedFormats());
            Set<String> allowedLabels = Set.copyOf(CatalogParsers.splitCommaFormats(nextFormats));
            List<String> inUseFormats = jdbcTemplate.queryForList(
                UPCOMING_FORMATS_IN_AUDITORIUM_SQL,
                String.class,
                auditorium.getId(),
                Timestamp.from(now)
            );
            for (String rawFormat : inUseFormats) {
                String label = ScreeningFormat.valueOf(rawFormat).getDisplayLabel();
                if (!allowedLabels.contains(label)) {
                    throw new AuditoriumFormatInUseException(
                        "Cannot remove format '%s' while upcoming screenings in auditorium '%s' use it."
                            .formatted(label, auditorium.getCode())
                    );
                }
            }
            auditorium.setSupportedFormats(nextFormats);
        }

        AuditoriumEntity saved = auditoriumRepository.saveAndFlush(auditorium);
        return toAuditoriumResponse(
            cinema.getPublicId(),
            saved,
            fetchAuditoriumStats(saved.getId(), now)
        );
    }

    private CinemaEntity findCinemaOrThrow(String cinemaPublicId) {
        String trimmed = cinemaPublicId != null ? cinemaPublicId.trim() : "";
        if (trimmed.isEmpty()) {
            throw new ResourceNotFoundException("Cinema was not found.");
        }
        return cinemaRepository.findByPublicId(trimmed)
            .orElseThrow(() -> new ResourceNotFoundException("Cinema '%s' was not found.".formatted(trimmed)));
    }

    private AuditoriumEntity findAuditoriumOrThrow(CinemaEntity cinema, String auditoriumCode) {
        String trimmed = auditoriumCode != null ? auditoriumCode.trim() : "";
        if (trimmed.isEmpty()) {
            throw new ResourceNotFoundException("Auditorium was not found.");
        }
        return auditoriumRepository.findByCinemaIdAndCode(cinema.getId(), trimmed)
            .orElseThrow(() -> new ResourceNotFoundException(
                "Auditorium '%s' was not found in cinema '%s'.".formatted(trimmed, cinema.getPublicId())
            ));
    }

    private CinemaStats fetchCinemaStats(Long cinemaId, Instant now) {
        Timestamp ts = Timestamp.from(now);
        return jdbcTemplate.queryForObject(
            CINEMA_STATS_SQL,
            (rs, rowNum) -> new CinemaStats(
                rs.getLong("auditorium_count"),
                rs.getLong("total_seat_capacity"),
                rs.getLong("upcoming_screenings")
            ),
            cinemaId, cinemaId, cinemaId, ts
        );
    }

    private AuditoriumStats fetchAuditoriumStats(Long auditoriumId, Instant now) {
        Timestamp ts = Timestamp.from(now);
        return jdbcTemplate.queryForObject(
            AUDITORIUM_STATS_SQL,
            (rs, rowNum) -> new AuditoriumStats(
                rs.getLong("physical_seats"),
                rs.getLong("total_screenings"),
                rs.getLong("upcoming_screenings"),
                rs.getLong("confirmed_bookings")
            ),
            auditoriumId, auditoriumId, auditoriumId, ts, auditoriumId
        );
    }

    private AdminCinemaResponse toCinemaResponse(CinemaEntity c, CinemaStats stats) {
        return new AdminCinemaResponse(
            c.getPublicId(),
            c.getSlug(),
            c.getName(),
            c.getArea(),
            c.getLocation(),
            c.getAddress(),
            c.getShortDescription(),
            c.getDescription(),
            c.getScreenSummary(),
            c.getAuditoriumInfo(),
            c.getIllustrationPath(),
            c.getIllustrationAlt(),
            c.getTimezone(),
            c.getShortCode(),
            CatalogParsers.splitPipeSeparated(c.getAmenities()),
            stats.auditoriumCount(),
            stats.totalSeatCapacity(),
            stats.upcomingScreenings(),
            c.getCreatedAt(),
            c.getUpdatedAt()
        );
    }

    private AdminAuditoriumResponse toAuditoriumResponse(
        String cinemaPublicId,
        AuditoriumEntity a,
        AuditoriumStats stats
    ) {
        return new AdminAuditoriumResponse(
            cinemaPublicId,
            a.getCode(),
            a.getCode(),
            a.getName(),
            a.getTotalRows(),
            a.getSeatsPerRow(),
            a.getAisleAfterSeat(),
            CatalogParsers.splitCommaFormats(a.getSupportedFormats()),
            stats.physicalSeatCount(),
            stats.totalScreenings(),
            stats.upcomingScreenings(),
            stats.confirmedBookingCount(),
            a.getCreatedAt(),
            a.getUpdatedAt()
        );
    }

    private String normalizeShortCode(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        return raw.trim().toLowerCase(Locale.ROOT);
    }

    private String validateTimezone(String raw) {
        if (raw == null || raw.isBlank()) {
            return CinemaTime.BUSINESS_ZONE.getId();
        }
        String trimmed = raw.trim();
        try {
            return ZoneId.of(trimmed).getId();
        } catch (RuntimeException ex) {
            throw new InvalidQueryParameterException(
                "timezone",
                "Unsupported timezone '%s'.".formatted(trimmed)
            );
        }
    }

    private String validateIllustrationPath(String rawPath) {
        String trimmed = requireNonBlank(rawPath, "illustrationPath");
        if (trimmed.startsWith("/")) {
            if (trimmed.startsWith("//") || trimmed.contains("..")) {
                throw new InvalidQueryParameterException(
                    "illustrationPath",
                    "Relative illustration paths must start with a single '/' and must not contain '..'."
                );
            }
            return trimmed;
        }
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
            if (!("http".equals(scheme) || "https".equals(scheme)) || uri.getHost() == null) {
                throw new InvalidQueryParameterException(
                    "illustrationPath",
                    "Illustration path must be a relative '/...' path or an absolute http(s) URL."
                );
            }
            return trimmed;
        } catch (IllegalArgumentException ex) {
            throw new InvalidQueryParameterException(
                "illustrationPath",
                "Illustration path is not a valid path or URL."
            );
        }
    }

    private String normalizeSupportedFormats(List<String> rawFormats) {
        if (rawFormats == null || rawFormats.isEmpty()) {
            throw new InvalidQueryParameterException(
                "supportedFormats",
                "At least one supported screening format is required."
            );
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String item : rawFormats) {
            if (item == null || item.isBlank()) {
                throw new InvalidQueryParameterException(
                    "supportedFormats",
                    "Screening format values must not be blank."
                );
            }
            normalized.add(ScreeningFormat.fromParam(item).getDisplayLabel());
        }
        return String.join(", ", normalized);
    }

    private String normalizeAmenities(List<String> rawAmenities) {
        if (rawAmenities == null || rawAmenities.isEmpty()) {
            return "";
        }
        List<String> cleaned = new ArrayList<>();
        for (String item : rawAmenities) {
            if (item == null) continue;
            String trimmed = item.trim();
            if (!trimmed.isEmpty()) {
                cleaned.add(trimmed);
            }
        }
        String joined = String.join("|", cleaned);
        if (joined.length() > MAX_AMENITIES_LENGTH) {
            throw new InvalidQueryParameterException(
                "amenities",
                "Combined amenities list must be at most %d characters.".formatted(MAX_AMENITIES_LENGTH)
            );
        }
        return joined;
    }

    private String requireNonBlank(String value, String fieldName) {
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            throw new InvalidQueryParameterException(fieldName, "%s must not be blank.".formatted(fieldName));
        }
        return trimmed;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private RuntimeException mapCinemaConstraintViolation(
        DataIntegrityViolationException ex,
        String slug,
        String shortCode
    ) {
        String msg = ex.getMostSpecificCause().getMessage();
        if (msg != null) {
            String lower = msg.toLowerCase(Locale.ROOT);
            if (lower.contains("uq_cinemas_slug")) {
                return new DuplicateCinemaSlugException(slug);
            }
            if (lower.contains("uq_cinemas_short_code")) {
                return new DuplicateCinemaShortCodeException(shortCode);
            }
        }
        return ex;
    }

    private String escapeLike(String input) {
        return input
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_");
    }
}
