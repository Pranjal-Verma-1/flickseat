package com.flickseat.admin;

import com.flickseat.admin.AdminShowtimeDtos.AdminShowtimeListResponse;
import com.flickseat.admin.AdminShowtimeDtos.AdminShowtimeResponse;
import com.flickseat.admin.AdminShowtimeDtos.CreateAdminShowtimeRequest;
import com.flickseat.admin.AdminShowtimeDtos.UpdateAdminShowtimeRequest;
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
@RequestMapping("/api/v1/admin/showtimes")
public class AdminShowtimeController {

    private final AdminShowtimeService adminShowtimeService;

    public AdminShowtimeController(AdminShowtimeService adminShowtimeService) {
        this.adminShowtimeService = adminShowtimeService;
    }

    @GetMapping
    public AdminShowtimeListResponse listShowtimes(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(required = false) String movieId,
        @RequestParam(required = false) String cinemaId,
        @RequestParam(required = false) String auditoriumCode,
        @RequestParam(required = false) String date,
        @RequestParam(required = false) String timing
    ) {
        return adminShowtimeService.listShowtimes(page, size, movieId, cinemaId, auditoriumCode, date, timing);
    }

    @GetMapping("/{showtimeId}")
    public AdminShowtimeResponse getShowtime(@PathVariable String showtimeId) {
        return adminShowtimeService.getShowtime(showtimeId);
    }

    @PostMapping
    public ResponseEntity<AdminShowtimeResponse> createShowtime(
        @Valid @RequestBody CreateAdminShowtimeRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(adminShowtimeService.createShowtime(request));
    }

    @PatchMapping("/{showtimeId}")
    public AdminShowtimeResponse updateShowtime(
        @PathVariable String showtimeId,
        @Valid @RequestBody UpdateAdminShowtimeRequest request
    ) {
        return adminShowtimeService.updateShowtime(showtimeId, request);
    }
}
