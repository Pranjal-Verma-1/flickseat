package com.flickseat.admin;

import com.flickseat.admin.AdminMovieDtos.AdminMovieListResponse;
import com.flickseat.admin.AdminMovieDtos.AdminMovieResponse;
import com.flickseat.admin.AdminMovieDtos.CreateAdminMovieRequest;
import com.flickseat.admin.AdminMovieDtos.UpdateAdminMovieRequest;
import com.flickseat.admin.AdminMovieExceptions.DuplicateMovieSlugException;
import com.flickseat.admin.AdminMovieExceptions.MovieStatusTransitionException;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.common.error.InvalidQueryParameterException;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.util.CatalogParsers;
import com.flickseat.showtime.ScreeningFormat;
import jakarta.persistence.criteria.Predicate;
import java.net.URI;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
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
public class AdminMovieService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_CAST_COLUMN_LENGTH = 500;
    private static final Pattern SLUG_PATTERN = Pattern.compile(AdminMovieDtos.SLUG_REGEX);

    private static final String BATCH_MOVIE_ACTIVITY_COUNTS_SQL = """
        SELECT
          m.id AS movie_id,
          COALESCE(sc.total_screenings, 0) AS total_screenings,
          COALESCE(sc.upcoming_screenings, 0) AS upcoming_screenings,
          COALESCE(bc.confirmed_bookings, 0) AS confirmed_bookings,
          COALESCE(hc.active_holds, 0) AS active_holds
        FROM movies m
        LEFT JOIN (
          SELECT
            s.movie_id,
            COUNT(*) AS total_screenings,
            COUNT(*) FILTER (WHERE s.starts_at > ?) AS upcoming_screenings
          FROM showtimes s
          WHERE s.movie_id = ANY (?)
          GROUP BY s.movie_id
        ) sc ON sc.movie_id = m.id
        LEFT JOIN (
          SELECT
            s.movie_id,
            COUNT(*) AS confirmed_bookings
          FROM bookings b
          JOIN showtimes s ON s.id = b.showtime_id
          WHERE s.movie_id = ANY (?) AND b.status = 'CONFIRMED'
          GROUP BY s.movie_id
        ) bc ON bc.movie_id = m.id
        LEFT JOIN (
          SELECT
            s.movie_id,
            COUNT(*) AS active_holds
          FROM seat_holds h
          JOIN showtimes s ON s.id = h.showtime_id
          WHERE s.movie_id = ANY (?) AND h.status = 'ACTIVE' AND h.expires_at > ?
          GROUP BY s.movie_id
        ) hc ON hc.movie_id = m.id
        WHERE m.id = ANY (?)
        """;

    private record MovieActivityCounts(
        long totalScreenings,
        long upcomingScreenings,
        long confirmedBookings,
        long activeHolds
    ) {
        static final MovieActivityCounts ZERO = new MovieActivityCounts(0, 0, 0, 0);
    }

    private final MovieRepository movieRepository;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AdminMovieService(
        MovieRepository movieRepository,
        JdbcTemplate jdbcTemplate,
        Clock clock
    ) {
        this.movieRepository = movieRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminMovieListResponse listMovies(int page, int size, String rawStatus, String rawQuery) {
        if (page < 0) {
            throw new InvalidQueryParameterException("page", "Page index must be 0 or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidQueryParameterException(
                "size",
                "Page size must be between 1 and %d.".formatted(MAX_PAGE_SIZE)
            );
        }

        ReleaseStatus statusFilter = parseOptionalStatus(rawStatus);
        String queryFilter = rawQuery != null ? rawQuery.trim().toLowerCase(Locale.ROOT) : "";

        Specification<MovieEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (statusFilter != null) {
                predicates.add(cb.equal(root.get("releaseStatus"), statusFilter));
            }
            if (!queryFilter.isEmpty()) {
                predicates.add(cb.like(cb.lower(root.get("title")), "%" + escapeLike(queryFilter) + "%", '\\'));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(
            page,
            size,
            Sort.by(Sort.Order.asc("title").ignoreCase(), Sort.Order.asc("publicId"))
        );
        Page<MovieEntity> result = movieRepository.findAll(spec, pageable);
        Instant now = clock.instant();

        List<MovieEntity> content = result.getContent();
        java.util.Map<Long, MovieActivityCounts> countsByMovieId = fetchActivityCountsBatch(
            content.stream().map(MovieEntity::getId).toList(),
            now
        );

        List<AdminMovieResponse> items = content.stream()
            .map(movie -> toResponse(movie, countsByMovieId.getOrDefault(movie.getId(), MovieActivityCounts.ZERO)))
            .toList();

        return new AdminMovieListResponse(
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
    public AdminMovieResponse getMovie(String moviePublicId) {
        MovieEntity movie = findByPublicIdOrThrow(moviePublicId);
        return toResponse(movie, fetchActivityCounts(movie.getId(), clock.instant()));
    }

    @Transactional
    public AdminMovieResponse createMovie(CreateAdminMovieRequest req) {
        String slug = req.slug().trim().toLowerCase(Locale.ROOT);
        if (!SLUG_PATTERN.matcher(slug).matches()) {
            throw new InvalidQueryParameterException(
                "slug",
                "Slug must use lowercase letters, digits, and single hyphens."
            );
        }
        if (movieRepository.existsBySlugIgnoreCase(slug)) {
            throw new DuplicateMovieSlugException(slug);
        }

        String posterPath = validateAndNormalizePosterPath(req.posterPath());
        String supportedFormats = normalizeSupportedFormats(req.supportedFormats());
        String castMembers = normalizeCastMembers(req.castMembers());

        MovieEntity entity = new MovieEntity(
            "mov-" + UUID.randomUUID(),
            slug,
            req.title().trim(),
            req.synopsis().trim(),
            req.genre().trim(),
            req.durationMinutes(),
            req.language().trim(),
            req.ageRating().trim(),
            req.releaseStatus(),
            posterPath,
            supportedFormats
        );
        entity.setTagline(trimToNull(req.tagline()));
        entity.setExpandedSynopsis(trimToNull(req.expandedSynopsis()));
        entity.setDirector(trimToNull(req.director()));
        entity.setReleaseWindow(trimToNull(req.releaseWindow()));
        entity.setReleaseLabel(trimToNull(req.releaseLabel()));
        entity.setPosterAlt(trimToNull(req.posterAlt()));
        entity.setCastMembers(castMembers);

        try {
            MovieEntity saved = movieRepository.saveAndFlush(entity);
            return toResponse(saved, MovieActivityCounts.ZERO);
        } catch (DataIntegrityViolationException ex) {
            if (isSlugConstraintViolation(ex)) {
                throw new DuplicateMovieSlugException(slug);
            }
            throw ex;
        }
    }

    @Transactional
    public AdminMovieResponse updateMovie(String moviePublicId, UpdateAdminMovieRequest req) {
        MovieEntity movie = findByPublicIdOrThrow(moviePublicId);
        Instant now = clock.instant();
        MovieActivityCounts counts = fetchActivityCounts(movie.getId(), now);

        // Slugs are immutable after creation to protect public discovery deep links.
        if (req.slug() != null) {
            String requestedSlug = req.slug().trim();
            if (!requestedSlug.equals(movie.getSlug())) {
                throw new InvalidQueryParameterException(
                    "slug",
                    "Movie slug is immutable after creation to preserve public discovery URLs."
                );
            }
        }

        if (req.title() != null) {
            movie.setTitle(requireNonBlank(req.title(), "title"));
        }
        if (req.tagline() != null) {
            movie.setTagline(trimToNull(req.tagline()));
        }
        if (req.synopsis() != null) {
            movie.setSynopsis(requireNonBlank(req.synopsis(), "synopsis"));
        }
        if (req.expandedSynopsis() != null) {
            movie.setExpandedSynopsis(trimToNull(req.expandedSynopsis()));
        }
        if (req.genre() != null) {
            movie.setGenre(requireNonBlank(req.genre(), "genre"));
        }
        if (req.durationMinutes() != null) {
            movie.setDurationMinutes(req.durationMinutes());
        }
        if (req.language() != null) {
            movie.setLanguage(requireNonBlank(req.language(), "language"));
        }
        if (req.ageRating() != null) {
            movie.setAgeRating(requireNonBlank(req.ageRating(), "ageRating"));
        }
        if (req.director() != null) {
            movie.setDirector(trimToNull(req.director()));
        }
        if (req.releaseWindow() != null) {
            movie.setReleaseWindow(trimToNull(req.releaseWindow()));
        }
        if (req.releaseLabel() != null) {
            movie.setReleaseLabel(trimToNull(req.releaseLabel()));
        }
        if (req.posterPath() != null) {
            movie.setPosterPath(validateAndNormalizePosterPath(req.posterPath()));
        }
        if (req.posterAlt() != null) {
            movie.setPosterAlt(trimToNull(req.posterAlt()));
        }
        if (req.supportedFormats() != null) {
            movie.setSupportedFormats(normalizeSupportedFormats(req.supportedFormats()));
        }
        if (req.castMembers() != null) {
            movie.setCastMembers(normalizeCastMembers(req.castMembers()));
        }
        if (req.releaseStatus() != null && req.releaseStatus() != movie.getReleaseStatus()) {
            if (movie.getReleaseStatus() == ReleaseStatus.NOW_SHOWING
                && req.releaseStatus() == ReleaseStatus.COMING_SOON
                && (counts.confirmedBookings() > 0 || counts.activeHolds() > 0 || counts.upcomingScreenings() > 0)) {
                throw new MovieStatusTransitionException(
                    "Cannot change releaseStatus to COMING_SOON while this movie has %d confirmed booking(s), %d active hold(s), or %d upcoming screening(s)."
                        .formatted(counts.confirmedBookings(), counts.activeHolds(), counts.upcomingScreenings())
                );
            }
            movie.setReleaseStatus(req.releaseStatus());
        }

        MovieEntity saved = movieRepository.saveAndFlush(movie);
        return toResponse(saved, counts);
    }

    private MovieEntity findByPublicIdOrThrow(String moviePublicId) {
        String trimmed = moviePublicId != null ? moviePublicId.trim() : "";
        if (trimmed.isEmpty()) {
            throw new ResourceNotFoundException("Movie was not found.");
        }
        return movieRepository.findByPublicId(trimmed)
            .orElseThrow(() -> new ResourceNotFoundException("Movie '%s' was not found.".formatted(trimmed)));
    }

    private MovieActivityCounts fetchActivityCounts(Long movieId, Instant now) {
        return fetchActivityCountsBatch(List.of(movieId), now)
            .getOrDefault(movieId, MovieActivityCounts.ZERO);
    }

    private java.util.Map<Long, MovieActivityCounts> fetchActivityCountsBatch(List<Long> movieIds, Instant now) {
        if (movieIds.isEmpty()) {
            return java.util.Map.of();
        }
        Long[] idArray = movieIds.toArray(Long[]::new);
        Timestamp ts = Timestamp.from(now);
        java.util.Map<Long, MovieActivityCounts> counts = new java.util.HashMap<>(movieIds.size());
        jdbcTemplate.query(
            BATCH_MOVIE_ACTIVITY_COUNTS_SQL,
            ps -> {
                java.sql.Array sqlIds = ps.getConnection().createArrayOf("bigint", idArray);
                ps.setTimestamp(1, ts);
                ps.setArray(2, sqlIds);
                ps.setArray(3, sqlIds);
                ps.setArray(4, sqlIds);
                ps.setTimestamp(5, ts);
                ps.setArray(6, sqlIds);
            },
            rs -> {
                counts.put(
                    rs.getLong("movie_id"),
                    new MovieActivityCounts(
                        rs.getLong("total_screenings"),
                        rs.getLong("upcoming_screenings"),
                        rs.getLong("confirmed_bookings"),
                        rs.getLong("active_holds")
                    )
                );
            }
        );
        return counts;
    }

    private AdminMovieResponse toResponse(MovieEntity movie, MovieActivityCounts counts) {
        return new AdminMovieResponse(
            movie.getPublicId(),
            movie.getSlug(),
            movie.getTitle(),
            movie.getTagline(),
            movie.getSynopsis(),
            movie.getExpandedSynopsis(),
            movie.getGenre(),
            movie.getDurationMinutes(),
            movie.getLanguage(),
            movie.getAgeRating(),
            movie.getDirector(),
            movie.getReleaseWindow(),
            movie.getReleaseLabel(),
            movie.getReleaseStatus(),
            movie.getPosterPath(),
            movie.getPosterAlt(),
            CatalogParsers.splitCommaFormats(movie.getSupportedFormats()),
            CatalogParsers.splitPipeSeparated(movie.getCastMembers()),
            movie.getCreatedAt(),
            movie.getUpdatedAt(),
            counts.totalScreenings(),
            counts.upcomingScreenings(),
            counts.confirmedBookings(),
            counts.activeHolds()
        );
    }

    private ReleaseStatus parseOptionalStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return null;
        }
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        return switch (normalized) {
            case "NOW_SHOWING" -> ReleaseStatus.NOW_SHOWING;
            case "COMING_SOON" -> ReleaseStatus.COMING_SOON;
            default -> throw new InvalidQueryParameterException(
                "status",
                "Unsupported release status '%s'. Expected NOW_SHOWING or COMING_SOON.".formatted(rawStatus)
            );
        };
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

    private String validateAndNormalizePosterPath(String rawPath) {
        if (rawPath == null || rawPath.isBlank()) {
            return "";
        }
        String trimmed = rawPath.trim();
        if (trimmed.startsWith("/")) {
            if (trimmed.startsWith("//") || trimmed.contains("..")) {
                throw new InvalidQueryParameterException(
                    "posterPath",
                    "Relative poster paths must start with a single '/' and must not contain '..'."
                );
            }
            return trimmed;
        }
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
            if (!("http".equals(scheme) || "https".equals(scheme)) || uri.getHost() == null) {
                throw new InvalidQueryParameterException(
                    "posterPath",
                    "Poster path must be a relative '/...' path or an absolute http(s) URL."
                );
            }
            return trimmed;
        } catch (IllegalArgumentException ex) {
            throw new InvalidQueryParameterException(
                "posterPath",
                "Poster path is not a valid path or URL."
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
            ScreeningFormat format = ScreeningFormat.fromParam(item);
            normalized.add(format.getDisplayLabel());
        }
        return String.join(", ", normalized);
    }

    private String normalizeCastMembers(List<String> rawCast) {
        if (rawCast == null || rawCast.isEmpty()) {
            return "";
        }
        List<String> cleaned = new ArrayList<>();
        for (String member : rawCast) {
            if (member == null) continue;
            String trimmed = member.trim();
            if (!trimmed.isEmpty()) {
                cleaned.add(trimmed);
            }
        }
        String joined = String.join("|", cleaned);
        if (joined.length() > MAX_CAST_COLUMN_LENGTH) {
            throw new InvalidQueryParameterException(
                "castMembers",
                "Combined cast members list must be at most %d characters.".formatted(MAX_CAST_COLUMN_LENGTH)
            );
        }
        return joined;
    }

    private boolean isSlugConstraintViolation(DataIntegrityViolationException ex) {
        String msg = ex.getMostSpecificCause().getMessage();
        return msg != null && msg.toLowerCase(Locale.ROOT).contains("uq_movies_slug");
    }

    private String escapeLike(String input) {
        return input
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_");
    }
}
