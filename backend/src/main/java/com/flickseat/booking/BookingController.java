package com.flickseat.booking;

import com.flickseat.auth.FlickSeatUserPrincipal;
import com.flickseat.booking.BookingDtos.BookingListResponse;
import com.flickseat.booking.BookingDtos.BookingResponse;
import com.flickseat.booking.BookingDtos.ConfirmBookingRequest;
import com.flickseat.booking.BookingService.ConfirmBookingResult;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/holds/{holdId}/confirm")
    public ResponseEntity<BookingResponse> confirmHold(
        @AuthenticationPrincipal FlickSeatUserPrincipal principal,
        @PathVariable String holdId,
        @RequestHeader("Idempotency-Key") String idempotencyKey,
        @RequestBody(required = false) ConfirmBookingRequest request
    ) {
        ConfirmBookingResult result = bookingService.confirmHold(
            principal.getPublicId(),
            holdId,
            idempotencyKey,
            request
        );
        return ResponseEntity
            .status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(result.booking());
    }

    @GetMapping("/bookings")
    public BookingListResponse listBookings(
        @AuthenticationPrincipal FlickSeatUserPrincipal principal,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(required = false) String holdId
    ) {
        return bookingService.listBookings(principal.getPublicId(), page, size, holdId);
    }

    @GetMapping("/bookings/{bookingId}")
    public BookingResponse getBooking(
        @AuthenticationPrincipal FlickSeatUserPrincipal principal,
        @PathVariable String bookingId
    ) {
        return bookingService.getBooking(principal.getPublicId(), bookingId);
    }
}
