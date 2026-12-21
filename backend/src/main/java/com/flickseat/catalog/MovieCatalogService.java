package com.flickseat.catalog;

import com.flickseat.catalog.MovieDtos.MovieDetailResponse;
import com.flickseat.catalog.MovieDtos.MovieListResponse;
import com.flickseat.catalog.MovieDtos.MovieSummaryResponse;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.util.CatalogParsers;
import com.flickseat.showtime.ShowtimeDiscoveryService;
import com.flickseat.showtime.ShowtimeDiscoveryService.ScreeningMetrics;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class MovieCatalogService {

    private final MovieRepository movieRepository;
    private final ShowtimeDiscoveryService showtimeDiscoveryService;

    public MovieCatalogService(
        MovieRepository movieRepository,
        ShowtimeDiscoveryService showtimeDiscoveryService
    ) {
        this.movieRepository = movieRepository;
        this.showtimeDiscoveryService = showtimeDiscoveryService;
    }

    public MovieListResponse listMovies(
        String rawQuery,
        String rawStatus,
        String rawGenre,
        String rawLanguage,
        String rawSort
    ) {
        ReleaseStatus statusFilter = parseOptionalStatus(rawStatus);
        MovieSort sort = MovieSort.fromParam(rawSort);
        String queryFilter = normalizeLower(rawQuery);
        String genreFilter = normalizeLower(rawGenre);
        String languageFilter = normalizeLower(rawLanguage);

        List<MovieEntity> allMovies = movieRepository.findAll();
        Map<String, ScreeningMetrics> metricsByMovie = showtimeDiscoveryService.summarizeByMoviePublicId();

        List<String> genres = allMovies.stream()
            .map(MovieEntity::getGenre)
            .distinct()
            .sorted(String::compareToIgnoreCase)
            .toList();

        List<String> languages = allMovies.stream()
            .map(MovieEntity::getLanguage)
            .distinct()
            .sorted(String::compareToIgnoreCase)
            .toList();

        List<MovieSummaryResponse> filtered = allMovies.stream()
            .filter(movie -> queryFilter == null || movie.getTitle().toLowerCase(Locale.ROOT).contains(queryFilter))
            .filter(movie -> statusFilter == null || movie.getReleaseStatus() == statusFilter)
            .filter(movie -> genreFilter == null || movie.getGenre().equalsIgnoreCase(genreFilter))
            .filter(movie -> languageFilter == null || movie.getLanguage().equalsIgnoreCase(languageFilter))
            .sorted(sort.comparator())
            .map(movie -> toSummary(movie, metricsFor(movie, metricsByMovie)))
            .toList();

        return new MovieListResponse(filtered, filtered.size(), sort.getParamValue(), genres, languages);
    }

    public MovieDetailResponse getMovieBySlug(String rawSlug) {
        String slug = rawSlug != null ? rawSlug.trim() : "";
        if (slug.isEmpty()) {
            throw new ResourceNotFoundException("Movie was not found.");
        }

        MovieEntity movie = movieRepository.findBySlug(slug)
            .orElseThrow(() -> new ResourceNotFoundException("Movie '%s' was not found.".formatted(slug)));

        ScreeningMetrics metrics = movie.getReleaseStatus() == ReleaseStatus.NOW_SHOWING
            ? showtimeDiscoveryService.summarizeByMoviePublicId().getOrDefault(movie.getPublicId(), ScreeningMetrics.EMPTY)
            : ScreeningMetrics.EMPTY;

        return toDetail(movie, metrics);
    }

    private ScreeningMetrics metricsFor(MovieEntity movie, Map<String, ScreeningMetrics> metricsByMovie) {
        if (movie.getReleaseStatus() != ReleaseStatus.NOW_SHOWING) {
            return ScreeningMetrics.EMPTY;
        }
        return metricsByMovie.getOrDefault(movie.getPublicId(), ScreeningMetrics.EMPTY);
    }

    private MovieSummaryResponse toSummary(MovieEntity movie, ScreeningMetrics metrics) {
        return new MovieSummaryResponse(
            movie.getPublicId(),
            movie.getSlug(),
            movie.getTitle(),
            movie.getTagline(),
            movie.getSynopsis(),
            movie.getGenre(),
            movie.getDurationMinutes(),
            movie.getLanguage(),
            movie.getAgeRating(),
            movie.getReleaseStatus(),
            movie.getReleaseLabel(),
            movie.getPosterPath(),
            movie.getPosterAlt(),
            CatalogParsers.splitCommaFormats(movie.getSupportedFormats()),
            metrics.startingPriceInr(),
            metrics.bookableCount(),
            metrics.firstBookableShowtimeId()
        );
    }

    private MovieDetailResponse toDetail(MovieEntity movie, ScreeningMetrics metrics) {
        return new MovieDetailResponse(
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
            CatalogParsers.splitPipeSeparated(movie.getCastMembers()),
            movie.getReleaseWindow(),
            movie.getReleaseLabel(),
            movie.getReleaseStatus(),
            movie.getPosterPath(),
            movie.getPosterAlt(),
            CatalogParsers.splitCommaFormats(movie.getSupportedFormats()),
            metrics.startingPriceInr(),
            metrics.bookableCount(),
            metrics.firstBookableShowtimeId()
        );
    }

    private ReleaseStatus parseOptionalStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return null;
        }
        return ReleaseStatus.fromParam(rawStatus);
    }

    private String normalizeLower(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed.toLowerCase(Locale.ROOT);
    }
}
