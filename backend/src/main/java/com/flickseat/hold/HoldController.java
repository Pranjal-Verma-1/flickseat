package com.flickseat.hold;

import com.flickseat.auth.FlickSeatUserPrincipal;
import com.flickseat.hold.HoldDtos.CreateSeatHoldRequest;
import com.flickseat.hold.HoldDtos.SeatHoldResponse;
import com.flickseat.hold.HoldService.CreateHoldResult;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HoldController {

    private final HoldService holdService;

    public HoldController(HoldService holdService) {
        this.holdService = holdService;
    }

    @PostMapping("/showtimes/{showtimeId}/holds")
    public ResponseEntity<SeatHoldResponse> createHold(
        @AuthenticationPrincipal FlickSeatUserPrincipal principal,
        @PathVariable String showtimeId,
        @RequestHeader("Idempotency-Key") String idempotencyKey,
        @Valid @RequestBody CreateSeatHoldRequest request
    ) {
        CreateHoldResult result = holdService.createHold(
            principal.getPublicId(),
            showtimeId,
            idempotencyKey,
            request
        );
        return ResponseEntity
            .status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(result.hold());
    }

    @GetMapping("/holds/{holdId}")
    public SeatHoldResponse getHold(
        @AuthenticationPrincipal FlickSeatUserPrincipal principal,
        @PathVariable String holdId
    ) {
        return holdService.getHold(principal.getPublicId(), holdId);
    }

    @DeleteMapping("/holds/{holdId}")
    public SeatHoldResponse releaseHold(
        @AuthenticationPrincipal FlickSeatUserPrincipal principal,
        @PathVariable String holdId
    ) {
        return holdService.releaseHold(principal.getPublicId(), holdId);
    }
}
