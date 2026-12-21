package com.flickseat.admin;

import com.flickseat.admin.AdminMovieDtos.AdminMovieListResponse;
import com.flickseat.admin.AdminMovieDtos.AdminMovieResponse;
import com.flickseat.admin.AdminMovieDtos.CreateAdminMovieRequest;
import com.flickseat.admin.AdminMovieDtos.UpdateAdminMovieRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/movies")
public class AdminMovieController {

    private final AdminMovieService adminMovieService;

    public AdminMovieController(AdminMovieService adminMovieService) {
        this.adminMovieService = adminMovieService;
    }

    @GetMapping
    public AdminMovieListResponse listMovies(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(required = false) String status,
        @RequestParam(required = false) String q
    ) {
        return adminMovieService.listMovies(page, size, status, q);
    }

    @GetMapping("/{movieId}")
    public AdminMovieResponse getMovie(@PathVariable String movieId) {
        return adminMovieService.getMovie(movieId);
    }

    @PostMapping
    public ResponseEntity<AdminMovieResponse> createMovie(
        @Valid @RequestBody CreateAdminMovieRequest request
    ) {
        AdminMovieResponse created = adminMovieService.createMovie(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{movieId}")
    public AdminMovieResponse updateMovie(
        @PathVariable String movieId,
        @Valid @RequestBody UpdateAdminMovieRequest request
    ) {
        return adminMovieService.updateMovie(movieId, request);
    }
}
