package com.flickseat.admin;

import com.flickseat.admin.AdminCinemaDtos.AdminAuditoriumListResponse;
import com.flickseat.admin.AdminCinemaDtos.AdminAuditoriumResponse;
import com.flickseat.admin.AdminCinemaDtos.AdminCinemaListResponse;
import com.flickseat.admin.AdminCinemaDtos.AdminCinemaResponse;
import com.flickseat.admin.AdminCinemaDtos.CreateAdminAuditoriumRequest;
import com.flickseat.admin.AdminCinemaDtos.CreateAdminCinemaRequest;
import com.flickseat.admin.AdminCinemaDtos.UpdateAdminAuditoriumRequest;
import com.flickseat.admin.AdminCinemaDtos.UpdateAdminCinemaRequest;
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
@RequestMapping("/api/v1/admin/cinemas")
public class AdminCinemaController {

    private final AdminCinemaService adminCinemaService;

    public AdminCinemaController(AdminCinemaService adminCinemaService) {
        this.adminCinemaService = adminCinemaService;
    }

    @GetMapping
    public AdminCinemaListResponse listCinemas(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(required = false) String q
    ) {
        return adminCinemaService.listCinemas(page, size, q);
    }

    @GetMapping("/{cinemaId}")
    public AdminCinemaResponse getCinema(@PathVariable String cinemaId) {
        return adminCinemaService.getCinema(cinemaId);
    }

    @PostMapping
    public ResponseEntity<AdminCinemaResponse> createCinema(
        @Valid @RequestBody CreateAdminCinemaRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminCinemaService.createCinema(request));
    }

    @PatchMapping("/{cinemaId}")
    public AdminCinemaResponse updateCinema(
        @PathVariable String cinemaId,
        @Valid @RequestBody UpdateAdminCinemaRequest request
    ) {
        return adminCinemaService.updateCinema(cinemaId, request);
    }

    @GetMapping("/{cinemaId}/auditoriums")
    public AdminAuditoriumListResponse listAuditoriums(@PathVariable String cinemaId) {
        return adminCinemaService.listAuditoriums(cinemaId);
    }

    @GetMapping("/{cinemaId}/auditoriums/{auditoriumId}")
    public AdminAuditoriumResponse getAuditorium(
        @PathVariable String cinemaId,
        @PathVariable String auditoriumId
    ) {
        return adminCinemaService.getAuditorium(cinemaId, auditoriumId);
    }

    @PostMapping("/{cinemaId}/auditoriums")
    public ResponseEntity<AdminAuditoriumResponse> createAuditorium(
        @PathVariable String cinemaId,
        @Valid @RequestBody CreateAdminAuditoriumRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(adminCinemaService.createAuditorium(cinemaId, request));
    }

    @PatchMapping("/{cinemaId}/auditoriums/{auditoriumId}")
    public AdminAuditoriumResponse updateAuditorium(
        @PathVariable String cinemaId,
        @PathVariable String auditoriumId,
        @Valid @RequestBody UpdateAdminAuditoriumRequest request
    ) {
        return adminCinemaService.updateAuditorium(cinemaId, auditoriumId, request);
    }
}
