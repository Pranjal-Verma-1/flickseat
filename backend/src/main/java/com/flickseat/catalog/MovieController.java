package com.flickseat.catalog;

import com.flickseat.catalog.MovieDtos.MovieDetailResponse;
import com.flickseat.catalog.MovieDtos.MovieListResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/movies")
public class MovieController {

    private final MovieCatalogService movieCatalogService;

    public MovieController(MovieCatalogService movieCatalogService) {
        this.movieCatalogService = movieCatalogService;
    }

    @GetMapping
    public MovieListResponse listMovies(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String status,
        @RequestParam(required = false) String genre,
        @RequestParam(required = false) String language,
        @RequestParam(required = false) String sort
    ) {
        return movieCatalogService.listMovies(q, status, genre, language, sort);
    }

    @GetMapping("/{slug}")
    public MovieDetailResponse getMovieBySlug(@PathVariable String slug) {
        return movieCatalogService.getMovieBySlug(slug);
    }
}
