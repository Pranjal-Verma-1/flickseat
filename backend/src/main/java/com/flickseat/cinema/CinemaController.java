package com.flickseat.cinema;

import com.flickseat.cinema.CinemaDtos.CinemaDetailResponse;
import com.flickseat.cinema.CinemaDtos.CinemaListResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cinemas")
public class CinemaController {

    private final CinemaCatalogService cinemaCatalogService;

    public CinemaController(CinemaCatalogService cinemaCatalogService) {
        this.cinemaCatalogService = cinemaCatalogService;
    }

    @GetMapping
    public CinemaListResponse listCinemas(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String area,
        @RequestParam(required = false) String format,
        @RequestParam(required = false) String sort
    ) {
        return cinemaCatalogService.listCinemas(q, area, format, sort);
    }

    @GetMapping("/{slug}")
    public CinemaDetailResponse getCinemaBySlug(@PathVariable String slug) {
        return cinemaCatalogService.getCinemaBySlug(slug);
    }
}
